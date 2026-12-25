// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateRepos, buildWhySurfaced } from './repos.ts';
import { issuesToCsv } from './export.ts';
import { buildSampleIssues } from './sampleData.ts';

test('aggregateRepos groups issues by repo, computes status counts and opportunity stats', () => {
  const sample = buildSampleIssues();
  const repos = aggregateRepos(sample);
  assert.ok(repos.length > 0);
  const totalIssues = repos.reduce((sum, r) => sum + r.issueCount, 0);
  assert.equal(totalIssues, sample.length);
  for (const r of repos) {
    assert.ok(r.issues.length === r.issueCount);
    assert.ok(r.topOpportunity >= r.avgOpportunity);
  }
});

test('buildWhySurfaced returns concise human-readable reasons capped at 3', () => {
  const issue = buildSampleIssues()[0];
  const reasons = buildWhySurfaced(issue);
  assert.ok(reasons.length >= 1 && reasons.length <= 3);
  assert.ok(reasons.every((r) => typeof r === 'string' && r.length > 5));
});

test('issuesToCsv neutralizes spreadsheet formula injection prefixes', () => {
  const base = buildSampleIssues()[0];
  const malicious = { ...base, title: '=cmd|"/C calc"!A0', notes: '+SUM(A1:A2)' };
  const csv = issuesToCsv([malicious]);
  assert.ok(csv.includes('"\'=cmd|""/C calc""!A0"'));
  assert.ok(csv.includes('"\'+SUM(A1:A2)"'));
});
