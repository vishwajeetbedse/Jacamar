// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import type { HiddenItem, Issue, SearchParams } from './types.ts';

export const DEFAULT_SEARCH_PARAMS: SearchParams = {
  q: '',
  languages: ['Go', 'TypeScript'],
  labels: ['good first issue', 'help wanted'],
  excludeLabels: ['wontfix', 'duplicate'],
  labelOp: 'or',
  state: 'open',
  mode: 'any',
  sort: 'opportunity',
  minStars: null,
  maxStars: null,
  minForks: null,
  maxForks: null,
  license: '',
  pushedWithinDays: null,
  org: '',
  repo: '',
  hideBots: true,
  hideMeta: true,
  hideClaimed: false,
  hideForks: true,
  page: 1,
  limit: 30,
};

export const POPULAR_LANGUAGES = [
  'Go',
  'TypeScript',
  'Rust',
  'Python',
  'JavaScript',
  'C',
  'Java',
  'Zig',
];

export const LABEL_PRESETS = [
  'good first issue',
  'help wanted',
  'bug',
  'documentation',
  'enhancement',
  'first-timers-only',
];

export function sanitizeToken(raw: string, maxLen = 64): string {
  return (raw || '')
    .replace(/[\u0000-\u001f\u007f"\\`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeSearchText(raw: string): string {
  // Strip quotes, control chars, and common GitHub search qualifier injection prefixes
  return (raw || '')
    .replace(/[\u0000-\u001f\u007f"\\`]/g, ' ')
    .replace(/\b(is|type|repo|org|user|author|assignee|label|language|stars|forks|linked|in):[^\s]*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

export function sanitizeOwnerRepo(raw: string): string {
  const cleaned = (raw || '').trim().replace(/[^a-zA-Z0-9._/-]/g, '');
  if (!cleaned) return '';
  if (cleaned.includes('/')) {
    const parts = cleaned.split('/').filter(Boolean);
    if (parts.length !== 2) return '';
    return `${parts[0]}/${parts[1]}`.slice(0, 100);
  }
  return cleaned.slice(0, 60);
}

export function sanitizeHexColor(raw: string, fallback = '0D6E5D'): string {
  const cleaned = (raw || '').replace(/^#/, '').trim();
  return /^[0-9a-fA-F]{6}$/.test(cleaned) ? cleaned.toUpperCase() : fallback;
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function safeGithubUrl(raw: string): string {
  if (!isSafeHttpUrl(raw)) return 'https://github.com';
  return raw;
}

export function escapeHtml(raw: string): string {
  return (raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildLanguageQueries(params: SearchParams): string[] {
  const langs = params.languages
    .map((l) => sanitizeToken(l, 24))
    .filter(Boolean)
    .slice(0, 4);

  const targets = langs.length > 0 ? langs : [''];

  return targets.map((lang) => buildSingleQuery(params, lang));
}

export function buildSingleQuery(params: SearchParams, language = ''): string {
  const parts: string[] = ['is:issue'];

  if (params.state === 'open') parts.push('is:open');
  else if (params.state === 'closed') parts.push('is:closed');

  parts.push('archived:false');

  const safeRepo = sanitizeOwnerRepo(params.repo);
  const safeOrg = sanitizeOwnerRepo(params.org).replace(/\//g, '');
  if (safeRepo && safeRepo.includes('/')) {
    parts.push(`repo:${safeRepo}`);
  } else if (safeOrg) {
    parts.push(`org:${safeOrg}`);
  }

  const safeLang = sanitizeToken(language, 24);
  if (safeLang) {
    parts.push(`language:${safeLang.includes(' ') ? `"${safeLang}"` : safeLang}`);
  }

  const cleanLabels = params.labels
    .map((l) => sanitizeToken(l, 32))
    .filter(Boolean)
    .slice(0, 5);

  if (cleanLabels.length > 0) {
    if (params.labelOp === 'or' && cleanLabels.length > 1) {
      parts.push(`label:${cleanLabels.map((l) => `"${l}"`).join(',')}`);
    } else {
      for (const label of cleanLabels) {
        parts.push(`label:"${label}"`);
      }
    }
  }

  const cleanExcludes = params.excludeLabels
    .map((l) => sanitizeToken(l, 32))
    .filter(Boolean)
    .slice(0, 4);

  for (const label of cleanExcludes) {
    parts.push(`-label:"${label}"`);
  }

  if (params.mode === 'fresh') {
    parts.push('no:assignee', 'comments:0');
  } else if (params.mode === 'forgotten') {
    parts.push('no:assignee');
  }

  if (params.pushedWithinDays && params.pushedWithinDays > 0) {
    const cutoff = new Date(Date.now() - params.pushedWithinDays * 86_400_000)
      .toISOString()
      .slice(0, 10);
    parts.push(`updated:>=${cutoff}`);
  }

  const safeText = sanitizeSearchText(params.q);
  if (safeText) {
    parts.push(safeText);
  }

  // Enforce strict 250-char GitHub search query limit
  let joined = parts.join(' ');
  while (joined.length > 250 && parts.length > 2) {
    parts.pop();
    joined = parts.join(' ');
  }
  return joined.slice(0, 250);
}

export function filterAndSortIssues(
  issues: Issue[],
  params: SearchParams,
  hidden: HiddenItem[] = [],
  nowMs: number = Date.now(),
): Issue[] {
  const hiddenIssueIds = new Set(
    hidden.filter((h) => h.kind === 'issue').map((h) => h.target),
  );
  const mutedRepos = new Set(
    hidden.filter((h) => h.kind === 'repo').map((h) => h.target.toLowerCase()),
  );

  const keyword = sanitizeSearchText(params.q).toLowerCase();
  const langSet = new Set(params.languages.map((l) => l.toLowerCase()));
  const includeLabels = params.labels.map((l) => l.toLowerCase()).filter(Boolean);
  const excludeLabels = params.excludeLabels.map((l) => l.toLowerCase()).filter(Boolean);
  const licenseFilter = sanitizeToken(params.license, 24).toUpperCase();
  const orgFilter = sanitizeOwnerRepo(params.org).toLowerCase();
  const repoFilter = sanitizeOwnerRepo(params.repo).toLowerCase();

  const filtered = issues.filter((issue) => {
    if (hiddenIssueIds.has(issue.id)) return false;
    if (mutedRepos.has(issue.repo.nameWithOwner.toLowerCase())) return false;

    if (params.state === 'open' && issue.state !== 'OPEN') return false;
    if (params.state === 'closed' && issue.state !== 'CLOSED') return false;

    if (params.hideBots && issue.isBot) return false;
    if (params.hideMeta && issue.isMeta) return false;
    if (params.hideClaimed && (issue.status === 'claimed' || issue.status === 'pr_linked')) {
      return false;
    }
    if (params.hideForks && issue.repo.isFork) return false;

    if (params.mode === 'fresh' && issue.status !== 'untouched') return false;
    if (params.mode === 'forgotten' && issue.status !== 'forgotten_gold') return false;

    if (langSet.size > 0) {
      const repoLangs = [issue.repo.language, ...(issue.repo.languages || [])].map((l) =>
        (l || '').toLowerCase(),
      );
      if (!repoLangs.some((l) => langSet.has(l))) return false;
    }

    const issueLabelNames = new Set(issue.labels.map((l) => l.name.toLowerCase()));
    if (includeLabels.length > 0) {
      const match =
        params.labelOp === 'and'
          ? includeLabels.every((lbl) => issueLabelNames.has(lbl))
          : includeLabels.some((lbl) => issueLabelNames.has(lbl));
      if (!match) return false;
    }
    if (excludeLabels.some((lbl) => issueLabelNames.has(lbl))) return false;

    if (params.minStars !== null && issue.repo.stars < params.minStars) return false;
    if (params.maxStars !== null && issue.repo.stars > params.maxStars) return false;
    if (params.minForks !== null && issue.repo.forks < params.minForks) return false;
    if (params.maxForks !== null && issue.repo.forks > params.maxForks) return false;

    if (licenseFilter && (issue.repo.license || '').toUpperCase() !== licenseFilter) {
      return false;
    }

    if (params.pushedWithinDays !== null && params.pushedWithinDays > 0) {
      const pushedMs = Date.parse(issue.repo.pushedAt);
      if (Number.isNaN(pushedMs)) return false;
      const ageDays = (nowMs - pushedMs) / 86_400_000;
      if (ageDays > params.pushedWithinDays) return false;
    }

    if (repoFilter && issue.repo.nameWithOwner.toLowerCase() !== repoFilter) return false;
    if (orgFilter && !issue.repo.nameWithOwner.toLowerCase().startsWith(`${orgFilter}/`)) {
      return false;
    }

    if (keyword) {
      const haystack = `${issue.title} ${issue.body} ${issue.repo.nameWithOwner} ${issue.labels
        .map((l) => l.name)
        .join(' ')}`.toLowerCase();
      if (!keyword.split(' ').every((term) => haystack.includes(term))) return false;
    }

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    switch (params.sort) {
      case 'stars':
        return b.repo.stars - a.repo.stars || b.opportunityScore - a.opportunityScore;
      case 'forks':
        return b.repo.forks - a.repo.forks || b.opportunityScore - a.opportunityScore;
      case 'reactions':
        return b.reactionCount - a.reactionCount || b.opportunityScore - a.opportunityScore;
      case 'newest':
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      case 'opportunity':
      default:
        return (
          b.opportunityScore - a.opportunityScore ||
          b.pulseScore - a.pulseScore ||
          Date.parse(b.createdAt) - Date.parse(a.createdAt)
        );
    }
  });

  return sorted;
}

export function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}m`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

export function formatRelativeAge(isoDate: string, nowMs: number = Date.now()): string {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return 'unknown';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return `${diffMo}mo ago`;
  const diffYr = Math.floor(diffDay / 365);
  return `${diffYr}y ago`;
}
