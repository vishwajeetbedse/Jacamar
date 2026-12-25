// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import {
  buildLanguageQueries,
  filterAndSortIssues,
  safeGithubUrl,
  sanitizeHexColor,
} from '../lib/query.ts';
import { isClaimComment, scoreIssue } from '../lib/score.ts';
import type {
  HiddenItem,
  Issue,
  RawIssueInput,
  SearchParams,
  SearchResponse,
  VerifyResponse,
} from '../lib/types.ts';

const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';
const DEFAULT_TTL_MS = 180_000;
const MAX_CACHE_ENTRIES = 64;
const MAX_CONCURRENCY = 2;
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const EXTERNAL_ASSOCIATIONS = new Set([
  'CONTRIBUTOR',
  'FIRST_TIME_CONTRIBUTOR',
  'FIRST_TIMER',
  'NONE',
]);

export const SEARCH_QUERY = `
query JacamarSearch($q: String!, $first: Int!) {
  rateLimit {
    cost
    remaining
    resetAt
  }
  search(query: $q, type: ISSUE, first: $first) {
    issueCount
    nodes {
      __typename
      ... on Issue {
        id
        number
        title
        url
        state
        body
        createdAt
        updatedAt
        author { login }
        comments(last: 5) {
          totalCount
          nodes {
            author { login }
            body
            createdAt
          }
        }
        reactions { totalCount }
        assignees { totalCount }
        closedByPullRequestsReferences(first: 1) { totalCount }
        timelineItems(itemTypes: [CROSS_REFERENCED_EVENT], first: 5) {
          nodes {
            __typename
            ... on CrossReferencedEvent {
              source { __typename }
            }
          }
        }
        labels(first: 10) {
          nodes { name color }
        }
        repository {
          nameWithOwner
          url
          description
          stargazerCount
          forkCount
          watchers { totalCount }
          primaryLanguage { name color }
          licenseInfo { spdxId }
          isArchived
          isFork
          pushedAt
          contributing: object(expression: "HEAD:CONTRIBUTING.md") {
            __typename
          }
          pullRequests(states: MERGED, first: 10, orderBy: { field: UPDATED_AT, direction: DESC }) {
            nodes {
              mergedAt
              authorAssociation
            }
          }
        }
      }
    }
  }
}`;

export const VERIFY_QUERY = `
query JacamarVerify($id: ID!) {
  rateLimit {
    cost
    remaining
    resetAt
  }
  node(id: $id) {
    __typename
    ... on Issue {
      id
      state
      createdAt
      assignees { totalCount }
      reactions { totalCount }
      closedByPullRequestsReferences(first: 1) { totalCount }
      timelineItems(itemTypes: [CROSS_REFERENCED_EVENT], first: 5) {
        nodes {
          __typename
          ... on CrossReferencedEvent {
            source { __typename }
          }
        }
      }
      comments(last: 5) {
        totalCount
        nodes {
          author { login }
          body
          createdAt
        }
      }
    }
  }
}`;

export class GitHubApiError extends Error {
  public readonly statusCode: number;
  public readonly machineCode: string;
  public readonly retryAfterSec?: number;

  constructor(message: string, statusCode: number, machineCode: string, retryAfterSec?: number) {
    super(message);
    this.statusCode = statusCode;
    this.machineCode = machineCode;
    this.retryAfterSec = retryAfterSec;
  }
}

interface CacheEntry {
  expiresAt: number;
  issues: Issue[];
  totalEstimate: number;
  rateRemaining: number | null;
  rateCost: number | null;
  rateResetAt: string | null;
  querySummary: string;
}

export interface RateSnapshot {
  remaining: number | null;
  cost: number | null;
  resetAt: string | null;
}

export interface GitHubClientOptions {
  token: string;
  endpoint?: string;
  ttlMs?: number;
  fetchFn?: typeof fetch;
}

