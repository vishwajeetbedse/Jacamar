// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import { useMemo, useState } from 'react';
import { Download, ExternalLink, Search, Trash2 } from 'lucide-react';
import { StatusLabel } from '../components/StatusLabel.tsx';
import { formatCompactNumber, formatRelativeAge, safeGithubUrl } from '../lib/query.ts';
import type { Issue, SavedPreset } from '../lib/types.ts';

interface SavedPageProps {
  bookmarks: Issue[];
  presets: SavedPreset[];
  onNavigate: (path: string) => void;
  onRemoveBookmark: (issue: Issue) => void;
  onSaveNote: (issue: Issue, note: string) => Promise<void>;
  onApplyPreset: (preset: SavedPreset) => void;
  onDeletePreset: (id: string) => void;
  onExportBookmarksCsv: () => void;
  onExportBookmarksJson: () => void;
}

export function SavedPage({
  bookmarks,
  presets,
  onNavigate,
  onRemoveBookmark,
  onSaveNote,
  onApplyPreset,
  onDeletePreset,
  onExportBookmarksCsv,
  onExportBookmarksJson,
}: SavedPageProps) {
  const [query, setQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savedFlag, setSavedFlag] = useState<Record<string, boolean>>({});

  const filteredBookmarks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bookmarks;
    return bookmarks.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.repo.nameWithOwner.toLowerCase().includes(q) ||
        (b.notes || '').toLowerCase().includes(q),
    );
  }, [bookmarks, query]);

  const handleSaveNote = async (issue: Issue) => {
    const text = drafts[issue.id] ?? issue.notes ?? '';
    await onSaveNote(issue, text);
    setSavedFlag((prev) => ({ ...prev, [issue.id]: true }));
    window.setTimeout(() => {
      setSavedFlag((prev) => ({ ...prev, [issue.id]: false }));
    }, 1500);
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-6 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[var(--line)]">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[var(--ink)]">
            Saved
          </h1>
          <p className="text-xs text-[var(--muted)] mt-1">
            Bookmarks and saved filter views.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={bookmarks.length === 0}
            onClick={onExportBookmarksCsv}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--line-strong)] bg-[var(--surface)] rounded-[4px] hover:border-[var(--ink)] cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            disabled={bookmarks.length === 0}
            onClick={onExportBookmarksJson}
            className="px-2.5 py-1.5 text-xs border border-[var(--line-strong)] bg-[var(--surface)] rounded-[4px] hover:border-[var(--ink)] cursor-pointer disabled:opacity-40"
          >
            Export JSON
          </button>
        </div>
      </div>

      {/* Saved Search Presets */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold text-[var(--ink)]">
          Saved Filter Views{' '}
          <span className="font-mono-code font-normal text-[var(--muted)] ml-1">
            ({presets.length})
          </span>
        </h2>

        {presets.length === 0 ? (
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] px-4 py-6 text-xs text-[var(--muted)]">
            Save a filter combination from the Issues sidebar to reopen it in one click.
          </div>
        ) : (
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--surface-subtle)] border-b border-[var(--line)] text-[11px] font-medium text-[var(--muted)]">
                  <th className="py-2 px-4">Name</th>
                  <th className="py-2 px-4">Languages</th>
                  <th className="py-2 px-4">Mode</th>
                  <th className="py-2 px-4">Labels</th>
                  <th className="py-2 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {presets.map((preset) => (
                  <tr key={preset.id} className="hover:bg-[var(--surface-hover)]">
                    <td className="py-2.5 px-4 font-medium text-[var(--ink)]">{preset.name}</td>
                    <td className="py-2.5 px-4 font-mono-code text-[var(--ink-secondary)]">
                      {preset.params.languages.join(', ') || 'any'}
                    </td>
                    <td className="py-2.5 px-4 font-mono-code text-[var(--ink-secondary)]">
                      {preset.params.mode}
                    </td>
                    <td className="py-2.5 px-4 font-mono-code text-[var(--muted)]">
                      {preset.params.labels.join(', ') || 'any'}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          onApplyPreset(preset);
                          onNavigate('/');
                        }}
                        className="text-[var(--accent)] font-medium hover:underline cursor-pointer"
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePreset(preset.id)}
                        className="text-[var(--muted)] hover:text-[var(--gold)] cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Bookmarked Issues */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-semibold text-[var(--ink)]">
            Bookmarked Issues{' '}
            <span className="font-mono-code font-normal text-[var(--muted)] ml-1">
              ({bookmarks.length})
            </span>
          </h2>
          {bookmarks.length > 0 && (
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[var(--muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search saved issues or notes..."
                aria-label="Search saved bookmarks"
                className="wb-input pl-8 pr-3 py-1 text-xs w-60"
              />
            </div>
          )}
        </div>

        {filteredBookmarks.length === 0 ? (
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] px-4 py-12 text-center text-xs text-[var(--muted)]">
            {bookmarks.length === 0
              ? 'No saved issues yet.'
              : 'No matching bookmarks.'}
          </div>
        ) : (
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[4px] divide-y divide-[var(--line)]">
            {filteredBookmarks.map((issue) => {
              const draft = drafts[issue.id] ?? issue.notes ?? '';
              const isDirty = draft !== (issue.notes || '');
              return (
                <article key={issue.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono-code font-medium text-[var(--ink-secondary)]">
                          {issue.repo.nameWithOwner}#{issue.number}
                        </span>
                        <StatusLabel status={issue.status} />
                        <span className="font-mono-code text-[var(--muted)]">
                          {formatCompactNumber(issue.repo.stars)}{' '}
                          {issue.repo.stars === 1 ? 'star' : 'stars'}
                        </span>
                        <span className="font-mono-code text-[var(--muted)]">
                          {formatRelativeAge(issue.createdAt)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/issues/${encodeURIComponent(issue.id)}`)}
                        className="text-left text-[15px] font-semibold text-[var(--ink)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {issue.title}
                      </button>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 text-xs">
                      <span className="font-mono-code font-semibold text-[var(--ink)]">
                        {issue.opportunityScore}
                      </span>
                      <a
                        href={safeGithubUrl(issue.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--muted)] hover:text-[var(--ink)]"
                      >
                        <span>GitHub</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onRemoveBookmark(issue)}
                        aria-label={`Remove bookmark for ${issue.title}`}
                        className="text-[var(--muted)] hover:text-[var(--gold)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <textarea
                      value={draft}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [issue.id]: e.target.value }))}
                      rows={2}
                      maxLength={4000}
                      placeholder="Add personal note..."
                      aria-label={`Note for ${issue.title}`}
                      className="wb-input flex-1 px-2.5 py-1.5 text-xs resize-y"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveNote(issue)}
                      disabled={!isDirty && !savedFlag[issue.id]}
                      className="self-end sm:self-start px-3 py-1.5 text-xs font-medium bg-[var(--ink)] text-white rounded-[4px] hover:bg-[#27272A] cursor-pointer disabled:opacity-40 whitespace-nowrap"
                    >
                      {savedFlag[issue.id] ? 'Saved' : 'Save note'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
