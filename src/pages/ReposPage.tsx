// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import { useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { formatCompactNumber, formatRelativeAge, safeGithubUrl } from '../lib/query.ts';
import type { RepoSummary } from '../lib/types.ts';

type RepoSort = 'pulse' | 'untouched' | 'stars' | 'externalMerged30d';

interface ReposPageProps {
  repos: RepoSummary[];
  onNavigate: (path: string) => void;
}

export function ReposPage({ repos, onNavigate }: ReposPageProps) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<RepoSort>('pulse');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? repos.filter(
          (r) =>
            r.nameWithOwner.toLowerCase().includes(q) ||
            r.description.toLowerCase().includes(q) ||
            r.language.toLowerCase().includes(q),
        )
      : repos;

    return [...list].sort((a, b) => {
      switch (sort) {
        case 'untouched':
          return b.untouchedCount - a.untouchedCount || b.pulseScore - a.pulseScore;
        case 'stars':
          return b.stars - a.stars || b.pulseScore - a.pulseScore;
        case 'externalMerged30d':
          return b.externalMerged30d - a.externalMerged30d || b.pulseScore - a.pulseScore;
        case 'pulse':
        default:
          return b.pulseScore - a.pulseScore || b.untouchedCount - a.untouchedCount;
      }
    });
  }, [repos, query, sort]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[var(--line)]">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[var(--ink)]">
            Repositories
          </h1>
          <p className="text-xs text-[var(--muted)] mt-1 tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'repository' : 'repositories'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[var(--muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter repositories..."
              aria-label="Filter repositories"
              className="wb-input pl-8 pr-3 py-1.5 text-xs w-56"
            />
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as RepoSort)}
            aria-label="Sort repositories"
            className="wb-input px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <option value="pulse">Sort: Maintainer Pulse</option>
            <option value="untouched">Sort: Untouched Issues</option>
            <option value="externalMerged30d">Sort: External PRs (30d)</option>
            <option value="stars">Sort: Stars</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] py-14 text-center text-xs text-[var(--muted)]">
          No repositories match this filter. Try returning to Issues to broaden your search.
        </div>
      ) : (
        <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] divide-y divide-[var(--line)]">
          {filtered.map((repo) => {
            const [owner, name] = repo.nameWithOwner.split('/');
            const topIssue = repo.issues[0];
            return (
              <div key={repo.nameWithOwner} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[var(--surface-hover)] transition-colors">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`)
                      }
                      className="font-mono-code text-[14px] font-semibold text-[var(--ink)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      {repo.nameWithOwner}
                    </button>
                    <span className="text-xs text-[var(--muted)]">{repo.language || 'Unknown'}</span>
                    <span className="text-xs font-mono-code text-[var(--muted)]">
                      {repo.license || 'No license'}
                    </span>
                    {repo.hasContributing && (
                      <span className="text-[11px] text-[var(--accent)] font-mono-code">
                        CONTRIBUTING.md
                      </span>
                    )}
                    <a
                      href={safeGithubUrl(repo.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-[11px] text-[var(--muted)] hover:text-[var(--ink)]"
                    >
                      <span>GitHub</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>

                  <p className="text-[12.5px] text-[var(--ink-secondary)] m-0 line-clamp-1">
                    {repo.description || 'No repository description provided.'}
                  </p>

                  {topIssue && (
                    <div className="text-xs text-[var(--muted)] truncate">
                      Top:{' '}
                      <button
                        type="button"
                        onClick={() => onNavigate(`/issues/${encodeURIComponent(topIssue.id)}`)}
                        className="text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        #{topIssue.number} {topIssue.title}
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 shrink-0 text-xs tabular-nums">
                  <div className="w-28 space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--muted)]">Pulse</span>
                      <span className="font-mono-code font-semibold text-[var(--ink)]">{repo.pulseScore}</span>
                    </div>
                    <div className="h-[5px] bg-[var(--surface-subtle)] border border-[var(--line)] rounded-[1px] overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.min(100, repo.pulseScore)}%`,
                          backgroundColor:
                            repo.pulseScore >= 70 ? '#0D6E5D' : repo.pulseScore >= 45 ? '#855E12' : '#9A4D1F',
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-4 text-right font-mono-code">
                    <div>
                      <div className="text-[13px] font-semibold text-[var(--accent)]">
                        {repo.untouchedCount}
                      </div>
                      <div className="text-[10px] font-sans text-[var(--muted)]">untouched</div>
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold text-[var(--ink)]">
                        {repo.externalMerged30d}
                      </div>
                      <div className="text-[10px] font-sans text-[var(--muted)]">ext 30d</div>
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold text-[var(--ink)]">
                        {formatCompactNumber(repo.stars)}
                      </div>
                      <div className="text-[10px] font-sans text-[var(--muted)]">stars</div>
                    </div>
                    <div>
                      <div className="text-[12px] text-[var(--ink-secondary)] leading-[19px]">
                        {formatRelativeAge(repo.pushedAt)}
                      </div>
                      <div className="text-[10px] font-sans text-[var(--muted)]">pushed</div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
