// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import { useState } from 'react';
import { ArrowLeft, Bookmark, Check, Copy, ExternalLink, Volume2, VolumeX } from 'lucide-react';
import { ScoreBars } from '../components/ScoreBars.tsx';
import { StatusLabel } from '../components/StatusLabel.tsx';
import { getIssueExcerpt } from '../lib/markdown.ts';
import { formatCompactNumber, formatRelativeAge, safeGithubUrl } from '../lib/query.ts';
import type { HiddenItem, Issue, RepoSummary } from '../lib/types.ts';

interface RepoDetailPageProps {
  owner: string;
  name: string;
  repos: RepoSummary[];
  hidden: HiddenItem[];
  onNavigate: (path: string) => void;
  onToggleBookmark: (issue: Issue) => void;
  onMuteRepo: (repo: string) => void;
  onRestoreRepo: (repo: string) => void;
  onFilterByRepo: (repo: string) => void;
}

export function RepoDetailPage({
  owner,
  name,
  repos,
  hidden,
  onNavigate,
  onToggleBookmark,
  onMuteRepo,
  onRestoreRepo,
  onFilterByRepo,
}: RepoDetailPageProps) {
  const [copiedScope, setCopiedScope] = useState(false);
  const fullName = `${owner}/${name}`;
  const repo = repos.find((r) => r.nameWithOwner.toLowerCase() === fullName.toLowerCase()) || null;
  const isMuted = hidden.some(
    (h) => h.kind === 'repo' && h.target.toLowerCase() === fullName.toLowerCase(),
  );

  if (!repo) {
    return (
      <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-16 text-center space-y-3">
        <p className="text-[15px] font-semibold text-[var(--ink)]">
          No loaded issues for <span className="font-mono-code">{fullName}</span>
        </p>
        <p className="text-xs text-[var(--muted)]">
          Return to Issues to search specifically for this repository, or browse the repositories directory.
        </p>
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => onFilterByRepo(fullName)}
            className="px-3 py-1.5 text-xs font-medium bg-[var(--ink)] text-white rounded-[4px] cursor-pointer"
          >
            Search {fullName}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/repos')}
            className="px-3 py-1.5 text-xs font-medium border border-[var(--line-strong)] bg-[var(--surface)] rounded-[4px] cursor-pointer"
          >
            All repositories
          </button>
        </div>
      </div>
    );
  }

  const copyScope = async () => {
    try {
      await navigator.clipboard.writeText(`repo:${repo.nameWithOwner}`);
      setCopiedScope(true);
      window.setTimeout(() => setCopiedScope(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const groups: Array<{ title: string; items: Issue[] }> = [
    {
      title: 'Untouched',
      items: repo.issues.filter((i) => i.status === 'untouched'),
    },
    {
      title: 'Open 30d+',
      items: repo.issues.filter((i) => i.status === 'forgotten_gold'),
    },
    {
      title: 'Claimed & PR Linked',
      items: repo.issues.filter((i) => i.status === 'claimed' || i.status === 'pr_linked'),
    },
    {
      title: 'Active & Other',
      items: repo.issues.filter((i) => i.status === 'active' || i.status === 'closed'),
    },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex items-center gap-2 text-xs text-[var(--muted)] pb-3 border-b border-[var(--line)]">
        <button
          type="button"
          onClick={() => onNavigate('/repos')}
          className="inline-flex items-center gap-1 hover:text-[var(--ink)] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Repositories</span>
        </button>
        <span aria-hidden="true">/</span>
        <span className="font-mono-code text-[var(--ink)]">{repo.nameWithOwner}</span>
      </div>

      {/* Repo header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-2 min-w-0 max-w-2xl">
          <h1 className="font-mono-code text-[22px] sm:text-[25px] font-semibold tracking-tight text-[var(--ink)]">
            {repo.nameWithOwner}
          </h1>
          <p className="text-[13.5px] text-[var(--ink-secondary)] leading-relaxed m-0">
            {repo.description || 'No description provided.'}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--muted)] font-mono-code">
            <span>{repo.language || 'Unknown'}</span>
            <span>·</span>
            <span>{repo.license || 'No license'}</span>
            <span>·</span>
            <span>pushed {formatRelativeAge(repo.pushedAt)}</span>
            {repo.hasContributing && (
              <>
                <span>·</span>
                <span className="text-[var(--accent)]">CONTRIBUTING.md</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={safeGithubUrl(repo.url)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--ink)] text-white rounded-[4px] hover:bg-[#27272A]"
          >
            <span>Open on GitHub</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={() => onFilterByRepo(repo.nameWithOwner)}
            className="px-3 py-1.5 text-xs font-medium bg-[var(--surface)] border border-[var(--line-strong)] rounded-[4px] hover:border-[var(--accent)] cursor-pointer"
          >
            Filter feed
          </button>
          <button
            type="button"
            onClick={copyScope}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[var(--ink-secondary)] bg-[var(--surface)] border border-[var(--line-strong)] rounded-[4px] hover:text-[var(--ink)] cursor-pointer"
          >
            {copiedScope ? (
              <>
                <Check className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" aria-hidden="true" />
                <span>Copy scope</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => (isMuted ? onRestoreRepo(repo.nameWithOwner) : onMuteRepo(repo.nameWithOwner))}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border rounded-[4px] cursor-pointer ${
              isMuted
                ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-tint)]'
                : 'border-[var(--line-strong)] text-[var(--gold)] bg-[var(--surface)] hover:bg-[var(--danger-tint)]'
            }`}
          >
            {isMuted ? (
              <>
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Unmute</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mute</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Metrics strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 bg-[var(--surface)] border border-[var(--line)] rounded-[4px] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)]">
        {[
          { label: 'Pulse', value: `${repo.pulseScore}`, tone: 'text-[var(--accent)]' },
          { label: 'Stars', value: formatCompactNumber(repo.stars), tone: 'text-[var(--ink)]' },
          { label: 'Forks', value: formatCompactNumber(repo.forks), tone: 'text-[var(--ink)]' },
          { label: 'Watchers', value: formatCompactNumber(repo.watchers), tone: 'text-[var(--ink)]' },
          { label: 'Merged PRs (30d)', value: String(repo.externalMerged30d), tone: 'text-[var(--ink)]' },
          { label: 'Last merge', value: repo.lastMergedAt ? formatRelativeAge(repo.lastMergedAt) : '—', tone: 'text-[var(--ink-secondary)]' },
        ].map((stat) => (
          <div key={stat.label} className="px-4 py-3">
            <div className="text-[11px] text-[var(--muted)]">{stat.label}</div>
            <div className={`font-mono-code text-[16px] font-semibold mt-0.5 tabular-nums ${stat.tone}`}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Grouped issues */}
      <div className="space-y-5">
        {groups.map((group) => (
          <section key={group.title} className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--line)] bg-[var(--surface-subtle)] flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[var(--ink)]">
                {group.title}{' '}
                <span className="font-mono-code font-normal text-[var(--muted)] ml-1">
                  ({group.items.length})
                </span>
              </h2>
            </div>
            <div className="divide-y divide-[var(--line)]">
              {group.items.map((issue) => {
                const excerpt = getIssueExcerpt(issue.body, 140);
                return (
                  <div key={issue.id} className="px-4 py-3.5 flex items-start justify-between gap-4 hover:bg-[var(--surface-hover)]">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono-code text-[var(--muted)]">#{issue.number}</span>
                        <StatusLabel status={issue.status} />
                        <span className="font-mono-code text-[var(--muted)]">
                          opened {formatRelativeAge(issue.createdAt)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/issues/${encodeURIComponent(issue.id)}`)}
                        className="text-left text-[14px] font-semibold text-[var(--ink)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {issue.title}
                      </button>
                      {excerpt && (
                        <p className="text-xs text-[var(--ink-secondary)] m-0 line-clamp-1">
                          {excerpt}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <ScoreBars
                        opportunityScore={issue.opportunityScore}
                        pulseScore={issue.pulseScore}
                        clarityScore={issue.clarityScore}
                        compact
                      />
                      <button
                        type="button"
                        onClick={() => onToggleBookmark(issue)}
                        aria-label={issue.bookmarked ? 'Remove bookmark' : 'Save issue'}
                        className={`p-1 cursor-pointer ${
                          issue.bookmarked
                            ? 'text-[var(--accent)]'
                            : 'text-[var(--muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <Bookmark
                          className="w-4 h-4"
                          fill={issue.bookmarked ? 'currentColor' : 'none'}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
