// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import type { Comment, Issue, IssueStatus, RawIssueInput, RepoMetrics } from './types.ts';

const KNOWN_BOTS = new Set([
  'dependabot',
  'renovate',
  'github-actions',
  'codecov',
  'mergify',
  'snyk-bot',
]);

const META_TITLE_REGEX = /^\[(rfc|tracking|meta|epic|umbrella)\]/i;
const CHECKBOX_LINE_REGEX = /^\s*[-*]\s+\[[ xX]\]/gm;
const CLAIM_INTENT_REGEX =
  /\b(i'?d like to (work|take)|i can (work|take)|assign (me|this to me)|working on (this|it)|i'?ll take|pr (incoming|soon|coming)|wip|claim(ing)? this)\b/i;

const NON_CLAIM_GUARD_REGEX =
  /\bthanks?(\s+you)?(\s+so\s+much)?\s+for\s+(working on|taking|claiming)\b/gi;

const CLARITY_CUES = [
  'steps to reproduce',
  'repro',
  'expected behavior',
  'actual behavior',
  'stack trace',
  'traceback',
  'acceptance criteria',
];

const MS_PER_DAY = 86_400_000;

export function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function daysSince(isoDate: string | null | undefined, nowMs: number): number {
  if (!isoDate) return Number.POSITIVE_INFINITY;
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return Number.POSITIVE_INFINITY;
  return Math.max(0, (nowMs - parsed) / MS_PER_DAY);
}

export function isBotAuthor(login: string): boolean {
  const normalized = (login || '').trim().toLowerCase();
  if (!normalized) return false;
  if (KNOWN_BOTS.has(normalized)) return true;
  return normalized.endsWith('[bot]') || normalized.endsWith('-bot');
}

export function isMetaIssue(title: string, body: string): boolean {
  if (META_TITLE_REGEX.test((title || '').trim())) return true;
  const matches = (body || '').match(CHECKBOX_LINE_REGEX);
  return (matches ? matches.length : 0) >= 8;
}

export function isClaimComment(body: string, author: string): boolean {
  if (isBotAuthor(author)) return false;
  const text = (body || '').trim();
  if (!text) return false;
  const stripped = text.replace(NON_CLAIM_GUARD_REGEX, '');
  return CLAIM_INTENT_REGEX.test(stripped);
}

export function classifyStatus(params: {
  state: 'OPEN' | 'CLOSED';
  closingPRCount: number;
  crossRefPRCount: number;
  assigneeCount: number;
  hasClaimComment: boolean;
  commentCount: number;
  reactionCount: number;
  ageDays: number;
}): IssueStatus {
  if (params.state !== 'OPEN') return 'closed';
  if (params.closingPRCount > 0 || params.crossRefPRCount > 0) return 'pr_linked';
  if (params.assigneeCount > 0 || params.hasClaimComment) return 'claimed';
  if (params.commentCount === 0 && params.ageDays <= 30) return 'untouched';
  if (params.ageDays > 30 && (params.reactionCount > 0 || params.commentCount <= 2)) {
    return 'forgotten_gold';
  }
  return 'active';
}

export function calculateClarityScore(body: string): number {
  const text = body || '';
  const trimmedLen = text.trim().length;
  let score = 15;

  if (trimmedLen >= 600) score += 35;
  else if (trimmedLen >= 250) score += 25;
  else if (trimmedLen >= 100) score += 15;
  else if (trimmedLen < 30) score -= 10;

  if (text.includes('```')) score += 20;

  const lower = text.toLowerCase();
  if (CLARITY_CUES.some((cue) => lower.includes(cue))) score += 20;

  const checkboxMatches = text.match(CHECKBOX_LINE_REGEX);
  const checkboxCount = checkboxMatches ? checkboxMatches.length : 0;
  if (checkboxCount >= 1 && checkboxCount <= 6) score += 10;

  return clampScore(score);
}

export function calculatePulseScore(repo: RepoMetrics, nowMs: number = Date.now()): number {
  if (repo.isArchived) return 0;

  let score = 20;
  if (repo.hasContributing) score += 15;

  const mergedAge = daysSince(repo.lastMergedAt, nowMs);
  if (Number.isFinite(mergedAge)) {
    if (mergedAge <= 7) score += 30;
    else if (mergedAge <= 30) score += 22;
    else if (mergedAge <= 90) score += 10;
    else score -= 10;
  } else if (daysSince(repo.pushedAt, nowMs) <= 30) {
    score += 10;
  }

  if (repo.externalMerged30d >= 5) score += 35;
  else if (repo.externalMerged30d >= 2) score += 25;
  else if (repo.externalMerged30d >= 1) score += 15;

  return clampScore(score);
}