interface GraphQLIssueNode {
  __typename?: string;
  id?: string;
  number?: number;
  title?: string;
  url?: string;
  state?: 'OPEN' | 'CLOSED';
  body?: string;
  createdAt?: string;
  updatedAt?: string;
  author?: { login?: string } | null;
  comments?: {
    totalCount?: number;
    nodes?: Array<{ author?: { login?: string } | null; body?: string; createdAt?: string }>;
  };
  reactions?: { totalCount?: number };
  assignees?: { totalCount?: number };
  closedByPullRequestsReferences?: { totalCount?: number };
  timelineItems?: {
    nodes?: Array<{ __typename?: string; source?: { __typename?: string } | null }>;
  };
  labels?: { nodes?: Array<{ name?: string; color?: string }> };
  repository?: {
    nameWithOwner?: string;
    url?: string;
    description?: string | null;
    stargazerCount?: number;
    forkCount?: number;
    watchers?: { totalCount?: number };
    primaryLanguage?: { name?: string; color?: string } | null;
    licenseInfo?: { spdxId?: string | null } | null;
    isArchived?: boolean;
    isFork?: boolean;
    pushedAt?: string;
    contributing?: { __typename?: string } | null;
    pullRequests?: {
      nodes?: Array<{ mergedAt?: string | null; authorAssociation?: string | null }>;
    };
  };
}

class Semaphore {
  private active = 0;
  private queue: Array<() => void> = [];
  private readonly limit: number;

  constructor(limit: number) {
    this.limit = limit;
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active += 1;
    try {
      return await fn();
    } finally {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next();
    }
  }
}

export class GitHubClient {
  private readonly token: string;
  private readonly endpoint: string;
  private readonly ttlMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly semaphore = new Semaphore(MAX_CONCURRENCY);
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inflight = new Map<string, Promise<CacheEntry>>();
  private rateSnapshot: RateSnapshot = { remaining: null, cost: null, resetAt: null };

  constructor(options: GitHubClientOptions) {
    this.token = (options.token || '').trim();
    this.endpoint = options.endpoint || GITHUB_GRAPHQL_URL;
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
    this.fetchFn = options.fetchFn || globalThis.fetch;
  }

  public get hasToken(): boolean {
    return this.token.length > 0;
  }

  public getRateSnapshot(): RateSnapshot {
    return { ...this.rateSnapshot };
  }

  private assertToken(): void {
    if (!this.hasToken) {
      throw new GitHubApiError(
        'GITHUB_TOKEN is not configured on this server. Set it in environment variables or use Demo Data mode explicitly.',
        428,
        'TOKEN_REQUIRED',
      );
    }
  }

