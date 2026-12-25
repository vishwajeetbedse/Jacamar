// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { GitHubApiError, GitHubClient } from './github.ts';
import { DEFAULT_SEARCH_PARAMS } from '../lib/query.ts';

function fixtureIssueNode(id: string, title: string, language: string, crossRefPR = false) {
  return {
    __typename: 'Issue',
    id,
    number: 42,
    title,
    url: `https://github.com/acme/repo/issues/42`,
    state: 'OPEN',
    body: 'Steps to reproduce:\n```go\nfmt.Println("test")\n```',
    createdAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
    updatedAt: new Date().toISOString(),
    author: { login: 'alice' },
    comments: { totalCount: 0, nodes: [] },
    reactions: { totalCount: 5 },
    assignees: { totalCount: 0 },
    closedByPullRequestsReferences: { totalCount: 0 },
    timelineItems: {
      nodes: crossRefPR
        ? [{ __typename: 'CrossReferencedEvent', source: { __typename: 'PullRequest' } }]
        : [],
    },
    labels: { nodes: [{ name: 'good first issue', color: '0D6E5D' }] },
    repository: {
      nameWithOwner: 'acme/repo',
      url: 'https://github.com/acme/repo',
      description: 'Test repo',
      stargazerCount: 1500,
      forkCount: 120,
      watchers: { totalCount: 30 },
      primaryLanguage: { name: language, color: '00ADD8' },
      licenseInfo: { spdxId: 'MIT' },
      isArchived: false,
      isFork: false,
      pushedAt: new Date().toISOString(),
      contributing: { __typename: 'Blob' },
      pullRequests: {
        nodes: [
          {
            mergedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
            authorAssociation: 'CONTRIBUTOR',
          },
        ],
      },
    },
  };
}

test('GitHubClient enforces 428 when token is absent', async () => {
  const client = new GitHubClient({ token: '' });
  await assert.rejects(
    () => client.search(DEFAULT_SEARCH_PARAMS, new Set(), []),
    (err: unknown) => err instanceof GitHubApiError && err.statusCode === 428,
  );
});

test('GitHubClient deduplicates multi-language fan-out and singleflights concurrent identical calls', async () => {
  let upstreamCalls = 0;

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      upstreamCalls += 1;
      const parsed = JSON.parse(body) as { variables?: { q?: string } };
      const q = parsed.variables?.q || '';
      const lang = q.includes('TypeScript') ? 'TypeScript' : 'Go';
      setTimeout(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            data: {
              rateLimit: { cost: 1, remaining: 4990, resetAt: '2026-06-15T13:00:00Z' },
              search: {
                issueCount: 1,
                nodes: [fixtureIssueNode(`I_${lang}`, `${lang} issue`, lang, false)],
              },
            },
          }),
        );
      }, 25);
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const endpoint = `http://127.0.0.1:${address.port}/graphql`;

  try {
    const client = new GitHubClient({ token: 'ghp_test_token_123', endpoint, ttlMs: 5000 });
    const params = {
      ...DEFAULT_SEARCH_PARAMS,
      languages: ['Go'],
      labels: ['good first issue'],
      excludeLabels: [],
    };

    // 5 concurrent identical requests should collapse to 1 upstream call via singleflight
    const results = await Promise.all(
      Array.from({ length: 5 }, () => client.search(params, new Set(), [])),
    );
    assert.equal(upstreamCalls, 1);
    assert.equal(results[0].issues.length, 1);

    // Cached repeat call should stay at 1 upstream call
    const cached = await client.search(params, new Set(), []);
    assert.equal(cached.meta.cached, true);
    assert.equal(upstreamCalls, 1);
  } finally {
    server.close();
  }
});

test('GitHubClient handles partial errors without caching and verify bypasses cache', async () => {
  let callNum = 0;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      callNum += 1;
      const parsed = JSON.parse(body) as { query?: string; variables?: { q?: string } };
      if (parsed.query?.includes('JacamarVerify')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            data: {
              rateLimit: { cost: 1, remaining: 4988, resetAt: '2026-06-15T13:00:00Z' },
              node: fixtureIssueNode('I_VERIFY', 'Verified', 'Go', true),
            },
          }),
        );
        return;
      }

      if (parsed.variables?.q?.includes('TypeScript')) {
        res.writeHead(502, { 'Content-Type': 'text/plain' });
        res.end('bad gateway');
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          data: {
            rateLimit: { cost: 1, remaining: 4989, resetAt: '2026-06-15T13:00:00Z' },
            search: {
              issueCount: 1,
              nodes: [fixtureIssueNode('I_GO', 'Go survivor', 'Go', false)],
            },
          },
        }),
      );
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const endpoint = `http://127.0.0.1:${address.port}/graphql`;

  try {
    const client = new GitHubClient({ token: 'ghp_test_token_123', endpoint });
    const params = {
      ...DEFAULT_SEARCH_PARAMS,
      languages: ['Go', 'TypeScript'],
      labels: ['good first issue'],
      excludeLabels: [],
    };

    const res = await client.search(params, new Set(), []);
    assert.equal(res.issues.length, 1);
    assert.equal(res.meta.partialErrors.length, 1);

    // Repeat call should hit upstream again because partial error was NOT cached
    const beforeSecond = callNum;
    await client.search(params, new Set(), []);
    assert.ok(callNum > beforeSecond);

    const verified = await client.verifyIssue('I_VERIFY');
    assert.equal(verified.status, 'pr_linked');
    assert.equal(verified.crossRefPRCount, 1);
  } finally {
    server.close();
  }
});
