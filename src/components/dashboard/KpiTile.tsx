import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { Kpi } from '../../lib/api';

/**
 * A stat tile: label, value, and the change against the previous equal period. For every figure
 * on this dashboard up is good, so up reads green and down red; the arrow and the words carry it
 * too, never the colour alone.
 */
export default function KpiTile({ label, kpi, format, comparison }: { label: string; kpi: Kpi; format: (value: number) => string; comparison: string }) {
  const { changePct } = kpi;
  const direction = changePct === null || changePct === 0 ? 'flat' : changePct > 0 ? 'up' : 'down';
  const Icon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus;
  const tone = direction === 'up' ? 'text-[#006c10]' : direction === 'down' ? 'text-[#b42318]' : 'text-gray-500';
  const change =
    changePct === null
      ? kpi.previous === 0 && kpi.value === 0
        ? 'No change'
        : 'Nothing to compare with'
      : `${changePct > 0 ? '+' : ''}${changePct}%`;

  return (
    <div className="rounded-lg bg-white p-5 shadow-sm">
      <h3 className="text-sm font-medium text-gray-500">{label}</h3>
      <p className="mt-2 text-3xl font-semibold text-gray-900">{format(kpi.value)}</p>
      <p className={`mt-2 flex items-center gap-1 text-sm font-medium ${tone}`}>
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          {change}
          {direction !== 'flat' && <span className="sr-only">{direction === 'up' ? ' (up)' : ' (down)'}</span>}
        </span>
      </p>
      <p className="mt-1 text-xs text-gray-500">
        vs {comparison}: {format(kpi.previous)}
      </p>
    </div>
  );
}
