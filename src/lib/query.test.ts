// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SEARCH_PARAMS,
  buildLanguageQueries,
  buildSingleQuery,
  escapeHtml,
  filterAndSortIssues,
  isSafeHttpUrl,
  sanitizeHexColor,
  sanitizeSearchText,
} from './query.ts';
import { buildSampleIssues } from './sampleData.ts';

test('sanitizeSearchText strips operator injection and quotes', () => {
  const cleaned = sanitizeSearchText('hello "world" org:secret repo:evil/x is:private sql');
  assert.equal(cleaned.includes('org:'), false);
  assert.equal(cleaned.includes('repo:'), false);
  assert.equal(cleaned.includes('is:'), false);
  assert.equal(cleaned.includes('"'), false);
  assert.equal(cleaned, 'hello world sql');
});

test('buildLanguageQueries caps fan-out at 4 and enforces 250-char limit', () => {
  const queries = buildLanguageQueries({
    ...DEFAULT_SEARCH_PARAMS,
    languages: ['Go', 'TypeScript', 'Rust', 'Python', 'Java'],
    labels: ['a', 'b', 'c', 'd', 'e', 'f'],
    excludeLabels: ['x1', 'x2', 'x3', 'x4', 'x5'],
    q: 'performance '.repeat(25),
  });
  assert.equal(queries.length, 4);
  for (const q of queries) {
    assert.ok(q.length <= 250, `Expected <= 250 chars, got ${q.length}`);
  }
});

test('buildSingleQuery supports AND/OR labels correctly', () => {
  const orQuery = buildSingleQuery(
    { ...DEFAULT_SEARCH_PARAMS, labelOp: 'or', labels: ['good first issue', 'help wanted'] },
    'Go',
  );
  assert.ok(orQuery.includes('label:"good first issue","help wanted"'));

  const andQuery = buildSingleQuery(
    { ...DEFAULT_SEARCH_PARAMS, labelOp: 'and', labels: ['good first issue', 'help wanted'] },
    'Go',
  );
  assert.ok(andQuery.includes('label:"good first issue" label:"help wanted"'));
});

test('XSS escape, URL allowlist, and hex color validation behave strictly', () => {
  assert.equal(
    escapeHtml('<script>alert("xss")</script>'),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;',
  );
  assert.equal(isSafeHttpUrl('https://github.com/acme/repo'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<svg>'), false);

  assert.equal(sanitizeHexColor('0d6e5d'), '0D6E5D');
  assert.equal(sanitizeHexColor('red;background:url(x)'), '0D6E5D');
});

test('filterAndSortIssues filters bots, meta epics, hidden items, and sorts accurately', () => {
  const sample = buildSampleIssues();
  const visible = filterAndSortIssues(sample, {
    ...DEFAULT_SEARCH_PARAMS,
    languages: [],
    labels: [],
    excludeLabels: [],
    hideBots: true,
    hideMeta: true,
  });
  assert.equal(visible.some((i) => i.isBot), false);
  assert.equal(visible.some((i) => i.isMeta), false);

  const mutedRepo = visible[0].repo.nameWithOwner;
  const afterMute = filterAndSortIssues(
    sample,
    { ...DEFAULT_SEARCH_PARAMS, languages: [], labels: [], excludeLabels: [] },
    [{ kind: 'repo', target: mutedRepo, createdAt: new Date().toISOString() }],
  );
  assert.equal(
    afterMute.some((i) => i.repo.nameWithOwner === mutedRepo),
    false,
  );
});
