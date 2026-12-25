// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CommandPalette } from './components/CommandPalette.tsx';
import { Shell, type NavSection } from './components/Shell.tsx';
import { IssuesPage } from './pages/IssuesPage.tsx';
import { IssueDetailPage } from './pages/IssueDetailPage.tsx';
import { ReposPage } from './pages/ReposPage.tsx';
import { RepoDetailPage } from './pages/RepoDetailPage.tsx';
import { SavedPage } from './pages/SavedPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { issuesToCsv, issuesToJson, triggerDownload } from './lib/export.ts';
import { DEFAULT_SEARCH_PARAMS, buildLanguageQueries, filterAndSortIssues } from './lib/query.ts';
import { aggregateRepos } from './lib/repos.ts';
import { buildSampleIssues } from './lib/sampleData.ts';
import type {
  HiddenItem,
  HiddenKind,
  Issue,
  SavedPreset,
  SearchMeta,
  SearchParams,
  SearchResponse,
  StatusResponse,
  VerifyResponse,
  ViewMode,
} from './lib/types.ts';

type Route =
  | { page: 'issues' }
  | { page: 'issue_detail'; id: string }
  | { page: 'repos' }
  | { page: 'repo_detail'; owner: string; name: string }
  | { page: 'saved' }
  | { page: 'settings' };

interface ToastState {
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

const VIEW_MODE_KEY = 'jacamar_view_mode';

function parseRoute(pathname: string): Route {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { page: 'issues' };
  if (clean === '/repos') return { page: 'repos' };
  if (clean === '/saved') return { page: 'saved' };
  if (clean === '/settings') return { page: 'settings' };

  const issueMatch = /^\/issues\/(.+)$/.exec(clean);
  if (issueMatch) {
    try {
      return { page: 'issue_detail', id: decodeURIComponent(issueMatch[1]) };
    } catch {
      return { page: 'issues' };
    }
  }

  const repoMatch = /^\/repos\/([^/]+)\/([^/]+)$/.exec(clean);
  if (repoMatch) {
    try {
      return {
        page: 'repo_detail',
        owner: decodeURIComponent(repoMatch[1]),
        name: decodeURIComponent(repoMatch[2]),
      };
    } catch {
      return { page: 'repos' };
    }
  }

  return { page: 'issues' };
}

function parseParamsFromUrl(search: string): SearchParams {
  const sp = new URLSearchParams(search);
  const parseList = (key: string, fallback: string[]) => {
    if (!sp.has(key)) return fallback;
    const raw = sp.get(key) || '';
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  };
  const parseNum = (key: string) => {
    const raw = sp.get(key);
    if (!raw) return null;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const modeRaw = sp.get('mode');
  const sortRaw = sp.get('sort');
  const stateRaw = sp.get('state');
  return {
    ...DEFAULT_SEARCH_PARAMS,
    q: sp.get('q') || '',
    languages: parseList('languages', DEFAULT_SEARCH_PARAMS.languages),
    labels: parseList('labels', DEFAULT_SEARCH_PARAMS.labels),
    excludeLabels: parseList('excludeLabels', DEFAULT_SEARCH_PARAMS.excludeLabels),
    labelOp: sp.get('labelOp') === 'and' ? 'and' : 'or',
    state: stateRaw === 'closed' || stateRaw === 'all' ? stateRaw : 'open',
    mode: modeRaw === 'fresh' || modeRaw === 'forgotten' ? modeRaw : 'any',
    sort:
      sortRaw === 'stars' ||
      sortRaw === 'forks' ||
      sortRaw === 'reactions' ||
      sortRaw === 'newest'
        ? sortRaw
        : 'opportunity',
    minStars: parseNum('minStars'),
    minForks: parseNum('minForks'),
    license: sp.get('license') || '',
    pushedWithinDays: parseNum('pushedWithinDays'),
    org: sp.get('org') || '',
    repo: sp.get('repo') || '',
    hideBots: sp.get('hideBots') !== '0',
    hideMeta: sp.get('hideMeta') !== '0',
    hideClaimed: sp.get('hideClaimed') === '1',
    hideForks: sp.get('hideForks') !== '0',
  };
}

function serializeParams(params: SearchParams): string {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.languages.length > 0) sp.set('languages', params.languages.join(','));
  if (params.labels.length > 0) sp.set('labels', params.labels.join(','));
  if (params.excludeLabels.length > 0) sp.set('excludeLabels', params.excludeLabels.join(','));
  if (params.labelOp !== 'or') sp.set('labelOp', params.labelOp);
  if (params.state !== 'open') sp.set('state', params.state);
  if (params.mode !== 'any') sp.set('mode', params.mode);
  if (params.sort !== 'opportunity') sp.set('sort', params.sort);
  if (params.minStars !== null) sp.set('minStars', String(params.minStars));
  if (params.maxStars !== null) sp.set('maxStars', String(params.maxStars));
  if (params.minForks !== null) sp.set('minForks', String(params.minForks));
  if (params.maxForks !== null) sp.set('maxForks', String(params.maxForks));
  if (params.license) sp.set('license', params.license);
  if (params.pushedWithinDays !== null) sp.set('pushedWithinDays', String(params.pushedWithinDays));
  if (params.org) sp.set('org', params.org);
  if (params.repo) sp.set('repo', params.repo);
  if (!params.hideBots) sp.set('hideBots', '0');
  if (!params.hideMeta) sp.set('hideMeta', '0');
  if (params.hideClaimed) sp.set('hideClaimed', '1');
  if (!params.hideForks) sp.set('hideForks', '0');
  return sp.toString();
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [params, setParams] = useState<SearchParams>(() =>
    window.location.pathname === '/' && window.location.search
      ? parseParamsFromUrl(window.location.search)
      : DEFAULT_SEARCH_PARAMS,
  );
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [rawIssues, setRawIssues] = useState<Issue[]>([]);
  const [meta, setMeta] = useState<SearchMeta | null>(null);
  const [bookmarks, setBookmarks] = useState<Issue[]>([]);
  const [presets, setPresets] = useState<SavedPreset[]>([]);
  const [hidden, setHidden] = useState<HiddenItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);