  private async postGraphQL<T>(
    query: string,
    variables: Record<string, unknown>,
  ): Promise<{ data: T; rateLimit?: RateSnapshot }> {
    this.assertToken();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await this.fetchFn(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${this.token}`,
          'User-Agent': 'Jacamar/0.1.0',
        },
        body: JSON.stringify({ query, variables }),
        signal: controller.signal,
      });

      if (response.status === 403 || response.status === 429) {
        const retryHeader = response.headers.get('retry-after');
        const retryAfterSec = retryHeader ? Number.parseInt(retryHeader, 10) : undefined;
        throw new GitHubApiError(
          retryAfterSec && Number.isFinite(retryAfterSec)
            ? `GitHub rate limit reached. Retry after ${retryAfterSec}s.`
            : 'GitHub rate limit reached. Please wait briefly before retrying.',
          429,
          'RATE_LIMITED',
          Number.isFinite(retryAfterSec) ? retryAfterSec : undefined,
        );
      }

      if (!response.ok) {
        throw new GitHubApiError(
          `GitHub GraphQL upstream returned HTTP ${response.status}.`,
          502,
          'UPSTREAM_ERROR',
        );
      }

      const rawText = await response.text();
      if (rawText.length > MAX_RESPONSE_BYTES) {
        throw new GitHubApiError(
          'GitHub response exceeded maximum allowed size.',
          502,
          'RESPONSE_TOO_LARGE',
        );
      }

      const payload = JSON.parse(rawText) as {
        data?: T & { rateLimit?: { cost?: number; remaining?: number; resetAt?: string } };
        errors?: Array<{ message?: string }>;
      };

      if (payload.data?.rateLimit) {
        this.rateSnapshot = {
          cost: payload.data.rateLimit.cost ?? null,
          remaining: payload.data.rateLimit.remaining ?? null,
          resetAt: payload.data.rateLimit.resetAt ?? null,
        };
      }

      if (!payload.data) {
        const message = payload.errors?.[0]?.message || 'Invalid GraphQL response payload.';
        throw new GitHubApiError(message, 502, 'GRAPHQL_ERROR');
      }

      return { data: payload.data, rateLimit: this.rateSnapshot };
    } catch (err) {
      if (err instanceof GitHubApiError) throw err;
      throw new GitHubApiError(
        err instanceof Error && err.name === 'AbortError'
          ? 'GitHub API request timed out.'
          : 'Failed to reach GitHub GraphQL API.',
        502,
        'NETWORK_ERROR',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private mapNode(node: GraphQLIssueNode, nowMs: number): Issue | null {
    if (node.__typename !== 'Issue' || !node.id || !node.title || !node.repository?.nameWithOwner) {
      return null;
    }

    const crossRefPRCount = (node.timelineItems?.nodes || []).filter(
      (item) =>
        item.__typename === 'CrossReferencedEvent' &&
        item.source?.__typename === 'PullRequest',
    ).length;

    const mergedPRs = node.repository.pullRequests?.nodes || [];
    let externalMerged30d = 0;
    let lastMergedAt: string | null = null;
    for (const pr of mergedPRs) {
      if (!pr.mergedAt) continue;
      if (!lastMergedAt || Date.parse(pr.mergedAt) > Date.parse(lastMergedAt)) {
        lastMergedAt = pr.mergedAt;
      }
      const ageDays = (nowMs - Date.parse(pr.mergedAt)) / 86_400_000;
      if (
        ageDays <= 30 &&
        pr.authorAssociation &&
        EXTERNAL_ASSOCIATIONS.has(pr.authorAssociation)
      ) {
        externalMerged30d += 1;
      }
    }

    const licenseRaw = node.repository.licenseInfo?.spdxId || '';
    const license = licenseRaw === 'NOASSERTION' ? '' : licenseRaw;

    const raw: RawIssueInput = {
      id: node.id,
      number: node.number || 0,
      title: node.title,
      url: safeGithubUrl(node.url || ''),
      state: node.state === 'CLOSED' ? 'CLOSED' : 'OPEN',
      body: (node.body || '').slice(0, 2500),
      author: node.author?.login || '',
      createdAt: node.createdAt || new Date(nowMs).toISOString(),
      updatedAt: node.updatedAt || node.createdAt || new Date(nowMs).toISOString(),
      commentCount: node.comments?.totalCount ?? 0,
      reactionCount: node.reactions?.totalCount ?? 0,
      assigneeCount: node.assignees?.totalCount ?? 0,
      closingPRCount: node.closedByPullRequestsReferences?.totalCount ?? 0,
      crossRefPRCount,
      labels: (node.labels?.nodes || [])
        .filter((l) => Boolean(l.name))
        .map((l) => ({
          name: l.name || '',
          color: sanitizeHexColor(l.color || '0D6E5D'),
        })),
      comments: (node.comments?.nodes || []).map((c) => ({
        author: c.author?.login || '',
        body: (c.body || '').slice(0, 400),
        createdAt: c.createdAt || '',
      })),
      repo: {
        nameWithOwner: node.repository.nameWithOwner,
        url: safeGithubUrl(node.repository.url || ''),
        description: (node.repository.description || '').slice(0, 220),
        stars: node.repository.stargazerCount ?? 0,
        forks: node.repository.forkCount ?? 0,
        watchers: node.repository.watchers?.totalCount ?? 0,
        language: node.repository.primaryLanguage?.name || '',
        languageColor: sanitizeHexColor(
          node.repository.primaryLanguage?.color || '0D6E5D',
        ),
        license,
        isArchived: Boolean(node.repository.isArchived),
        isFork: Boolean(node.repository.isFork),
        pushedAt: node.repository.pushedAt || '',
        hasContributing: Boolean(node.repository.contributing),
        externalMerged30d,
        totalMergedSample: mergedPRs.length,
        lastMergedAt,
      },
    };

    return scoreIssue(raw, nowMs);
  }

  public async search(
    params: SearchParams,
    bookmarkIds: Set<string>,
    hidden: HiddenItem[],
  ): Promise<SearchResponse> {
    this.assertToken();
    const queries = buildLanguageQueries(params);
    const cacheKey = queries.join('||');
    const nowMs = Date.now();

    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > nowMs) {
      const hydrated = cached.issues.map((i) => ({ ...i, bookmarked: bookmarkIds.has(i.id) }));
      return {
        issues: filterAndSortIssues(hydrated, params, hidden, nowMs),
        meta: {
          query: cached.querySummary,
          source: 'cache',
          fetchedCount: cached.issues.length,
          totalEstimate: cached.totalEstimate,
          cached: true,
          rateRemaining: cached.rateRemaining,
          rateCost: 0,
          rateResetAt: cached.rateResetAt,
          partialErrors: [],
          note: 'Live mode filters stars and forks within the fetched batch.',
        },
      };
    }

    let partialErrors: string[] = [];
    let entry: CacheEntry;

    if (this.inflight.has(cacheKey)) {
      entry = await this.inflight.get(cacheKey)!;
    } else {
      const work = (async (): Promise<CacheEntry> => {
        const deduped = new Map<string, Issue>();
        let totalEstimate = 0;
        let totalCost = 0;
        const errors: string[] = [];
        const perLang = queries.length >= 3 ? 25 : 30;

        await Promise.all(
          queries.map((q) =>
            this.semaphore.run(async () => {
              try {
                const { data, rateLimit } = await this.postGraphQL<{
                  search?: { issueCount?: number; nodes?: GraphQLIssueNode[] };
                }>(SEARCH_QUERY, { q, first: perLang });

                totalEstimate += data.search?.issueCount ?? 0;
                totalCost += rateLimit?.cost ?? 0;

                for (const node of data.search?.nodes || []) {
                  const mapped = this.mapNode(node, Date.now());
                  if (mapped) deduped.set(mapped.id, mapped);
                }
              } catch (err) {
                errors.push(
                  err instanceof Error
                    ? `${q}: ${err.message}`
                    : `${q}: upstream query failed`,
                );
              }
            }),
          ),
        );

        partialErrors = errors;

        if (deduped.size === 0 && errors.length === queries.length) {
          throw new GitHubApiError(errors[0] || 'GitHub search failed.', 502, 'UPSTREAM_ERROR');
        }

        const result: CacheEntry = {
          expiresAt: Date.now() + this.ttlMs,
          issues: Array.from(deduped.values()),
          totalEstimate,
          rateRemaining: this.rateSnapshot.remaining,
          rateCost: totalCost,
          rateResetAt: this.rateSnapshot.resetAt,
          querySummary: queries.join('  |  '),
        };

        // Do not cache partial upstream error results
        if (errors.length === 0) {
          if (this.cache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = this.cache.keys().next().value;
            if (oldestKey) this.cache.delete(oldestKey);
          }
          this.cache.set(cacheKey, result);
        }

        return result;
      })();

      this.inflight.set(cacheKey, work);
      try {
        entry = await work;
      } finally {
        this.inflight.delete(cacheKey);
      }
    }

    const hydrated = entry.issues.map((i) => ({ ...i, bookmarked: bookmarkIds.has(i.id) }));
    return {
      issues: filterAndSortIssues(hydrated, params, hidden, Date.now()),
      meta: {
        query: entry.querySummary,
        source: 'live',
        fetchedCount: entry.issues.length,
        totalEstimate: entry.totalEstimate,
        cached: false,
        rateRemaining: entry.rateRemaining,
        rateCost: entry.rateCost,
        rateResetAt: entry.rateResetAt,
        partialErrors,
        note: 'Live mode filters stars and forks within the fetched batch.',
      },
    };
  }

  public async verifyIssue(id: string): Promise<VerifyResponse> {
    this.assertToken();
    const cleanedId = (id || '').trim();
    if (!cleanedId) {
      throw new GitHubApiError('Issue node ID is required.', 400, 'INVALID_ID');
    }

    const { data } = await this.postGraphQL<{ node?: GraphQLIssueNode | null }>(VERIFY_QUERY, {
      id: cleanedId,
    });

    if (!data.node || data.node.__typename !== 'Issue' || !data.node.id) {
      throw new GitHubApiError('Issue not found on GitHub.', 404, 'NOT_FOUND');
    }

    const crossRefPRCount = (data.node.timelineItems?.nodes || []).filter(
      (item) =>
        item.__typename === 'CrossReferencedEvent' &&
        item.source?.__typename === 'PullRequest',
    ).length;

    const comments = data.node.comments?.nodes || [];
    const hasClaimComment = comments.some((c) =>
      isClaimComment(c.body || '', c.author?.login || ''),
    );

    const mapped = this.mapNode(
      {
        ...data.node,
        title: 'verify',
        repository: { nameWithOwner: 'check/verify' },
      },
      Date.now(),
    );

    return {
      id: data.node.id,
      state: data.node.state === 'CLOSED' ? 'CLOSED' : 'OPEN',
      assigneeCount: data.node.assignees?.totalCount ?? 0,
      commentCount: data.node.comments?.totalCount ?? 0,
      closingPRCount: data.node.closedByPullRequestsReferences?.totalCount ?? 0,
      crossRefPRCount,
      hasClaimComment,
      status: mapped?.status || 'active',
      checkedAt: new Date().toISOString(),
    };
  }
}
