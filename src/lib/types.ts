// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

export type IssueStatus =
  | 'untouched'
  | 'forgotten_gold'
  | 'claimed'
  | 'pr_linked'
  | 'active'
  | 'closed';

export type OpportunityMode = 'any' | 'fresh' | 'forgotten';
export type LabelOperator = 'or' | 'and';
export type IssueStateFilter = 'open' | 'closed' | 'all';
export type SortOption = 'opportunity' | 'stars' | 'forks' | 'reactions' | 'newest';
export type HiddenKind = 'issue' | 'repo';

export interface Label {
  name: string;
  color: string;
}

export interface Comment {
  author: string;
  body: string;
  createdAt: string;
  isClaim: boolean;
}

export interface RepoMetrics {
  nameWithOwner: string;
  url: string;
  description: string;
  stars: number;
  forks: number;
  watchers: number;
  language: string;
  languages?: string[];
  languageColor: string;
  license: string;
  isArchived: boolean;
  isFork: boolean;
  pushedAt: string;
  hasContributing: boolean;
  externalMerged30d: number;
  totalMergedSample: number;
  lastMergedAt: string | null;
}

export interface Issue {
  id: string;
  number: number;
  title: string;
  url: string;
  state: 'OPEN' | 'CLOSED';
  body: string;
  author: string;
  createdAt: string;
  updatedAt: string;
  commentCount: number;
  reactionCount: number;
  assigneeCount: number;
  closingPRCount: number;
  crossRefPRCount: number;
  labels: Label[];
  comments: Comment[];
  repo: RepoMetrics;
  status: IssueStatus;
  isBot: boolean;
  isMeta: boolean;
  hasClaimComment: boolean;
  clarityScore: number;
  pulseScore: number;
  opportunityScore: number;
  signals: string[];
  bookmarked: boolean;
  notes?: string;
  isDemo?: boolean;
}

export type ViewMode = 'list' | 'compact' | 'by_repo';

export interface SavedPreset {
  id: string;
  name: string;
  params: SearchParams;
  createdAt: string;
  updatedAt: string;
}

export interface RepoSummary {
  nameWithOwner: string;
  url: string;
  description: string;
  stars: number;
  forks: number;
  watchers: number;
  language: string;
  license: string;
  isArchived: boolean;
  isFork: boolean;
  pushedAt: string;
  hasContributing: boolean;
  externalMerged30d: number;
  totalMergedSample: number;
  lastMergedAt: string | null;
  pulseScore: number;
  issueCount: number;
  untouchedCount: number;
  forgottenCount: number;
  claimedCount: number;
  prLinkedCount: number;
  avgOpportunity: number;
  topOpportunity: number;
  issues: Issue[];
}

export interface SearchParams {
  q: string;
  languages: string[];
  labels: string[];
  excludeLabels: string[];
  labelOp: LabelOperator;
  state: IssueStateFilter;
  mode: OpportunityMode;
  sort: SortOption;
  minStars: number | null;
  maxStars: number | null;
  minForks: number | null;
  maxForks: number | null;
  license: string;
  pushedWithinDays: number | null;
  org: string;
  repo: string;
  hideBots: boolean;
  hideMeta: boolean;
  hideClaimed: boolean;
  hideForks: boolean;
  page: number;
  limit: number;
}

export interface SearchMeta {
  query: string;
  source: 'live' | 'cache' | 'demo' | 'index';
  fetchedCount: number;
  totalEstimate: number;
  cached: boolean;
  rateRemaining: number | null;
  rateCost: number | null;
  rateResetAt: string | null;
  partialErrors: string[];
  note: string;
}

export interface SearchResponse {
  issues: Issue[];
  meta: SearchMeta;
}

export interface StatusResponse {
  hasToken: boolean;
  mode: 'live' | 'indexed';
  readOnly?: boolean;
  rateRemaining: number | null;
  rateCost: number | null;
  rateResetAt: string | null;
  version: string;
  sourceUrl: string;
  ftsAvailable: boolean;
}

export interface VerifyResponse {
  id: string;
  state: 'OPEN' | 'CLOSED';
  assigneeCount: number;
  commentCount: number;
  closingPRCount: number;
  crossRefPRCount: number;
  hasClaimComment: boolean;
  status: IssueStatus;
  checkedAt: string;
}

export interface HiddenItem {
  kind: HiddenKind;
  target: string;
  createdAt: string;
}

export interface RawIssueInput {
  id: string;
  number: number;
  title: string;
  url: string;
  state: 'OPEN' | 'CLOSED';
  body: string;
  author: string;
  createdAt: string;
  updatedAt: string;
  commentCount: number;
  reactionCount: number;
  assigneeCount: number;
  closingPRCount: number;
  crossRefPRCount: number;
  labels: Label[];
  comments: Array<{ author: string; body: string; createdAt: string }>;
  repo: RepoMetrics;
  bookmarked?: boolean;
  isDemo?: boolean;
}