export function calculateOpportunityScore(params: {
  status: IssueStatus;
  isArchived: boolean;
  pulseScore: number;
  clarityScore: number;
  reactionCount: number;
  stars: number;
  isBot: boolean;
  isMeta: boolean;
  ageDays: number;
}): number {
  if (params.status === 'closed' || params.isArchived) return 0;

  let base = 0;
  switch (params.status) {
    case 'untouched':
      base = 36;
      break;
    case 'forgotten_gold':
      base = 30;
      break;
    case 'active':
      base = 16;
      break;
    case 'claimed':
      base = 5;
      break;
    case 'pr_linked':
      base = 0;
      break;
  }

  let total = base;
  total += params.pulseScore * 0.34;
  total += params.clarityScore * 0.22;
  total += Math.min(10, params.reactionCount * 1.8);
  if (params.stars >= 100 && params.stars <= 15_000) total += 4;
  if (params.isBot || params.isMeta) total -= 25;
  if (params.ageDays > 365) total -= 10;

  return clampScore(total);
}

export function buildSignals(params: {
  repo: RepoMetrics;
  status: IssueStatus;
  hasClaimComment: boolean;
  crossRefPRCount: number;
  closingPRCount: number;
  isBot: boolean;
  isMeta: boolean;
  nowMs: number;
}): string[] {
  const signals: string[] = [];
  if (params.repo.hasContributing) signals.push('CONTRIBUTING.md');
  if (params.repo.externalMerged30d >= 2) signals.push('Welcomes external PRs');
  else if (params.repo.externalMerged30d === 1) signals.push('External PR merged');
  if (daysSince(params.repo.lastMergedAt, params.nowMs) <= 7) {
    signals.push('Merged PR this week');
  }
  if (params.status === 'untouched') signals.push('Zero comments yet');
  if (params.status === 'forgotten_gold') signals.push('30d+ unclaimed');
  if (params.hasClaimComment) signals.push('Claim comment detected');
  if (params.crossRefPRCount > 0 && params.closingPRCount === 0) {
    signals.push('Cross-ref PR linked');
  }
  if (params.isBot) signals.push('Bot author');
  if (params.isMeta) signals.push('Tracking / meta epic');
  if (params.repo.isArchived) signals.push('Archived repo');
  return signals;
}

export function scoreIssue(raw: RawIssueInput, nowMs: number = Date.now()): Issue {
  const comments: Comment[] = raw.comments.slice(0, 5).map((comment) => ({
    author: comment.author || '',
    body: (comment.body || '').slice(0, 400),
    createdAt: comment.createdAt,
    isClaim: isClaimComment(comment.body || '', comment.author || ''),
  }));

  const hasClaimComment = comments.some((c) => c.isClaim);
  const ageDays = daysSince(raw.createdAt, nowMs);
  const isBot = isBotAuthor(raw.author);
  const isMeta = isMetaIssue(raw.title, raw.body);
  const status = classifyStatus({
    state: raw.state,
    closingPRCount: raw.closingPRCount,
    crossRefPRCount: raw.crossRefPRCount,
    assigneeCount: raw.assigneeCount,
    hasClaimComment,
    commentCount: raw.commentCount,
    reactionCount: raw.reactionCount,
    ageDays,
  });

  const clarityScore = calculateClarityScore(raw.body);
  const pulseScore = calculatePulseScore(raw.repo, nowMs);
  const opportunityScore = calculateOpportunityScore({
    status,
    isArchived: raw.repo.isArchived,
    pulseScore,
    clarityScore,
    reactionCount: raw.reactionCount,
    stars: raw.repo.stars,
    isBot,
    isMeta,
    ageDays,
  });

  const signals = buildSignals({
    repo: raw.repo,
    status,
    hasClaimComment,
    crossRefPRCount: raw.crossRefPRCount,
    closingPRCount: raw.closingPRCount,
    isBot,
    isMeta,
    nowMs,
  });

  return {
    id: raw.id,
    number: raw.number,
    title: raw.title,
    url: raw.url,
    state: raw.state,
    body: (raw.body || '').slice(0, 2500),
    author: raw.author,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    commentCount: raw.commentCount,
    reactionCount: raw.reactionCount,
    assigneeCount: raw.assigneeCount,
    closingPRCount: raw.closingPRCount,
    crossRefPRCount: raw.crossRefPRCount,
    labels: raw.labels,
    comments,
    repo: raw.repo,
    status,
    isBot,
    isMeta,
    hasClaimComment,
    clarityScore,
    pulseScore,
    opportunityScore,
    signals,
    bookmarked: Boolean(raw.bookmarked),
    isDemo: raw.isDemo,
  };
}
