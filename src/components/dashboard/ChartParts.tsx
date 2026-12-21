import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS, INK, INK_2, SERIES, truncate } from './chartTheme';

export function TooltipBox({ title, rows }: { title: string; rows: Array<{ label: string; value: string }> }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm shadow-md">
      <p className="mb-1 text-xs text-gray-500">{title}</p>
      {rows.map((row) => (
        <p key={row.label} className="flex items-center gap-2">
          <span className="inline-block h-0.5 w-3 rounded" style={{ background: SERIES }} aria-hidden="true" />
          <span className="font-semibold text-gray-900">{row.value}</span>
          <span className="text-gray-500">{row.label}</span>
        </p>
      ))}
    </div>
  );
}

export type Ranked = { label: string; value: number; detail?: string };

function RankedTooltip({ active, payload, format }: { active?: boolean; payload?: Array<{ payload: Ranked }>; format: (value: number) => string }) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  return <TooltipBox title={row.label} rows={[{ label: row.detail ?? '', value: format(row.value) }]} />;
}

/** Horizontal bars on one baseline, one hue, the value at each bar's end. */
export function RankedBars({ rows, format, label }: { rows: Ranked[]; format: (value: number) => string; label: string }) {
  return (
    <div role="img" aria-label={`${label}: ${rows.map((row) => `${row.label} ${format(row.value)}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height={rows.length * 36 + 8}>
        <BarChart layout="vertical" data={rows} margin={{ top: 0, right: 96, bottom: 0, left: 0 }} barCategoryGap={8}>
          <XAxis type="number" hide domain={[0, 'dataMax']} />
          <YAxis type="category" dataKey="label" width={140} tickLine={false} axisLine={{ stroke: AXIS }} tick={{ fill: INK, fontSize: 12 }} tickFormatter={(value: string) => truncate(value)} />
          <Tooltip cursor={{ fill: 'rgba(11,11,11,0.04)' }} content={<RankedTooltip format={format} />} />
          <Bar dataKey="value" fill={SERIES} radius={[0, 4, 4, 0]} barSize={20} isAnimationActive={false}>
            <LabelList dataKey="value" position="right" fill={INK_2} fontSize={12} formatter={(value) => format(Number(value))} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Two or three joined buttons choosing what a chart shows, e.g. Units / Item sales. */
export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: Array<{ value: T; text: string }>; value: T; onChange: (value: T) => void }) {
  return (
    <div className="inline-flex overflow-hidden rounded-lg border border-gray-200" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`whitespace-nowrap px-3 py-1.5 text-xs font-medium ${value === option.value ? 'bg-gray-900 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
        >
          {option.text}
        </button>
      ))}
    </div>
  );
}