  const [viewMode, setViewModeState] = useState<ViewMode>(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_MODE_KEY);
      if (saved === 'list' || saved === 'compact' || saved === 'by_repo') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'list';
  });

  const route = useMemo(() => parseRoute(pathname), [pathname]);

  const showToast = useCallback((next: ToastState) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast(next);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const setViewMode = useCallback((mode: ViewMode) => {
    setViewModeState(mode);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (nextPath === window.location.pathname + window.location.search) return;
    window.history.pushState({}, '', nextPath);
    setPathname(new URL(nextPath, window.location.origin).pathname);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Listen to browser back/forward
  useEffect(() => {
    const onPop = () => {
      setPathname(window.location.pathname);
      if (window.location.pathname === '/' && window.location.search) {
        setParams(parseParamsFromUrl(window.location.search));
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Sync filter params to URL when on `/`
  useEffect(() => {
    if (route.page !== 'issues') return;
    const qs = serializeParams(params);
    const target = qs ? `/?${qs}` : '/';
    if (window.location.pathname + window.location.search !== target) {
      window.history.replaceState({}, '', target);
    }
  }, [params, route.page]);

  // Global Cmd/Ctrl+K
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Load initial server status, bookmarks, presets, hidden
  const loadInitialMeta = useCallback(async () => {
    try {
      const [statusRes, bmRes, prRes, hidRes] = await Promise.all([
        fetch('/api/status'),
        fetch('/api/bookmarks'),
        fetch('/api/presets'),
        fetch('/api/hidden'),
      ]);
      if (statusRes.ok) setStatus((await statusRes.json()) as StatusResponse);
      if (bmRes.ok) {
        const data = (await bmRes.json()) as { issues: Issue[] };
        setBookmarks(data.issues || []);
      }
      if (prRes.ok) {
        const data = (await prRes.json()) as { presets: SavedPreset[] };
        setPresets(data.presets || []);
      }
      if (hidRes.ok) {
        const data = (await hidRes.json()) as { items: HiddenItem[] };
        setHidden(data.items || []);
      }
    } catch {
      // Keep UI usable even if status probe fails transiently
    }
  }, []);

  useEffect(() => {
    void loadInitialMeta();
  }, [loadInitialMeta]);

  const fetchSearch = useCallback(
    async (nextParams: SearchParams, isDemo: boolean) => {
      if (isDemo) {
        const bookmarkIds = new Set(bookmarks.map((b) => b.id));
        const sample = buildSampleIssues().map((i) => ({
          ...i,
          bookmarked: bookmarkIds.has(i.id),
        }));
        const filtered = filterAndSortIssues(sample, nextParams, hidden);
        setRawIssues(filtered);
        setMeta({
          query: buildLanguageQueries(nextParams)[0] || '',
          source: 'demo',
          fetchedCount: sample.length,
          totalEstimate: filtered.length,
          cached: false,
          rateRemaining: null,
          rateCost: null,
          rateResetAt: null,
          partialErrors: [],
          note: 'DEMO DATA mode active.',
        });
        setError(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const qs = serializeParams(nextParams);
        const res = await fetch(`/api/search${qs ? `?${qs}` : ''}`);
        const payload = (await res.json()) as SearchResponse & { error?: string };
        if (!res.ok) {
          setError(payload.error || 'Unable to load issues from GitHub.');
          setRawIssues([]);
          return;
        }
        setRawIssues(payload.issues || []);
        setMeta(payload.meta || null);
        if (payload.meta?.rateRemaining !== null && payload.meta?.rateRemaining !== undefined) {
          setStatus((prev) =>
            prev ? { ...prev, rateRemaining: payload.meta.rateRemaining } : prev,
          );
        }
      } catch {
        setError('Network error while searching issues.');
      } finally {
        setLoading(false);
      }
    },
    [bookmarks, hidden],
  );

  // Trigger search on param change with short debounce (only live when token present or demo)
  const searchKey = useMemo(() => serializeParams(params), [params]);
  useEffect(() => {
    if (!demoMode && status === null) return;
    if (!demoMode && !status?.hasToken) {
      setRawIssues([]);
      setMeta(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void fetchSearch(params, demoMode);
    }, 220);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchKey, demoMode, status?.hasToken]);

  // Keep bookmark & hidden state projected onto current issues without re-fetching
  const visibleIssues = useMemo(() => {
    const bmSet = new Set(bookmarks.map((b) => b.id));
    const projected = rawIssues.map((i) => ({ ...i, bookmarked: bmSet.has(i.id) }));
    const hiddenIssueIds = new Set(hidden.filter((h) => h.kind === 'issue').map((h) => h.target));
    const mutedRepos = new Set(
      hidden.filter((h) => h.kind === 'repo').map((h) => h.target.toLowerCase()),
    );
    return projected.filter(
      (i) =>
        !hiddenIssueIds.has(i.id) && !mutedRepos.has(i.repo.nameWithOwner.toLowerCase()),
    );
  }, [rawIssues, bookmarks, hidden]);

  const repos = useMemo(() => aggregateRepos(visibleIssues), [visibleIssues]);

  const handleToggleBookmark = useCallback(
    async (issue: Issue) => {
      if (status?.readOnly) {
        showToast({ message: 'Saved data is disabled in public mode.' });
        return;
      }
      const exists = bookmarks.some((b) => b.id === issue.id);
      if (exists) {
        const previous = bookmarks.find((b) => b.id === issue.id)!;
        setBookmarks((prev) => prev.filter((b) => b.id !== issue.id));
        await fetch(`/api/bookmarks?id=${encodeURIComponent(issue.id)}`, { method: 'DELETE' });
        showToast({
          message: `Removed ${issue.repo.nameWithOwner}#${issue.number} from saved.`,
          undoLabel: 'Undo',
          onUndo: async () => {
            setBookmarks((prev) => [previous, ...prev]);
            await fetch('/api/bookmarks', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(previous),
            });
          },
        });
      } else {
        const savedIssue = { ...issue, bookmarked: true };
        setBookmarks((prev) => [savedIssue, ...prev]);
        await fetch('/api/bookmarks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(savedIssue),
        });
        showToast({ message: `Saved ${issue.repo.nameWithOwner}#${issue.number}.` });
      }
    },
    [bookmarks, showToast, status?.readOnly],
  );

  const handleSaveNote = useCallback(
    async (issue: Issue, note: string) => {
      if (status?.readOnly) {
        showToast({ message: 'Saved data is disabled in public mode.' });
        return;
      }
      const exists = bookmarks.some((b) => b.id === issue.id);
      if (!exists) {
        const savedIssue = { ...issue, bookmarked: true, notes: note };
        setBookmarks((prev) => [savedIssue, ...prev]);
        await fetch('/api/bookmarks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(savedIssue),
        });
      } else {
        setBookmarks((prev) => prev.map((b) => (b.id === issue.id ? { ...b, notes: note } : b)));
        await fetch('/api/bookmarks', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: issue.id, notes: note }),
        });
      }
      showToast({ message: 'Note saved.' });
    },
    [bookmarks, showToast, status?.readOnly],
  );

  const handleHideIssue = useCallback(
    async (issue: Issue) => {
      if (status?.readOnly) {
        showToast({ message: 'Saved data is disabled in public mode.' });
        return;
      }
      const item: HiddenItem = {
        kind: 'issue',
        target: issue.id,
        createdAt: new Date().toISOString(),
      };
      setHidden((prev) => [item, ...prev.filter((h) => !(h.kind === 'issue' && h.target === issue.id))]);
      await fetch('/api/hidden', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'issue', target: issue.id }),
      });
      showToast({
        message: `Hidden ${issue.repo.nameWithOwner}#${issue.number}.`,
        undoLabel: 'Undo',
        onUndo: async () => {
          setHidden((prev) => prev.filter((h) => !(h.kind === 'issue' && h.target === issue.id)));
          await fetch(
            `/api/hidden?kind=issue&target=${encodeURIComponent(issue.id)}`,
            { method: 'DELETE' },
          );
        },
      });
    },
    [showToast, status?.readOnly],
  );

  const handleMuteRepo = useCallback(
    async (repoName: string) => {
      if (status?.readOnly) {
        showToast({ message: 'Saved data is disabled in public mode.' });
        return;
      }
      const item: HiddenItem = {
        kind: 'repo',
        target: repoName,
        createdAt: new Date().toISOString(),
      };
      setHidden((prev) => [item, ...prev.filter((h) => !(h.kind === 'repo' && h.target === repoName))]);
      await fetch('/api/hidden', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'repo', target: repoName }),
      });
      showToast({
        message: `Muted ${repoName}.`,
        undoLabel: 'Undo',
        onUndo: async () => {
          setHidden((prev) => prev.filter((h) => !(h.kind === 'repo' && h.target === repoName)));
          await fetch(
            `/api/hidden?kind=repo&target=${encodeURIComponent(repoName)}`,
            { method: 'DELETE' },
          );
        },
      });
    },
    [showToast, status?.readOnly],
  );

  const handleRestoreHidden = useCallback(async (kind: HiddenKind, target: string) => {
    if (status?.readOnly) {
      showToast({ message: 'Saved data is disabled in public mode.' });
      return;
    }
    setHidden((prev) => prev.filter((h) => !(h.kind === kind && h.target === target)));
    await fetch(
      `/api/hidden?kind=${encodeURIComponent(kind)}&target=${encodeURIComponent(target)}`,
      { method: 'DELETE' },
    );
  }, [showToast, status?.readOnly]);

  const handleClearHidden = useCallback(async (kind?: HiddenKind) => {
    if (status?.readOnly) {
      showToast({ message: 'Saved data is disabled in public mode.' });
      return;
    }
    setHidden((prev) => (kind ? prev.filter((h) => h.kind !== kind) : []));
    await fetch(`/api/hidden?all=1${kind ? `&kind=${kind}` : ''}`, { method: 'DELETE' });
  }, [showToast, status?.readOnly]);

  const handleBulkBookmark = useCallback(
    async (selected: Issue[]) => {
      if (status?.readOnly) {
        showToast({ message: 'Saved data is disabled in public mode.' });
        return;
      }
      const bmIds = new Set(bookmarks.map((b) => b.id));
      const toAdd = selected.filter((i) => !bmIds.has(i.id));
      if (toAdd.length === 0) return;
      setBookmarks((prev) => [...toAdd.map((i) => ({ ...i, bookmarked: true })), ...prev]);
      await Promise.all(
        toAdd.map((i) =>
          fetch('/api/bookmarks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...i, bookmarked: true }),
          }),
        ),
      );
      showToast({ message: `Saved ${toAdd.length} issues.` });
    },
    [bookmarks, showToast, status?.readOnly],
  );

  const handleBulkHide = useCallback(
    async (selected: Issue[]) => {
      if (status?.readOnly) {
        showToast({ message: 'Saved data is disabled in public mode.' });
        return;
      }
      const now = new Date().toISOString();
      const newItems = selected.map((i) => ({ kind: 'issue' as const, target: i.id, createdAt: now }));
      const ids = new Set(selected.map((i) => i.id));
      setHidden((prev) => [...newItems, ...prev.filter((h) => !(h.kind === 'issue' && ids.has(h.target)))]);
      await Promise.all(
        selected.map((i) =>
          fetch('/api/hidden', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ kind: 'issue', target: i.id }),
          }),
        ),
      );
      showToast({ message: `Hidden ${selected.length} issues.` });
    },
    [showToast, status?.readOnly],
  );

  const handleSavePreset = useCallback(
    async (name: string) => {
      if (status?.readOnly) {
        showToast({ message: 'Saved data is disabled in public mode.' });
        return;
      }
      const res = await fetch('/api/presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, params }),
      });
      if (res.ok) {
        const data = (await res.json()) as { preset: SavedPreset };
        setPresets((prev) => [data.preset, ...prev.filter((p) => p.id !== data.preset.id)]);
        showToast({ message: `Saved view "${name}".` });
      }
    },
    [params, showToast, status?.readOnly],
  );

  const handleDeletePreset = useCallback(async (id: string) => {
    if (status?.readOnly) {
      showToast({ message: 'Saved data is disabled in public mode.' });
      return;
    }
    setPresets((prev) => prev.filter((p) => p.id !== id));
    await fetch(`/api/presets?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
  }, [showToast, status?.readOnly]);

  const handleVerifyLive = useCallback(
    async (issueId: string): Promise<VerifyResponse | null> => {
      try {
        const res = await fetch(`/api/verify?id=${encodeURIComponent(issueId)}`);
        if (!res.ok) {
          showToast({ message: 'Live verification failed.' });
          return null;
        }
        return (await res.json()) as VerifyResponse;
      } catch {
        showToast({ message: 'Network error during verification.' });
        return null;
      }
    },
    [showToast],
  );

  const handleCopyShareUrl = useCallback(async () => {
    const qs = serializeParams(params);
    const url = `${window.location.origin}/${qs ? `?${qs}` : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast({ message: 'Shareable filter URL copied.' });
    } catch {
      showToast({ message: 'Could not copy URL to clipboard.' });
    }
  }, [params, showToast]);

  const activeSection: NavSection =
    route.page === 'repos' || route.page === 'repo_detail'
      ? 'repos'
      : route.page === 'saved'
        ? 'saved'
        : route.page === 'settings'
          ? 'settings'
          : 'issues';

  return (
    <Shell
      activeSection={activeSection}
      bookmarkCount={bookmarks.length}
      repoCount={repos.length}
      hiddenCount={hidden.length}
      status={status}
      demoMode={demoMode}
      onNavigate={navigate}
      onOpenPalette={() => setPaletteOpen(true)}
      onEnterDemo={() => {
        setDemoMode(true);
        void fetchSearch(params, true);
      }}
      onExitDemo={() => {
        setDemoMode(false);
        void fetchSearch(params, false);
      }}
    >
      {route.page === 'issues' && (
        <IssuesPage
          params={params}
          issues={visibleIssues}
          meta={meta}
          status={status}
          presets={presets}
          loading={loading}
          error={error}
          demoMode={demoMode}
          viewMode={viewMode}
          onParamsChange={(patch) => setParams((prev) => ({ ...prev, ...patch }))}
          onResetParams={() => setParams(DEFAULT_SEARCH_PARAMS)}
          onRefresh={() => void fetchSearch(params, demoMode)}
          onEnterDemo={() => {
            setDemoMode(true);
            void fetchSearch(params, true);
          }}
          onSetViewMode={setViewMode}
          onNavigate={navigate}
          onToggleBookmark={(i) => void handleToggleBookmark(i)}
          onHideIssue={(i) => void handleHideIssue(i)}
          onMuteRepo={(r) => void handleMuteRepo(r)}
          onBulkBookmark={(list) => void handleBulkBookmark(list)}
          onBulkHide={(list) => void handleBulkHide(list)}
          onApplyPreset={(preset) => setParams({ ...DEFAULT_SEARCH_PARAMS, ...preset.params })}
          onSavePreset={(name) => void handleSavePreset(name)}
          onDeletePreset={(id) => void handleDeletePreset(id)}
          onExportCsv={() => triggerDownload(issuesToCsv(visibleIssues), 'jacamar-issues.csv', 'text/csv;charset=utf-8')}
          onExportJson={() => triggerDownload(issuesToJson(visibleIssues), 'jacamar-issues.json', 'application/json')}
          onCopyShareUrl={() => void handleCopyShareUrl()}
        />
      )}

      {route.page === 'issue_detail' && (
        <IssueDetailPage
          issueId={route.id}
          issues={visibleIssues}
          bookmarks={bookmarks}
          demoMode={demoMode}
          onNavigate={navigate}
          onToggleBookmark={(i) => void handleToggleBookmark(i)}
          onSaveNote={handleSaveNote}
          onHideIssue={(i) => void handleHideIssue(i)}
          onMuteRepo={(r) => void handleMuteRepo(r)}
          onVerifyLive={handleVerifyLive}
        />
      )}

      {route.page === 'repos' && <ReposPage repos={repos} onNavigate={navigate} />}

      {route.page === 'repo_detail' && (
        <RepoDetailPage
          owner={route.owner}
          name={route.name}
          repos={repos}
          hidden={hidden}
          onNavigate={navigate}
          onToggleBookmark={(i) => void handleToggleBookmark(i)}
          onMuteRepo={(r) => void handleMuteRepo(r)}
          onRestoreRepo={(r) => void handleRestoreHidden('repo', r)}
          onFilterByRepo={(r) => {
            setParams({ ...DEFAULT_SEARCH_PARAMS, repo: r, org: '' });
            navigate('/');
          }}
        />
      )}

      {route.page === 'saved' && (
        <SavedPage
          bookmarks={bookmarks}
          presets={presets}
          onNavigate={navigate}
          onRemoveBookmark={(i) => void handleToggleBookmark(i)}
          onSaveNote={handleSaveNote}
          onApplyPreset={(preset) => setParams({ ...DEFAULT_SEARCH_PARAMS, ...preset.params })}
          onDeletePreset={(id) => void handleDeletePreset(id)}
          onExportBookmarksCsv={() =>
            triggerDownload(issuesToCsv(bookmarks), 'jacamar-saved.csv', 'text/csv;charset=utf-8')
          }
          onExportBookmarksJson={() =>
            triggerDownload(issuesToJson(bookmarks), 'jacamar-saved.json', 'application/json')
          }
        />
      )}

      {route.page === 'settings' && (
        <SettingsPage
          hidden={hidden}
          status={status}
          defaultViewMode={viewMode}
          onSetDefaultViewMode={setViewMode}
          onRestoreHidden={(kind, target) => void handleRestoreHidden(kind, target)}
          onClearHidden={(kind) => void handleClearHidden(kind)}
        />
      )}

      <CommandPalette
        open={paletteOpen}
        issues={visibleIssues}
        repos={repos}
        presets={presets}
        onClose={() => setPaletteOpen(false)}
        onNavigate={navigate}
        onApplyPreset={(preset) => setParams({ ...DEFAULT_SEARCH_PARAMS, ...preset.params })}
        onSetViewMode={setViewMode}
        onExportCsv={() => triggerDownload(issuesToCsv(visibleIssues), 'jacamar-issues.csv', 'text/csv;charset=utf-8')}
        onExportJson={() => triggerDownload(issuesToJson(visibleIssues), 'jacamar-issues.json', 'application/json')}
        onCopyShareUrl={() => void handleCopyShareUrl()}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 px-3.5 py-2.5 bg-[var(--ink)] text-white text-xs rounded-[4px] border border-[#27272A] flex items-center gap-3 shadow-md"
        >
          <span>{toast.message}</span>
          {toast.undoLabel && toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                setToast(null);
              }}
              className="font-semibold text-[#6EE7D4] hover:underline cursor-pointer"
            >
              {toast.undoLabel}
            </button>
          )}
        </div>
      )}
    </Shell>
  );
}
