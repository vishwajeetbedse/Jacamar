// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, X } from 'lucide-react';
import { DEFAULT_SEARCH_PARAMS, LABEL_PRESETS } from '../lib/query.ts';
import type {
  IssueStateFilter,
  OpportunityMode,
  SavedPreset,
  SearchParams,
  SortOption,
} from '../lib/types.ts';

interface FilterRailProps {
  params: SearchParams;
  presets: SavedPreset[];
  onChange: (patch: Partial<SearchParams>) => void;
  onReset: () => void;
  onApplyPreset: (preset: SavedPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
}

export function FilterRail({
  params,
  presets,
  onChange,
  onReset,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
}: FilterRailProps) {
  const [customLabel, setCustomLabel] = useState('');
  const [customExclude, setCustomExclude] = useState('');
  const [presetName, setPresetName] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleLabel = (label: string) => {
    const exists = params.labels.some((l) => l.toLowerCase() === label.toLowerCase());
    if (exists) {
      onChange({ labels: params.labels.filter((l) => l.toLowerCase() !== label.toLowerCase()) });
    } else if (params.labels.length < 5) {
      onChange({ labels: [...params.labels, label] });
    }
  };

  const addCustomLabel = () => {
    const trimmed = customLabel.trim();
    if (!trimmed) return;
    if (
      !params.labels.some((l) => l.toLowerCase() === trimmed.toLowerCase()) &&
      params.labels.length < 5
    ) {
      onChange({ labels: [...params.labels, trimmed] });
    }
    setCustomLabel('');
  };

  const addCustomExclude = () => {
    const trimmed = customExclude.trim();
    if (!trimmed) return;
    if (
      !params.excludeLabels.some((l) => l.toLowerCase() === trimmed.toLowerCase()) &&
      params.excludeLabels.length < 4
    ) {
      onChange({ excludeLabels: [...params.excludeLabels, trimmed] });
    }
    setCustomExclude('');
  };

  const removeExclude = (label: string) => {
    onChange({ excludeLabels: params.excludeLabels.filter((l) => l !== label) });
  };

  const handleSavePreset = () => {
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setPresetName('');
    setSavingPreset(false);
  };

  const parseNum = (val: string): number | null => {
    if (!val.trim()) return null;
    const n = Number.parseInt(val, 10);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const isModified =
    params.mode !== DEFAULT_SEARCH_PARAMS.mode ||
    params.state !== DEFAULT_SEARCH_PARAMS.state ||
    params.sort !== DEFAULT_SEARCH_PARAMS.sort ||
    params.minStars !== null ||
    params.minForks !== null ||
    params.license !== '' ||
    params.pushedWithinDays !== null ||
    params.org !== '' ||
    params.repo !== '' ||
    params.hideClaimed;

  return (
    <aside
      aria-label="Issue filters"
      className="bg-[var(--surface)] border-b lg:border-b-0 lg:border-r border-[var(--line)] lg:sticky lg:top-[50px] lg:self-start"
    >
      {/* Header */}
      <div className="px-4 py-2.5 lg:py-3 flex items-center justify-between border-b border-[var(--line)] lg:border-b-0">
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)] tracking-tight cursor-pointer lg:cursor-default"
        >
          <span>Filters</span>
          <span className="lg:hidden text-[var(--muted)]">
            {mobileOpen ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </span>
        </button>
        <button
          type="button"
          onClick={onReset}
          className={`text-xs cursor-pointer transition-colors ${
            isModified
              ? 'text-[var(--gold)] font-medium hover:underline'
              : 'text-[var(--muted)] hover:text-[var(--ink)]'
          }`}
        >
          Reset
        </button>
      </div>

      <div className={`${mobileOpen ? 'block' : 'hidden'} lg:block divide-y divide-[var(--line)] lg:border-t lg:border-[var(--line)]`}>

      {/* Saved presets */}
      <div className="p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[var(--muted)]">Saved views</span>
          <button
            type="button"
            onClick={() => setSavingPreset((v) => !v)}
            className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
          >
            {savingPreset ? 'Cancel' : 'Save current'}
          </button>
        </div>

        {savingPreset && (
          <div className="flex gap-1">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSavePreset();
                }
              }}
              placeholder="View name..."
              aria-label="Saved view name"
              className="wb-input flex-1 min-w-0 px-2 py-1 text-xs"
            />
            <button
              type="button"
              onClick={handleSavePreset}
              className="px-2 py-1 text-xs font-medium rounded-[4px] bg-[var(--ink)] text-white hover:bg-[#27272A] cursor-pointer shrink-0"
            >
              Save
            </button>
          </div>
        )}

        {presets.length > 0 && (
          <div className="space-y-1">
            {presets.map((preset) => (
              <div key={preset.id} className="flex items-center justify-between gap-2 group">
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="text-left text-xs text-[var(--ink-secondary)] hover:text-[var(--accent)] truncate cursor-pointer flex-1"
                  title={`Apply ${preset.name}`}
                >
                  {preset.name}
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePreset(preset.id)}
                  aria-label={`Delete preset ${preset.name}`}
                  className="text-[var(--muted)] hover:text-[var(--gold)] opacity-60 group-hover:opacity-100 cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mode */}
      <div className="p-4 space-y-2.5">
        <span className="block text-[11px] font-medium text-[var(--muted)]">Status</span>
        <div role="group" aria-label="Opportunity mode" className="grid grid-cols-3 border border-[var(--line-strong)] rounded-[4px] overflow-hidden divide-x divide-[var(--line-strong)]">
          {(
            [
              { id: 'any', label: 'Any' },
              { id: 'fresh', label: 'Fresh' },
              { id: 'forgotten', label: '30d+' },
            ] as Array<{ id: OpportunityMode; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange({ mode: opt.id })}
              aria-pressed={params.mode === opt.id}
              className={`py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                params.mode === opt.id
                  ? 'bg-[var(--ink)] text-white'
                  : 'bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--muted)]">State</span>
            <select
              value={params.state}
              onChange={(e) => onChange({ state: e.target.value as IssueStateFilter })}
              className="wb-input w-full px-2 py-1.5 text-xs cursor-pointer"
            >
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="all">All</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--muted)]">Sort</span>
            <select
              value={params.sort}
              onChange={(e) => onChange({ sort: e.target.value as SortOption })}
              className="wb-input w-full px-2 py-1.5 text-xs cursor-pointer"
            >
              <option value="opportunity">Opportunity</option>
              <option value="stars">Stars</option>
              <option value="forks">Forks</option>
              <option value="reactions">Reactions</option>
              <option value="newest">Newest</option>
            </select>
          </label>
        </div>
      </div>

      {/* Labels */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[var(--muted)]">Labels</span>
          <div className="inline-flex border border-[var(--line-strong)] rounded-[3px] overflow-hidden divide-x divide-[var(--line-strong)]" role="group" aria-label="Label matching operator">
            {(['or', 'and'] as const).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => onChange({ labelOp: op })}
                aria-pressed={params.labelOp === op}
                className={`px-2 py-0.5 text-[10px] font-mono-code font-medium uppercase cursor-pointer ${
                  params.labelOp === op
                    ? 'bg-[var(--ink)] text-white'
                    : 'bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {op}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          {Array.from(new Set([...LABEL_PRESETS, ...params.labels])).map((lbl) => {
            const active = params.labels.some((x) => x.toLowerCase() === lbl.toLowerCase());
            return (
              <label
                key={lbl}
                className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer py-0.5 select-none"
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggleLabel(lbl)}
                  className="w-3.5 h-3.5 accent-[#0D6E5D] rounded-[2px] cursor-pointer"
                />
                <span className={active ? 'font-medium text-[var(--ink)]' : 'text-[var(--ink-secondary)]'}>
                  {lbl}
                </span>
              </label>
            );
          })}
        </div>

        <div className="flex gap-1 pt-1">
          <input
            type="text"
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustomLabel();
              }
            }}
            placeholder="Custom label..."
            aria-label="Add custom include label"
            className="wb-input flex-1 min-w-0 px-2 py-1 text-xs"
          />
          <button
            type="button"
            onClick={addCustomLabel}
            aria-label="Add include label"
            className="px-2 py-1 rounded-[4px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:bg-[var(--line)] cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Exclude labels */}
      <div className="p-4 space-y-2">
        <span className="block text-[11px] font-medium text-[var(--muted)]">Exclude</span>
        {params.excludeLabels.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {params.excludeLabels.map((lbl) => (
              <button
                key={lbl}
                type="button"
                onClick={() => removeExclude(lbl)}
                aria-label={`Remove excluded label ${lbl}`}
                className="inline-flex items-center gap-1 text-xs font-mono-code text-[var(--gold)] hover:underline cursor-pointer"
              >
                <span>−{lbl}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-1">
          <input
            type="text"
            value={customExclude}
            onChange={(e) => setCustomExclude(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustomExclude();
              }
            }}
            placeholder="Exclude label..."
            aria-label="Add custom exclude label"
            className="wb-input flex-1 min-w-0 px-2 py-1 text-xs"
          />
          <button
            type="button"
            onClick={addCustomExclude}
            aria-label="Add exclude label"
            className="px-2 py-1 rounded-[4px] border border-[var(--line-strong)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:bg-[var(--line)] cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Repo health */}
      <div className="p-4 space-y-2.5">
        <span className="block text-[11px] font-medium text-[var(--muted)]">Repository</span>
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--muted)]">Min stars</span>
            <input
              type="number"
              min={0}
              value={params.minStars ?? ''}
              onChange={(e) => onChange({ minStars: parseNum(e.target.value) })}
              placeholder="0"
              className="wb-input w-full px-2 py-1 text-xs font-mono-code"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--muted)]">Min forks</span>
            <input
              type="number"
              min={0}
              value={params.minForks ?? ''}
              onChange={(e) => onChange({ minForks: parseNum(e.target.value) })}
              placeholder="0"
              className="wb-input w-full px-2 py-1 text-xs font-mono-code"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--muted)]">License</span>
            <input
              type="text"
              value={params.license}
              onChange={(e) => onChange({ license: e.target.value })}
              placeholder="MIT"
              className="wb-input w-full px-2 py-1 text-xs"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--muted)]">Pushed</span>
            <select
              value={params.pushedWithinDays ?? ''}
              onChange={(e) =>
                onChange({ pushedWithinDays: e.target.value ? Number(e.target.value) : null })
              }
              className="wb-input w-full px-2 py-1 text-xs cursor-pointer"
            >
              <option value="">Any time</option>
              <option value="7">≤ 7d</option>
              <option value="30">≤ 30d</option>
              <option value="90">≤ 90d</option>
            </select>
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] text-[var(--muted)]">Org or owner/repo</span>
          <input
            type="text"
            value={params.repo || params.org}
            onChange={(e) => {
              const v = e.target.value.trim();
              if (v.includes('/')) onChange({ repo: v, org: '' });
              else onChange({ org: v, repo: '' });
            }}
            placeholder="golang or owner/repo"
            className="wb-input w-full px-2 py-1 text-xs font-mono-code"
          />
        </label>
      </div>

      {/* Filters */}
      <div className="p-4 space-y-1.5">
        <span className="block text-[11px] font-medium text-[var(--muted)] mb-1">Hide</span>
        {(
          [
            { key: 'hideBots', label: 'Bots' },
            { key: 'hideMeta', label: 'Tracking epics' },
            { key: 'hideClaimed', label: 'Claimed & PR-linked' },
            { key: 'hideForks', label: 'Forks' },
          ] as const
        ).map((guard) => (
          <label
            key={guard.key}
            className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer select-none py-0.5"
          >
            <input
              type="checkbox"
              checked={params[guard.key]}
              onChange={(e) => onChange({ [guard.key]: e.target.checked })}
              className="w-3.5 h-3.5 accent-[#0D6E5D] rounded-[2px] cursor-pointer"
            />
            <span>{guard.label}</span>
          </label>
        ))}
      </div>
      </div>
    </aside>
  );
}
