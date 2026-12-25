// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import { ExternalLink, RotateCcw, Trash2 } from 'lucide-react';
import { safeGithubUrl } from '../lib/query.ts';
import type { HiddenItem, HiddenKind, StatusResponse, ViewMode } from '../lib/types.ts';

interface SettingsPageProps {
  hidden: HiddenItem[];
  status: StatusResponse | null;
  defaultViewMode: ViewMode;
  onSetDefaultViewMode: (mode: ViewMode) => void;
  onRestoreHidden: (kind: HiddenKind, target: string) => void;
  onClearHidden: (kind?: HiddenKind) => void;
}

export function SettingsPage({
  hidden,
  status,
  defaultViewMode,
  onSetDefaultViewMode,
  onRestoreHidden,
  onClearHidden,
}: SettingsPageProps) {
  const mutedRepos = hidden.filter((h) => h.kind === 'repo');
  const hiddenIssues = hidden.filter((h) => h.kind === 'issue');
  const sourceUrl = safeGithubUrl(status?.sourceUrl || 'https://github.com/jacamar-oss/jacamar');

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-6 space-y-8">
      <div className="pb-4 border-b border-[var(--line)]">
        <h1 className="text-[20px] font-semibold tracking-tight text-[var(--ink)]">
          Settings
        </h1>
      </div>

      {/* Display Defaults */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] p-5 space-y-3">
        <h2 className="text-xs font-semibold text-[var(--ink)]">Display Defaults</h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[13px] font-medium text-[var(--ink)]">Default Issues view</div>
          </div>
          <div className="inline-flex border border-[var(--line-strong)] rounded-[4px] overflow-hidden divide-x divide-[var(--line-strong)]">
            {(
              [
                { id: 'list', label: 'List' },
                { id: 'compact', label: 'Table' },
                { id: 'by_repo', label: 'By Repo' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSetDefaultViewMode(opt.id)}
                aria-pressed={defaultViewMode === opt.id}
                className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  defaultViewMode === opt.id
                    ? 'bg-[var(--ink)] text-white'
                    : 'bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Muted Repositories */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--line)] flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[var(--ink)]">
            Muted Repositories{' '}
            <span className="font-mono-code font-normal text-[var(--muted)] ml-1">
              ({mutedRepos.length})
            </span>
          </h2>
          {mutedRepos.length > 0 && (
            <button
              type="button"
              onClick={() => onClearHidden('repo')}
              className="inline-flex items-center gap-1 text-xs text-[var(--gold)] hover:underline cursor-pointer"
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
              <span>Unmute all</span>
            </button>
          )}
        </div>
        {mutedRepos.length === 0 ? (
          <div className="px-5 py-6 text-xs text-[var(--muted)]">
            No muted repositories. Press Shift+X on an issue or Mute on a repository page to hide it.
          </div>
        ) : (
          <div className="divide-y divide-[var(--line)]">
            {mutedRepos.map((item) => (
              <div key={item.target} className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs">
                <span className="font-mono-code text-[var(--ink)]">{item.target}</span>
                <button
                  type="button"
                  onClick={() => onRestoreHidden('repo', item.target)}
                  className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Restore</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Hidden Issues */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--line)] flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[var(--ink)]">
            Hidden Issues{' '}
            <span className="font-mono-code font-normal text-[var(--muted)] ml-1">
              ({hiddenIssues.length})
            </span>
          </h2>
          {hiddenIssues.length > 0 && (
            <button
              type="button"
              onClick={() => onClearHidden('issue')}
              className="inline-flex items-center gap-1 text-xs text-[var(--gold)] hover:underline cursor-pointer"
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
              <span>Restore all</span>
            </button>
          )}
        </div>
        {hiddenIssues.length === 0 ? (
          <div className="px-5 py-6 text-xs text-[var(--muted)]">
            No individually hidden issues.
          </div>
        ) : (
          <div className="divide-y divide-[var(--line)]">
            {hiddenIssues.map((item) => (
              <div key={item.target} className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs">
                <span className="font-mono-code text-[var(--ink-secondary)]">{item.target}</span>
                <button
                  type="button"
                  onClick={() => onRestoreHidden('issue', item.target)}
                  className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Restore</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Scoring Reference */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] p-5 space-y-3">
        <h2 className="text-xs font-semibold text-[var(--ink)]">Scoring Reference</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[var(--ink-secondary)]">
          <div className="space-y-1">
            <div className="font-medium text-[var(--ink)]">Opportunity (0–100)</div>
            <p className="m-0 leading-relaxed">
              Favors untouched and unclaimed 30d+ issues; penalizes claimed, bot, and tracking issues.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-medium text-[var(--ink)]">Maintainer Pulse (0–100)</div>
            <p className="m-0 leading-relaxed">
              Rewards external PR merges within 30 days, recent push cadence, an open license, and a CONTRIBUTING.md file.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-medium text-[var(--ink)]">Spec Clarity (0–100)</div>
            <p className="m-0 leading-relaxed">
              Rewards clear descriptions, reproduction steps, code fences, checklists, and links rather than vague one-liners.
            </p>
          </div>
        </div>
      </section>

      {/* Keyboard Shortcuts */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] overflow-hidden">
        <div className="px-5 py-3">
          <h2 className="text-xs font-semibold text-[var(--ink)]">Keyboard Shortcuts</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-[var(--line)] text-xs">
          {[
            ['⌘K / Ctrl+K', 'Open command palette'],
            ['/', 'Focus issue search input'],
            ['j / k', 'Move selection down / up'],
            ['Enter', 'Open selected issue detail page'],
            ['b', 'Bookmark / unbookmark selected issue'],
            ['x / Shift+X', 'Hide issue / mute repository'],
            ['o', 'Open selected issue on GitHub'],
            ['Esc', 'Close command palette'],
          ].map(([key, desc]) => (
            <div
              key={key}
              className="px-5 py-2.5 flex items-center justify-between gap-3 border-t border-[var(--line)]"
            >
              <span className="text-[var(--ink-secondary)]">{desc}</span>
              <code className="font-mono-code text-[11px] px-1.5 py-0.5 bg-[var(--surface-subtle)] border border-[var(--line)] rounded-[2px] text-[var(--ink)]">
                {key}
              </code>
            </div>
          ))}
        </div>
      </section>

      {/* Instance */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] p-5 space-y-2.5 text-xs">
        <h2 className="text-xs font-semibold text-[var(--ink)]">Instance</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 m-0">
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--muted)]">GitHub API</dt>
            <dd className="font-mono-code text-[var(--ink)]">
              {status?.hasToken ? 'connected' : 'not connected'}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--muted)]">Rate quota remaining</dt>
            <dd className="font-mono-code text-[var(--ink)]">
              {status?.rateRemaining !== null && status?.rateRemaining !== undefined
                ? status.rateRemaining
                : '—'}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--muted)]">License</dt>
            <dd className="font-mono-code text-[var(--ink)]">AGPL-3.0</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--muted)]">Source code</dt>
            <dd>
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
              >
                <span>View repository</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
