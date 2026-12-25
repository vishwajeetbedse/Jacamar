// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

import type { Issue } from './types.ts';

function csvCell(raw: string | number | boolean): string {
  const str = String(raw ?? '');
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function issuesToCsv(issues: Issue[]): string {
  const headers = [
    'id',
    'status',
    'opportunityScore',
    'pulseScore',
    'clarityScore',
    'repo',
    'number',
    'title',
    'language',
    'stars',
    'forks',
    'watchers',
    'license',
    'reactions',
    'comments',
    'externalMerged30d',
    'url',
    'createdAt',
    'notes',
  ];

  const rows = issues.map((i) =>
    [
      i.id,
      i.status,
      i.opportunityScore,
      i.pulseScore,
      i.clarityScore,
      i.repo.nameWithOwner,
      i.number,
      i.title,
      i.repo.language,
      i.repo.stars,
      i.repo.forks,
      i.repo.watchers,
      i.repo.license,
      i.reactionCount,
      i.commentCount,
      i.repo.externalMerged30d,
      i.url,
      i.createdAt,
      i.notes || '',
    ]
      .map(csvCell)
      .join(','),
  );

  return [headers.join(','), ...rows].join('\n');
}

export function issuesToJson(issues: Issue[]): string {
  return JSON.stringify(issues, null, 2);
}

export function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
