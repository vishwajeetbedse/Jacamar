// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

interface ScoreBarsProps {
  opportunityScore: number;
  pulseScore: number;
  clarityScore: number;
  compact?: boolean;
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function barColor(value: number, accent?: 'opportunity' | 'pulse' | 'clarity'): string {
  if (accent === 'opportunity') {
    if (value >= 75) return '#0D6E5D';
    if (value >= 50) return '#3F3F46';
    return '#A1A1AA';
  }
  if (accent === 'pulse') {
    if (value >= 70) return '#0D6E5D';
    if (value >= 45) return '#855E12';
    return '#9A4D1F';
  }
  if (value >= 65) return '#111113';
  if (value >= 40) return '#52525B';
  return '#A1A1AA';
}

export function ScoreBars({
  opportunityScore,
  pulseScore,
  clarityScore,
  compact = false,
}: ScoreBarsProps) {
  const opp = clamp(opportunityScore);
  const pulse = clamp(pulseScore);
  const clarity = clamp(clarityScore);

  if (compact) {
    return (
      <div className="flex items-center gap-3" title={`Opportunity ${opp} · Pulse ${pulse} · Clarity ${clarity}`}>
        <div className="text-right min-w-[34px]">
          <div className="font-mono-code text-[15px] font-semibold leading-none text-[var(--ink)] tabular-nums">
            {opp}
          </div>
          <div className="text-[10px] text-[var(--muted)] mt-1">score</div>
        </div>
        <div className="hidden sm:flex flex-col gap-1 w-[58px]" aria-hidden="true">
          <div className="h-[3px] w-full bg-[var(--surface-subtle)] rounded-[1px] overflow-hidden">
            <div className="h-full" style={{ width: `${opp}%`, backgroundColor: barColor(opp, 'opportunity') }} />
          </div>
          <div className="h-[3px] w-full bg-[var(--surface-subtle)] rounded-[1px] overflow-hidden">
            <div className="h-full" style={{ width: `${pulse}%`, backgroundColor: barColor(pulse, 'pulse') }} />
          </div>
          <div className="h-[3px] w-full bg-[var(--surface-subtle)] rounded-[1px] overflow-hidden">
            <div className="h-full" style={{ width: `${clarity}%`, backgroundColor: barColor(clarity, 'clarity') }} />
          </div>
        </div>
      </div>
    );
  }

  const rows: Array<{
    key: 'opportunity' | 'pulse' | 'clarity';
    label: string;
    value: number;
  }> = [
    { key: 'opportunity', label: 'Opportunity', value: opp },
    { key: 'pulse', label: 'Pulse', value: pulse },
    { key: 'clarity', label: 'Clarity', value: clarity },
  ];

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.key} className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-[var(--ink-secondary)]">{row.label}</span>
            <span className="font-mono-code font-semibold text-[var(--ink)] tabular-nums">
              {row.value}
            </span>
          </div>
          <div
            className="h-[5px] w-full bg-[var(--surface-subtle)] rounded-[2px] overflow-hidden"
            role="progressbar"
            aria-label={row.label}
            aria-valuenow={row.value}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full transition-[width] duration-200"
              style={{ width: `${row.value}%`, backgroundColor: barColor(row.value, row.key) }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
