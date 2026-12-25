// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JacamarStore } from './store.ts';
import { buildSampleIssues } from '../lib/sampleData.ts';
import { DEFAULT_SEARCH_PARAMS } from '../lib/query.ts';

test('JacamarStore enables WAL, FTS5 probe, bookmark notes, presets, and hidden round-trip', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jacamar-store-test-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const store = new JacamarStore(dbPath);

  try {
    assert.equal(store.ping(), true);
    assert.equal(store.ftsAvailable, true);

    const issue = buildSampleIssues()[0];
    store.upsertBookmark(issue, 'great first issue');
    let saved = store.listBookmarks();
    assert.equal(saved.length, 1);
    assert.equal(saved[0].id, issue.id);
    assert.equal(saved[0].bookmarked, true);
    assert.equal(saved[0].notes, 'great first issue');
    assert.equal(store.getBookmarkIds().has(issue.id), true);

    // Upsert without notes preserves existing note
    store.upsertBookmark(issue);
    saved = store.listBookmarks();
    assert.equal(saved[0].notes, 'great first issue');

    // Update note explicitly
    assert.equal(store.updateBookmarkNotes(issue.id, 'updated note'), true);
    assert.equal(store.updateBookmarkNotes('missing_id', 'nope'), false);
    assert.equal(store.listBookmarks()[0].notes, 'updated note');

    store.deleteBookmark(issue.id);
    assert.equal(store.listBookmarks().length, 0);

    // Saved search presets round-trip
    const now = new Date().toISOString();
    store.upsertPreset({
      id: 'preset_rust',
      name: 'Rust Fresh',
      params: { ...DEFAULT_SEARCH_PARAMS, languages: ['Rust'], mode: 'fresh' },
      createdAt: now,
      updatedAt: now,
    });
    const presets = store.listPresets();
    assert.equal(presets.length, 1);
    assert.equal(presets[0].name, 'Rust Fresh');
    assert.deepEqual(presets[0].params.languages, ['Rust']);

    store.deletePreset('preset_rust');
    assert.equal(store.listPresets().length, 0);

    // Hidden items & clearHidden
    store.addHidden('repo', 'acme/noisy');
    store.addHidden('issue', 'I_999');
    store.addHidden('repo', 'acme/noisy'); // idempotent upsert
    assert.equal(store.listHidden().length, 2);

    store.deleteHidden('repo', 'acme/noisy');
    assert.equal(store.listHidden().length, 1);

    store.addHidden('repo', 'acme/quiet');
    store.clearHidden('repo');
    assert.equal(store.listHidden().length, 1);
    assert.equal(store.listHidden()[0].kind, 'issue');

    store.clearHidden();
    assert.equal(store.listHidden().length, 0);
  } finally {
    store.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
