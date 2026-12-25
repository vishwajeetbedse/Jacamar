// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Download,
  FolderGit2,
  Link2,
  ListFilter,
  Search,
  Settings,
  Table2,
} from 'lucide-react';
import type { Issue, RepoSummary, SavedPreset, ViewMode } from '../lib/types.ts';

interface PaletteAction {
  id: string;
  group: 'Pages' | 'Actions' | 'Saved Presets' | 'Repositories' | 'Issues';
  title: string;
  subtitle?: string;
  onSelect: () => void;
  icon: 'page' | 'repo' | 'issue' | 'preset' | 'export' | 'link' | 'view';
}

interface CommandPaletteProps {
  open: boolean;
  issues: Issue[];
  repos: RepoSummary[];
  presets: SavedPreset[];
  onClose: () => void;
  onNavigate: (path: string) => void;
  onApplyPreset: (preset: SavedPreset) => void;
  onSetViewMode: (mode: ViewMode) => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onCopyShareUrl: () => void;
}

export function CommandPalette({
  open,
  issues,
  repos,
  presets,
  onClose,
  onNavigate,
  onApplyPreset,
  onSetViewMode,
  onExportCsv,
  onExportJson,
  onCopyShareUrl,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const list: PaletteAction[] = [
      {
        id: 'nav-issues',
        group: 'Pages',
        title: 'Issues',
        subtitle: '/',
        icon: 'page',
        onSelect: () => onNavigate('/'),
      },
      {
        id: 'nav-repos',
        group: 'Pages',
        title: 'Repositories',
        subtitle: '/repos',
        icon: 'repo',
        onSelect: () => onNavigate('/repos'),
      },
      {
        id: 'nav-saved',
        group: 'Pages',
        title: 'Saved',
        subtitle: '/saved',
        icon: 'preset',
        onSelect: () => onNavigate('/saved'),
      },
      {
        id: 'nav-settings',
        group: 'Pages',
        title: 'Settings',
        subtitle: '/settings',
        icon: 'page',
        onSelect: () => onNavigate('/settings'),
      },
      {
        id: 'act-view-list',
        group: 'Actions',
        title: 'Switch view: List',
        icon: 'view',
        onSelect: () => {
          onSetViewMode('list');
          onNavigate('/');
        },
      },
      {
        id: 'act-view-compact',
        group: 'Actions',
        title: 'Switch view: Compact table',
        icon: 'view',
        onSelect: () => {
          onSetViewMode('compact');
          onNavigate('/');
        },
      },
      {
        id: 'act-view-repo',
        group: 'Actions',
        title: 'Switch view: Grouped by repository',
        icon: 'view',
        onSelect: () => {
          onSetViewMode('by_repo');
          onNavigate('/');
        },
      },
      {
        id: 'act-share',
        group: 'Actions',
        title: 'Copy shareable filter URL',
        icon: 'link',
        onSelect: onCopyShareUrl,
      },
      {
        id: 'act-csv',
        group: 'Actions',
        title: 'Export visible issues as CSV',
        icon: 'export',
        onSelect: onExportCsv,
      },
      {
        id: 'act-json',
        group: 'Actions',
        title: 'Export visible issues as JSON',
        icon: 'export',
        onSelect: onExportJson,
      },
    ];

    for (const preset of presets) {
      list.push({
        id: `preset-${preset.id}`,
        group: 'Saved Presets',
        title: preset.name,
        subtitle: preset.params.languages.join(', ') || 'All languages',
        icon: 'preset',
        onSelect: () => {
          onApplyPreset(preset);
          onNavigate('/');
        },
      });
    }

    for (const repo of repos.slice(0, 12)) {
      const [owner, name] = repo.nameWithOwner.split('/');
      list.push({
        id: `repo-${repo.nameWithOwner}`,
        group: 'Repositories',
        title: repo.nameWithOwner,
        subtitle: `${repo.untouchedCount} untouched · pulse ${repo.pulseScore}`,
        icon: 'repo',
        onSelect: () => onNavigate(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`),
      });
    }

    for (const issue of issues.slice(0, 20)) {
      list.push({
        id: `issue-${issue.id}`,
        group: 'Issues',
        title: `${issue.repo.nameWithOwner}#${issue.number} — ${issue.title}`,
        subtitle: `score ${issue.opportunityScore}`,
        icon: 'issue',
        onSelect: () => onNavigate(`/issues/${encodeURIComponent(issue.id)}`),
      });
    }

    return list;
  }, [issues, repos, presets, onNavigate, onApplyPreset, onSetViewMode, onExportCsv, onExportJson, onCopyShareUrl]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 18);
    return actions
      .filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          (a.subtitle || '').toLowerCase().includes(q) ||
          a.group.toLowerCase().includes(q),
      )
      .slice(0, 20);
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const renderIcon = (kind: PaletteAction['icon']) => {
    switch (kind) {
      case 'repo':
        return <FolderGit2 className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" aria-hidden="true" />;
      case 'preset':
        return <Bookmark className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" aria-hidden="true" />;
      case 'export':
        return <Download className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" aria-hidden="true" />;
      case 'link':
        return <Link2 className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" aria-hidden="true" />;
      case 'view':
        return <Table2 className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" aria-hidden="true" />;
      case 'page':
        return <Settings className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" aria-hidden="true" />;
      default:
        return <ListFilter className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" aria-hidden="true" />;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-[#111113]/35"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[580px] bg-[var(--surface)] border border-[var(--line-strong)] rounded-[4px] overflow-hidden shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-[var(--line)]">
          <Search className="w-4 h-4 text-[var(--muted)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[activeIndex]) {
                e.preventDefault();
                filtered[activeIndex].onSelect();
                onClose();
              }
            }}
            placeholder="Search pages, repos, issues..."
            aria-label="Search commands"
            className="w-full bg-transparent text-[13px] text-[var(--ink)] placeholder:text-[#8A8A93] focus:outline-none"
          />
          <span className="font-mono-code text-[10px] text-[var(--muted)] border border-[var(--line)] rounded-[2px] px-1.5 py-0.5 shrink-0">
            ESC
          </span>
        </div>

        <div className="max-h-[360px] overflow-y-auto divide-y divide-[var(--line)]">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--muted)]">
              No results.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.onSelect();
                    onClose();
                  }}
                  className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                    selected ? 'bg-[var(--surface-subtle)]' : 'bg-[var(--surface)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderIcon(item.icon)}
                    <div className="min-w-0">
                      <div className="text-[13px] text-[var(--ink)] truncate">{item.title}</div>
                      {item.subtitle && (
                        <div className="text-[11px] text-[var(--muted)] font-mono-code truncate">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-[var(--muted)]">{item.group}</span>
                    {selected && <ArrowRight className="w-3 h-3 text-[var(--ink)]" aria-hidden="true" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
