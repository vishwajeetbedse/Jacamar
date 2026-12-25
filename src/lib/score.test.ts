// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateClarityScore,
  calculateOpportunityScore,
  calculatePulseScore,
  classifyStatus,
  isBotAuthor,
  isClaimComment,
  isMetaIssue,
  scoreIssue,
} from './score.ts';
import type { RawIssueInput, RepoMetrics } from './types.ts';

const NOW = Date.parse('2026-06-15T12:00:00Z');

const BASE_REPO: RepoMetrics = {
  nameWithOwner: 'acme/toolkit',
  url: 'https://github.com/acme/toolkit',
  description: 'A crisp Go CLI toolkit',
  stars: 2400,
  forks: 180,
  watchers: 40,
  language: 'Go',
  languageColor: '00ADD8',
  license: 'MIT',
  isArchived: false,
  isFork: false,
  pushedAt: '2026-06-14T10:00:00Z',
  hasContributing: true,
  externalMerged30d: 5,
  totalMergedSample: 10,
  lastMergedAt: '2026-06-12T08:00:00Z',
};

test('bot detection catches known bots and suffixes case-insensitively', () => {
  assert.equal(isBotAuthor('renovate[bot]'), true);
  assert.equal(isBotAuthor('DEPENDABOT'), true);
  assert.equal(isBotAuthor('my-custom-bot'), true);
  assert.equal(isBotAuthor('github-actions'), true);
  assert.equal(isBotAuthor('octocat'), false);
  assert.equal(isBotAuthor(''), false);
});

test('meta/tracking detection enforces title prefix and 8-checkbox threshold', () => {
  assert.equal(isMetaIssue('[Tracking] v2 migration', 'Short body'), true);
  assert.equal(isMetaIssue('[RFC] New cache design', ''), true);
  assert.equal(isMetaIssue('[epic] Accessibility pass', ''), true);

  const sevenBoxes = Array.from({ length: 7 }, (_, i) => `- [ ] Item ${i + 1}`).join('\n');
  const eightBoxes = Array.from({ length: 8 }, (_, i) => `- [x] Item ${i + 1}`).join('\n');
  assert.equal(isMetaIssue('Normal issue title', sevenBoxes), false);
  assert.equal(isMetaIssue('Normal issue title', eightBoxes), true);
});

test('claim comment regex detects real claims and ignores gratitude/bots', () => {
  assert.equal(isClaimComment("I'd like to work on this!", 'alice'), true);
  assert.equal(isClaimComment('Can you assign me?', 'bob'), true);
  assert.equal(isClaimComment('PR incoming shortly', 'carol'), true);
  assert.equal(isClaimComment("I'll take this one", 'dave'), true);
  assert.equal(isClaimComment('claiming this', 'eve'), true);

  assert.equal(isClaimComment('Thanks for working on this!', 'maintainer'), false);
  assert.equal(isClaimComment('Thank you so much for claiming this!', 'maintainer'), false);
  assert.equal(isClaimComment('I can reproduce this on macOS 15', 'tester'), false);
  assert.equal(isClaimComment("I'll take this", 'renovate[bot]'), false);
});

test('status priority ladder evaluates strictly top-to-bottom', () => {
  assert.equal(
    classifyStatus({
      state: 'CLOSED',
      closingPRCount: 1,
      crossRefPRCount: 1,
      assigneeCount: 1,
      hasClaimComment: true,
      commentCount: 0,
      reactionCount: 0,
      ageDays: 2,
    }),
    'closed',
  );

  assert.equal(
    classifyStatus({
      state: 'OPEN',
      closingPRCount: 0,
      crossRefPRCount: 1,
      assigneeCount: 0,
      hasClaimComment: false,
      commentCount: 0,
      reactionCount: 0,
      ageDays: 3,
    }),
    'pr_linked',
  );

  assert.equal(
    classifyStatus({
      state: 'OPEN',
      closingPRCount: 0,
      crossRefPRCount: 0,
      assigneeCount: 0,
      hasClaimComment: true,
      commentCount: 1,
      reactionCount: 3,
      ageDays: 5,
    }),
    'claimed',
  );

  assert.equal(
    classifyStatus({
      state: 'OPEN',
      closingPRCount: 0,
      crossRefPRCount: 0,
      assigneeCount: 0,
      hasClaimComment: false,
      commentCount: 0,
      reactionCount: 0,
      ageDays: 14,
    }),
    'untouched',
  );

  assert.equal(
    classifyStatus({
      state: 'OPEN',
      closingPRCount: 0,
      crossRefPRCount: 0,
      assigneeCount: 0,
      hasClaimComment: false,
      commentCount: 1,
      reactionCount: 5,
      ageDays: 45,
    }),
    'forgotten_gold',
  );

  assert.equal(
    classifyStatus({
      state: 'OPEN',
      closingPRCount: 0,
      crossRefPRCount: 0,
      assigneeCount: 0,
      hasClaimComment: false,
      commentCount: 5,
      reactionCount: 2,
      ageDays: 12,
    }),
    'active',
  );
});

test('clarity, pulse, and opportunity scores clamp cleanly to 0..100', () => {
  assert.equal(calculateClarityScore('short'), 5);
  const richBody = `${'a'.repeat(650)}\n\`\`\`go\nfmt.Println("hi")\n\`\`\`\nSteps to reproduce:\n- [ ] step 1`;
  assert.equal(calculateClarityScore(richBody), 100);

  assert.equal(calculatePulseScore({ ...BASE_REPO, isArchived: true }, NOW), 0);
  assert.equal(calculatePulseScore(BASE_REPO, NOW), 100);

  const oppHigh = calculateOpportunityScore({
    status: 'untouched',
    isArchived: false,
    pulseScore: 100,
    clarityScore: 100,
    reactionCount: 10,
    stars: 2400,
    isBot: false,
    isMeta: false,
    ageDays: 3,
  });
  assert.equal(oppHigh, 100);

  const oppPenalty = calculateOpportunityScore({
    status: 'pr_linked',
    isArchived: false,
    pulseScore: 10,
    clarityScore: 10,
    reactionCount: 0,
    stars: 5,
    isBot: true,
    isMeta: true,
    ageDays: 400,
  });
  assert.equal(oppPenalty, 0);
});

test('scoreIssue computes signals and flags claim comments end-to-end', () => {
  const raw: RawIssueInput = {
    id: 'I_1',
    number: 42,
    title: 'Add JSON output option',
    url: 'https://github.com/acme/toolkit/issues/42',
    state: 'OPEN',
    author: 'alice',
    createdAt: '2026-06-12T12:00:00Z',
    updatedAt: '2026-06-12T12:00:00Z',
    commentCount: 0,
    reactionCount: 4,
    assigneeCount: 0,
    closingPRCount: 0,
    crossRefPRCount: 0,
    labels: [{ name: 'good first issue', color: '0D6E5D' }],
    comments: [],
    body: 'Steps to reproduce and expected behavior with sample code:\n```go\nrun()\n```\n- [ ] add flag',
    repo: BASE_REPO,
  };

  const scored = scoreIssue(raw, NOW);
  assert.equal(scored.status, 'untouched');
  assert.equal(scored.pulseScore, 100);
  assert.ok(scored.opportunityScore >= 75);
  assert.ok(scored.signals.includes('CONTRIBUTING.md'));
  assert.ok(scored.signals.includes('Zero comments yet'));
});
