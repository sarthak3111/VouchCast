import React from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { Verdict } from '@/types/vouchcast';

const VERDICT_STYLES: Record<
  Verdict,
  {
    label: string;
    container: string;
    bar: string;
    Icon: typeof CheckCircle2;
  }
> = {
  TRUE: {
    label: 'VERIFIED TRUE',
    container:
      'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 shadow-sm shadow-emerald-500/10',
    bar: 'bg-emerald-400',
    Icon: CheckCircle2,
  },
  MISLEADING: {
    label: 'MISLEADING',
    container:
      'border-amber-500/40 bg-amber-500/15 text-amber-300 shadow-sm shadow-amber-500/10',
    bar: 'bg-amber-400',
    Icon: AlertTriangle,
  },
  FALSE: {
    label: 'FALSE CLAIM',
    container:
      'border-rose-500/40 bg-rose-500/15 text-rose-300 shadow-sm shadow-rose-500/10',
    bar: 'bg-rose-500',
    Icon: XCircle,
  },
};

export function VerdictBadge({
  verdict,
  confidence,
}: {
  verdict: Verdict;
  confidence?: number;
}) {
  const style = VERDICT_STYLES[verdict] ?? VERDICT_STYLES.MISLEADING;
  const { Icon } = style;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-bold tracking-wider ${style.container}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{style.label}</span>
      {typeof confidence === 'number' && (
        <span className="ml-1 opacity-85">• {confidence}%</span>
      )}
    </span>
  );
}

export function getVerdictBarClass(verdict: Verdict): string {
  return VERDICT_STYLES[verdict]?.bar ?? 'bg-amber-400';
}
