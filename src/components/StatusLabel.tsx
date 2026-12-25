// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import type { IssueStatus } from '../lib/types.ts';

export function statusMeta(status: IssueStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'untouched':
      return { label: 'untouched', colorClass: 'text-[var(--accent)]' };
    case 'forgotten_gold':
      return { label: 'open 30d+', colorClass: 'text-[var(--gold)]' };
    case 'claimed':
      return { label: 'claimed', colorClass: 'text-[var(--amber)]' };
    case 'pr_linked':
      return { label: 'pr linked', colorClass: 'text-[#6B46C1]' };
    case 'closed':
      return { label: 'closed', colorClass: 'text-[var(--muted)]' };
    case 'active':
    default:
      return { label: 'active', colorClass: 'text-[var(--ink-secondary)]' };
  }
}

export function StatusLabel({ status }: { status: IssueStatus }) {
  const meta = statusMeta(status);
  return (
    <span className={`font-mono-code text-[11px] font-medium whitespace-nowrap ${meta.colorClass}`}>
      {meta.label}
    </span>
  );
}
