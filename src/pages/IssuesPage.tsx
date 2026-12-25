// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  FolderGit2,
  Link2,
  List,
  RefreshCw,
  Search,
  Table2,
} from 'lucide-react';
import { FilterRail } from '../components/FilterRail.tsx';
import { ScoreBars } from '../components/ScoreBars.tsx';
import { StatusLabel } from '../components/StatusLabel.tsx';
import { getIssueExcerpt } from '../lib/markdown.ts';
import {
  POPULAR_LANGUAGES,
  formatCompactNumber,
  formatRelativeAge,
  safeGithubUrl,
  sanitizeHexColor,
} from '../lib/query.ts';
import { aggregateRepos, buildWhySurfaced } from '../lib/repos.ts';
import type {
  Issue,
  SavedPreset,
  SearchMeta,
  SearchParams,
  StatusResponse,
  ViewMode,
} from '../lib/types.ts';

interface IssuesPageProps {
  params: SearchParams;
  issues: Issue[];
  meta: SearchMeta | null;
  status: StatusResponse | null;
  presets: SavedPreset[];
  loading: boolean;
  error: string | null;
  demoMode: boolean;
  viewMode: ViewMode;
  onParamsChange: (patch: Partial<SearchParams>) => void;
  onResetParams: () => void;
  onRefresh: () => void;
  onEnterDemo: () => void;
  onSetViewMode: (mode: ViewMode) => void;
  onNavigate: (path: string) => void;
  onToggleBookmark: (issue: Issue) => void;
  onHideIssue: (issue: Issue) => void;
  onMuteRepo: (repo: string) => void;
  onBulkBookmark: (issues: Issue[]) => void;
  onBulkHide: (issues: Issue[]) => void;
  onApplyPreset: (preset: SavedPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onCopyShareUrl: () => void;
}

export function IssuesPage({
  params,
  issues,
  meta,
  status,
  presets,
  loading,
  error,
  demoMode,
  viewMode,
  onParamsChange,
  onResetParams,
  onRefresh,
  onEnterDemo,
  onSetViewMode,
  onNavigate,
  onToggleBookmark,
  onHideIssue,
  onMuteRepo,
  onBulkBookmark,
  onBulkHide,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onExportCsv,
  onExportJson,
  onCopyShareUrl,
}: IssuesPageProps) {
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [copiedQuery, setCopiedQuery] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSelectedIndex(-1);
    setCheckedIds((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(issues.map((i) => i.id));
      const next = new Set<string>();
      for (const id of prev) {
        if (valid.has(id)) next.add(id);
      }
      return next;
    });
  }, [issues]);

  // Keyboard triage
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === '/' && !isTyping && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (isTyping || e.metaKey || e.ctrlKey || issues.length === 0) return;

      if (e.key === 'j') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(issues.length - 1, i < 0 ? 0 : i + 1));
      } else if (e.key === 'k') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(0, i < 0 ? 0 : i - 1));
      } else if (e.key === 'Enter' && selectedIndex >= 0 && issues[selectedIndex]) {
        e.preventDefault();
        onNavigate(`/issues/${encodeURIComponent(issues[selectedIndex].id)}`);
      } else if (e.key === 'b' && selectedIndex >= 0 && issues[selectedIndex]) {
        e.preventDefault();
        onToggleBookmark(issues[selectedIndex]);
      } else if (e.key === 'x' && !e.shiftKey && selectedIndex >= 0 && issues[selectedIndex]) {
        e.preventDefault();
        onHideIssue(issues[selectedIndex]);
      } else if (e.key === 'X' && e.shiftKey && selectedIndex >= 0 && issues[selectedIndex]) {
        e.preventDefault();
        onMuteRepo(issues[selectedIndex].repo.nameWithOwner);
      } else if (e.key === 'o' && selectedIndex >= 0 && issues[selectedIndex]) {
        e.preventDefault();
        window.open(safeGithubUrl(issues[selectedIndex].url), '_blank', 'noopener,noreferrer');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [issues, selectedIndex, onNavigate, onToggleBookmark, onHideIssue, onMuteRepo]);

  const toggleLanguage = (lang: string) => {
    const exists = params.languages.some((l) => l.toLowerCase() === lang.toLowerCase());
    if (exists) {
      onParamsChange({ languages: params.languages.filter((l) => l.toLowerCase() !== lang.toLowerCase()) });
    } else if (params.languages.length < 4) {
      onParamsChange({ languages: [...params.languages, lang] });
    }
  };

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allChecked = issues.length > 0 && checkedIds.size === issues.length;
  const toggleCheckAll = () => {
    if (allChecked) setCheckedIds(new Set());
    else setCheckedIds(new Set(issues.map((i) => i.id)));
  };

  const selectedIssues = useMemo(
    () => issues.filter((i) => checkedIds.has(i.id)),
    [issues, checkedIds],
  );

  const groupedRepos = useMemo(() => aggregateRepos(issues), [issues]);

  const summary = useMemo(() => {
    const untouched = issues.filter((i) => i.status === 'untouched').length;
    const forgotten = issues.filter((i) => i.status === 'forgotten_gold').length;
    const avgPulse =
      issues.length > 0
        ? Math.round(issues.reduce((sum, i) => sum + i.pulseScore, 0) / issues.length)
        : 0;
    return { total: issues.length, untouched, forgotten, avgPulse };
  }, [issues]);

  const copyQuery = async () => {
    if (!meta?.query) return;
    try {
      await navigator.clipboard.writeText(meta.query);
      setCopiedQuery(true);
      window.setTimeout(() => setCopiedQuery(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-[264px_minmax(0,1fr)] min-h-[calc(100vh-50px)]">
      <FilterRail
        params={params}
        presets={presets}
        onChange={onParamsChange}
        onReset={onResetParams}
        onApplyPreset={onApplyPreset}
        onSavePreset={onSavePreset}
        onDeletePreset={onDeletePreset}
      />

      <div className="min-w-0 flex flex-col">
        {/* Search & language toolbar */}
        <div className="bg-[var(--surface)] border-b border-[var(--line)] px-4 sm:px-6 py-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-[var(--muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={params.q}
                onChange={(e) => onParamsChange({ q: e.target.value })}
                placeholder="Search issues..."
                aria-label="Search issues"
                className="wb-input w-full pl-8 pr-3 py-1.5 text-[13px]"
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[var(--surface)] border border-[var(--line-strong)] rounded-[4px] hover:border-[#B8B8C0] cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={onCopyShareUrl}
                aria-label="Copy shareable filter URL"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[var(--ink-secondary)] bg-[var(--surface)] border border-[var(--line-strong)] rounded-[4px] hover:border-[#B8B8C0] hover:text-[var(--ink)] cursor-pointer"
                title="Copy shareable URL"
              >
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Share</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1" role="group" aria-label="Filter by language">
              {POPULAR_LANGUAGES.map((lang) => {
                const active = params.languages.some((l) => l.toLowerCase() === lang.toLowerCase());
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => toggleLanguage(lang)}
                    aria-pressed={active}
                    className={`text-xs pb-0.5 border-b cursor-pointer transition-colors ${
                      active
                        ? 'font-medium text-[var(--ink)] border-[var(--ink)]'
                        : 'text-[var(--muted)] border-transparent hover:text-[var(--ink)]'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div
                className="inline-flex border border-[var(--line-strong)] rounded-[4px] overflow-hidden divide-x divide-[var(--line-strong)]"
                role="group"
                aria-label="Result view mode"
              >
                {(
                  [
                    { id: 'list', label: 'List', icon: List },
                    { id: 'compact', label: 'Table', icon: Table2 },
                    { id: 'by_repo', label: 'By Repo', icon: FolderGit2 },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSetViewMode(id)}
                    aria-pressed={viewMode === id}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium cursor-pointer ${
                      viewMode === id
                        ? 'bg-[var(--ink)] text-white'
                        : 'bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <Icon className="w-3 h-3" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <div className="hidden sm:flex items-center gap-1">
                <button
                  type="button"
                  onClick={onExportCsv}
                  disabled={issues.length === 0}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[var(--ink-secondary)] border border-[var(--line-strong)] rounded-[4px] hover:border-[#B8B8C0] hover:text-[var(--ink)] cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3 h-3" aria-hidden="true" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={onExportJson}
                  disabled={issues.length === 0}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[var(--ink-secondary)] border border-[var(--line-strong)] rounded-[4px] hover:border-[#B8B8C0] hover:text-[var(--ink)] cursor-pointer disabled:opacity-50"
                >
                  <span>JSON</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Summary & compiled query strip */}
        <div className="bg-[var(--surface-subtle)] border-b border-[var(--line)] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--ink-secondary)] tabular-nums">
            <span>
              <strong className="font-semibold text-[var(--ink)]">{summary.total}</strong> issues
            </span>
            <span>
              <strong className="font-semibold text-[var(--accent)]">{summary.untouched}</strong> untouched
            </span>
            <span>
              <strong className="font-semibold text-[var(--gold)]">{summary.forgotten}</strong> open 30d+
            </span>
            <span>
              <strong className="font-semibold text-[var(--ink)]">{summary.avgPulse}</strong> avg pulse
            </span>
            {!demoMode && status?.rateRemaining !== null && status?.rateRemaining !== undefined && (
              <span className="font-mono-code text-[11px] text-[var(--muted)]">
                quota {formatCompactNumber(status.rateRemaining)}
              </span>
            )}
          </div>

          {meta?.query && (
            <div className="flex items-center gap-2 min-w-0 max-w-full">
              <code className="font-mono-code text-[11px] text-[var(--muted)] truncate max-w-[340px] sm:max-w-[460px]">
                {meta.query}
              </code>
              <button
                type="button"
                onClick={copyQuery}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer shrink-0"
              >
                {copiedQuery ? (
                  <>
                    <Check className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>Copy query</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Bulk action bar */}
        {checkedIds.size > 0 && (
          <div className="bg-[var(--accent-tint)] border-b border-[#B9DDD6] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[var(--ink)] tabular-nums">
              {checkedIds.size} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onBulkBookmark(selectedIssues);
                  setCheckedIds(new Set());
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[var(--surface)] border border-[var(--line-strong)] rounded-[4px] hover:border-[var(--accent)] cursor-pointer"
              >
                <Bookmark className="w-3 h-3" aria-hidden="true" />
                <span>Save selected</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onBulkHide(selectedIssues);
                  setCheckedIds(new Set());
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[var(--surface)] border border-[var(--line-strong)] rounded-[4px] hover:border-[var(--gold)] text-[var(--gold)] cursor-pointer"
              >
                <EyeOff className="w-3 h-3" aria-hidden="true" />
                <span>Hide selected</span>
              </button>
              <button
                type="button"
                onClick={() => setCheckedIds(new Set())}
                className="text-xs text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer px-1"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Errors / partial errors */}
        {error && (
          <div className="px-4 sm:px-6 py-4 bg-[var(--danger-tint)] border-b border-[#E5C1B5] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--gold)]">
            <span>{error}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRefresh}
                className="font-medium underline cursor-pointer"
              >
                Retry
              </button>
              {!demoMode && status && !status.hasToken && (
                <button
                  type="button"
                  onClick={onEnterDemo}
                  className="px-2.5 py-1 font-medium bg-[var(--surface)] border border-[var(--gold)] rounded-[4px] cursor-pointer"
                >
                  Load sample issues
                </button>
              )}
            </div>
          </div>
        )}

        {/* Empty / Loading / Content */}
        {loading && issues.length === 0 ? (
          <div className="divide-y divide-[var(--line)] bg-[var(--surface)]">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="px-4 sm:px-6 py-4 space-y-2 animate-pulse">
                <div className="h-3 w-48 bg-[var(--surface-subtle)] rounded-[2px]" />
                <div className="h-4 w-3/4 bg-[var(--surface-subtle)] rounded-[2px]" />
                <div className="h-3 w-1/2 bg-[var(--surface-subtle)] rounded-[2px]" />
              </div>
            ))}
          </div>
        ) : issues.length === 0 ? (
          <div className="px-6 py-16 text-center bg-[var(--surface)] flex-1">
            <p className="text-[14px] font-medium text-[var(--ink)]">
              No issues match your current filters.
            </p>
            <p className="text-xs text-[var(--muted)] mt-1">
              {status && !status.hasToken && !demoMode
                ? 'Configure GITHUB_TOKEN in your environment to query live GitHub issues, or explore sample data.'
                : 'Try broadening languages, clearing keyword search, or resetting label filters.'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={onResetParams}
                className="px-3 py-1.5 text-xs font-medium border border-[var(--line-strong)] bg-[var(--surface)] rounded-[4px] hover:border-[var(--ink)] cursor-pointer"
              >
                Reset filters
              </button>
              {status && !status.hasToken && !demoMode && (
                <button
                  type="button"
                  onClick={onEnterDemo}
                  className="px-3 py-1.5 text-xs font-medium bg-[var(--accent)] text-white rounded-[4px] hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  Load sample issues
                </button>
              )}
            </div>
          </div>
        ) : viewMode === 'compact' ? (
          <div className="overflow-x-auto bg-[var(--surface)]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--surface-subtle)] text-[11px] font-medium text-[var(--muted)]">
                  <th className="py-2 pl-4 sm:pl-6 pr-2 w-8">
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={toggleCheckAll}
                      aria-label="Select all issues"
                      className="w-3.5 h-3.5 accent-[#0D6E5D] rounded-[2px] cursor-pointer"
                    />
                  </th>
                  <th className="py-2 px-2">Score</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Repository</th>
                  <th className="py-2 px-2">Issue</th>
                  <th className="py-2 px-2 text-right">Stars</th>
                  <th className="py-2 px-2 text-right">Pulse</th>
                  <th className="py-2 px-2 text-right">Opened</th>
                  <th className="py-2 pl-2 pr-4 sm:pr-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {issues.map((issue, idx) => {
                  const [owner, name] = issue.repo.nameWithOwner.split('/');
                  const active = idx === selectedIndex;
                  return (
                    <tr
                      key={issue.id}
                      className={`transition-colors ${
                        active ? 'bg-[var(--surface-subtle)]' : 'hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <td className="py-2.5 pl-4 sm:pl-6 pr-2">
                        <input
                          type="checkbox"
                          checked={checkedIds.has(issue.id)}
                          onChange={() => toggleCheck(issue.id)}
                          aria-label={`Select ${issue.repo.nameWithOwner}#${issue.number}`}
                          className="w-3.5 h-3.5 accent-[#0D6E5D] rounded-[2px] cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-2 font-mono-code font-semibold text-xs text-[var(--ink)] tabular-nums">
                        {issue.opportunityScore}
                      </td>
                      <td className="py-2.5 px-2">
                        <StatusLabel status={issue.status} />
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`)
                          }
                          className="font-mono-code text-xs text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          {issue.repo.nameWithOwner}
                        </button>
                      </td>
                      <td className="py-2.5 px-2 max-w-[440px]">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/issues/${encodeURIComponent(issue.id)}`)}
                          className="text-left text-[13px] font-medium text-[var(--ink)] hover:text-[var(--accent)] truncate block w-full cursor-pointer"
                        >
                          <span className="font-mono-code text-[var(--muted)] font-normal mr-1.5">
                            #{issue.number}
                          </span>
                          {issue.title}
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-code text-xs text-[var(--muted)] tabular-nums">
                        {formatCompactNumber(issue.repo.stars)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-code text-xs text-[var(--ink-secondary)] tabular-nums">
                        {issue.pulseScore}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-code text-[11px] text-[var(--muted)] whitespace-nowrap">
                        {formatRelativeAge(issue.createdAt)}
                      </td>
                      <td className="py-2.5 pl-2 pr-4 sm:pr-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleBookmark(issue)}
                            aria-label={issue.bookmarked ? 'Remove bookmark' : 'Save issue'}
                            className={`p-1 rounded-[3px] cursor-pointer ${
                              issue.bookmarked
                                ? 'text-[var(--accent)]'
                                : 'text-[var(--muted)] hover:text-[var(--ink)]'
                            }`}
                          >
                            <Bookmark
                              className="w-3.5 h-3.5"
                              fill={issue.bookmarked ? 'currentColor' : 'none'}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onHideIssue(issue)}
                            aria-label="Hide issue"
                            className="p-1 rounded-[3px] text-[var(--muted)] hover:text-[var(--gold)] cursor-pointer"
                          >
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : viewMode === 'by_repo' ? (
          <div className="divide-y divide-[var(--line)] bg-[var(--surface)]">
            {groupedRepos.map((repo) => {
              const [owner, name] = repo.nameWithOwner.split('/');
              return (
                <section key={repo.nameWithOwner} className="px-4 sm:px-6 py-4 space-y-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-[var(--line)]">
                    <div className="flex flex-wrap items-baseline gap-2.5 min-w-0">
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
                      <span className="font-mono-code text-xs text-[var(--muted)] tabular-nums">
                        {formatCompactNumber(repo.stars)} stars
                      </span>
                      <span className="font-mono-code text-xs text-[var(--accent)] tabular-nums">
                        pulse {repo.pulseScore}
                      </span>
                      {repo.externalMerged30d > 0 && (
                        <span className="text-xs text-[var(--ink-secondary)] tabular-nums">
                          {repo.externalMerged30d} ext PRs/30d
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`)
                      }
                      className="text-xs text-[var(--accent)] hover:underline cursor-pointer shrink-0"
                    >
                      Open repository ({repo.issueCount})
                    </button>
                  </div>

                  <div className="divide-y divide-[var(--line)]">
                    {repo.issues.map((issue) => (
                      <div key={issue.id} className="py-2 flex items-center justify-between gap-4">
                        <div className="min-w-0 flex items-center gap-3">
                          <span className="font-mono-code text-xs font-semibold text-[var(--ink)] w-7 tabular-nums shrink-0">
                            {issue.opportunityScore}
                          </span>
                          <StatusLabel status={issue.status} />
                          <button
                            type="button"
                            onClick={() => onNavigate(`/issues/${encodeURIComponent(issue.id)}`)}
                            className="text-left text-[13px] text-[var(--ink)] hover:text-[var(--accent)] truncate cursor-pointer"
                          >
                            <span className="font-mono-code text-[var(--muted)] mr-1.5">
                              #{issue.number}
                            </span>
                            {issue.title}
                          </button>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="hidden sm:inline font-mono-code text-[11px] text-[var(--muted)]">
                            {formatRelativeAge(issue.createdAt)}
                          </span>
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
                              className="w-3.5 h-3.5"
                              fill={issue.bookmarked ? 'currentColor' : 'none'}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          /* List View (default) */
          <div className="bg-[var(--surface)]">
            <div className="px-4 sm:px-6 py-1.5 border-b border-[var(--line)] flex items-center justify-between text-[11px] text-[var(--muted)] bg-[var(--surface)]">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allChecked}
                  onChange={toggleCheckAll}
                  className="w-3.5 h-3.5 accent-[#0D6E5D] rounded-[2px] cursor-pointer"
                />
                <span>Select all</span>
              </label>
            </div>

            <div className="divide-y divide-[var(--line)]">
              {issues.map((issue, idx) => {
                const [owner, name] = issue.repo.nameWithOwner.split('/');
                const active = idx === selectedIndex;
                const excerpt = getIssueExcerpt(issue.body, 155);
                const reasons = buildWhySurfaced(issue);

                return (
                  <article
                    key={issue.id}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`px-4 sm:px-6 py-3.5 transition-colors ${
                      active ? 'bg-[var(--surface-hover)]' : 'bg-[var(--surface)]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checkedIds.has(issue.id)}
                        onChange={() => toggleCheck(issue.id)}
                        aria-label={`Select ${issue.repo.nameWithOwner}#${issue.number}`}
                        className="mt-1 w-3.5 h-3.5 accent-[#0D6E5D] rounded-[2px] cursor-pointer shrink-0"
                      />

                      <div className="flex-1 min-w-0 space-y-1.5">
                        {/* Repo + status line */}
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`)
                            }
                            className="font-mono-code font-medium text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            {issue.repo.nameWithOwner}
                          </button>
                          <span className="font-mono-code text-[var(--muted)]">#{issue.number}</span>
                          <StatusLabel status={issue.status} />
                          <span className="text-[var(--muted)]">·</span>
                          <span className="text-[var(--muted)]">{issue.repo.language || 'Unknown'}</span>
                          <span className="text-[var(--muted)] font-mono-code tabular-nums">
                            {formatCompactNumber(issue.repo.stars)}{' '}
                            {issue.repo.stars === 1 ? 'star' : 'stars'}
                          </span>
                          <span className="text-[var(--muted)] font-mono-code">
                            {formatRelativeAge(issue.createdAt)}
                          </span>
                        </div>

                        {/* Title */}
                        <div>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/issues/${encodeURIComponent(issue.id)}`)}
                            className="text-left text-[15px] font-semibold tracking-tight text-[var(--ink)] hover:text-[var(--accent)] leading-snug cursor-pointer"
                          >
                            {issue.title}
                          </button>
                        </div>

                        {/* Plain excerpt */}
                        {excerpt && (
                          <p className="text-[12.5px] text-[var(--ink-secondary)] leading-relaxed m-0 line-clamp-2">
                            {excerpt}
                          </p>
                        )}

                        {/* Why surfaced + labels + actions */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            {reasons.length > 0 && (
                              <span className="text-[var(--ink-secondary)]">
                                {reasons.join(' · ')}
                              </span>
                            )}
                            {issue.labels.slice(0, 3).map((lbl) => (
                              <span
                                key={lbl.name}
                                className="inline-flex items-center gap-1 font-mono-code text-[var(--muted)]"
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: `#${sanitizeHexColor(lbl.color)}` }}
                                  aria-hidden="true"
                                />
                                {lbl.name}
                              </span>
                            ))}
                          </div>

                          <div className="flex items-center gap-2 shrink-0 text-[11px]">
                            <button
                              type="button"
                              onClick={() => onToggleBookmark(issue)}
                              className={`inline-flex items-center gap-1 cursor-pointer ${
                                issue.bookmarked
                                  ? 'text-[var(--accent)] font-medium'
                                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
                              }`}
                            >
                              <Bookmark
                                className="w-3 h-3"
                                fill={issue.bookmarked ? 'currentColor' : 'none'}
                                aria-hidden="true"
                              />
                              <span>{issue.bookmarked ? 'Saved' : 'Save'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onHideIssue(issue)}
                              className="text-[var(--muted)] hover:text-[var(--gold)] cursor-pointer"
                            >
                              Hide
                            </button>
                            <a
                              href={safeGithubUrl(issue.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-[var(--muted)] hover:text-[var(--ink)]"
                            >
                              <span>GitHub</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 pl-2">
                        <ScoreBars
                          opportunityScore={issue.opportunityScore}
                          pulseScore={issue.pulseScore}
                          clarityScore={issue.clarityScore}
                          compact
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
