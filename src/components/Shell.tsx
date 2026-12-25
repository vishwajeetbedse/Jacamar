// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReactNode } from 'react';
import { Command, ExternalLink } from 'lucide-react';
import { safeGithubUrl } from '../lib/query.ts';
import type { StatusResponse } from '../lib/types.ts';

export type NavSection = 'issues' | 'repos' | 'saved' | 'settings';

interface ShellProps {
  activeSection: NavSection;
  bookmarkCount: number;
  repoCount: number;
  hiddenCount: number;
  status: StatusResponse | null;
  demoMode: boolean;
  onNavigate: (path: string) => void;
  onOpenPalette: () => void;
  onEnterDemo: () => void;
  onExitDemo: () => void;
  children: ReactNode;
}

export function Shell({
  activeSection,
  bookmarkCount,
  repoCount,
  hiddenCount,
  status,
  demoMode,
  onNavigate,
  onOpenPalette,
  onEnterDemo,
  onExitDemo,
  children,
}: ShellProps) {
  const navItems: Array<{ id: NavSection; label: string; path: string; count?: number }> = [
    { id: 'issues', label: 'Issues', path: '/' },
    { id: 'repos', label: 'Repositories', path: '/repos', count: repoCount > 0 ? repoCount : undefined },
    { id: 'saved', label: 'Saved', path: '/saved', count: bookmarkCount > 0 ? bookmarkCount : undefined },
    { id: 'settings', label: 'Settings', path: '/settings', count: hiddenCount > 0 ? hiddenCount : undefined },
  ];

  const sourceUrl = safeGithubUrl(status?.sourceUrl || 'https://github.com/jacamar-oss/jacamar');

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--ink)]">
      <header className="sticky top-0 z-30 h-[50px] bg-[var(--surface)] border-b border-[var(--line)]">
        <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-6 min-w-0 h-full">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="text-[14px] sm:text-[15px] font-semibold tracking-tight text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer hover:text-[var(--accent)] transition-colors"
            >
              Jacamar
            </button>

            <nav aria-label="Primary navigation" className="flex items-center gap-2.5 sm:gap-5 h-full">
              {navItems.map((item) => {
                const active = activeSection === item.id;
                const mobileShort = item.id === 'repos' ? 'Repos' : item.label;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.path)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative h-full inline-flex items-center gap-1 text-[12px] sm:text-[13px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'font-medium text-[var(--ink)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span className="sm:hidden">{mobileShort}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                    {typeof item.count === 'number' && (
                      <span className="hidden sm:inline font-mono-code text-[11px] text-[var(--muted)] tabular-nums">
                        {item.count}
                      </span>
                    )}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--ink)]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenPalette}
              aria-label="Open command palette"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs text-[var(--ink-secondary)] bg-[var(--surface)] border border-[var(--line-strong)] rounded-[4px] hover:border-[#B8B8C0] hover:text-[var(--ink)] cursor-pointer transition-colors whitespace-nowrap"
            >
              <Command className="w-3.5 h-3.5 text-[var(--muted)]" aria-hidden="true" />
              <span className="hidden sm:inline">Jump</span>
              <span className="font-mono-code text-[10px] text-[var(--muted)]">⌘K</span>
            </button>

            {demoMode ? (
              <button
                type="button"
                onClick={onExitDemo}
                className="px-2.5 py-1 text-xs font-medium text-[var(--amber)] bg-[var(--amber-tint)] border border-[#E5D2A4] rounded-[4px] hover:bg-[#F5EBD2] cursor-pointer whitespace-nowrap"
              >
                Exit demo
              </button>
            ) : status && !status.hasToken ? (
              <button
                type="button"
                onClick={onEnterDemo}
                className="px-2.5 py-1 text-xs font-medium text-[var(--accent)] bg-[var(--surface)] border border-[var(--accent)] rounded-[4px] hover:bg-[var(--accent-tint)] cursor-pointer whitespace-nowrap"
              >
                Load sample
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {status?.readOnly && (
        <div role="status" className="border-b border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-xs text-[var(--muted)]">
          Public mode is read-only. Bookmarks, presets, and hidden lists are disabled to protect shared data.
        </div>
      )}

      {demoMode && (
        <div
          role="status"
          className="bg-[var(--amber-tint)] border-b border-[#E5D2A4] text-[var(--amber)]"
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-1.5 flex items-center justify-between gap-3 text-xs">
            <span>
              <strong className="font-semibold">DEMO DATA</strong> — Offline sample issues.
            </span>
            <button
              type="button"
              onClick={onExitDemo}
              className="font-medium underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Exit demo
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[var(--line)] bg-[var(--bg)] mt-auto">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--muted)]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span className="font-semibold text-[var(--ink)] tracking-tight">Jacamar</span>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              Issues
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/repos')}
              className="hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              Repositories
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/saved')}
              className="hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              Saved
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/settings')}
              className="hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              Settings
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-code text-[11px]">
            <span>v{status?.version || '0.1.0'}</span>
            <span>AGPL-3.0</span>
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-sans text-xs text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors"
            >
              <span>Source</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
