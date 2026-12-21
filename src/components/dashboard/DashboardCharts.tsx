import { useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardOverview } from '../../lib/api';
import ChartCard from './ChartCard';
import { formatCount, formatDay, formatNaira, statusLabel } from './format';

// Chart styling: one series hue (validated against the white card), hairline grid, recessive
// axes, secondary ink for all text. Every chart has a table view in its card.
const SERIES = '#257de0';
const GRID = '#e7e7e7';
const AXIS = '#c2c2c2';
const INK = '#191919';
const INK_2 = '#666666';
const TICK = { fill: INK_2, fontSize: 12 };

const nairaAxis = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', notation: 'compact', maximumFractionDigits: 1 });
const axisNaira = (kobo: number) => nairaAxis.format(kobo / 100);
const truncate = (text: string, max = 22) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

type DayPoint = DashboardOverview['daily'][number];

function TooltipBox({ title, rows }: { title: string; rows: Array<{ label: string; value: string }> }) {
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

// Both daily charts show the whole day in the tooltip: revenue and orders.
function DayTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: DayPoint }> }) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  return (
    <TooltipBox
      title={formatDay(point.day)}
      rows={[
        { label: 'revenue', value: formatNaira(point.revenueKobo) },
        { label: point.orders === 1 ? 'order' : 'orders', value: formatCount(point.orders) },
      ]}
    />
  );
}

type Ranked = { label: string; value: number; detail?: string };

/** ₦180,000: one style for every bar end (tooltips and tables keep the kobo). */
const formatNairaWhole = (kobo: number) => formatNaira(Math.round(kobo / 100) * 100);

function RankedTooltip({ active, payload, format }: { active?: boolean; payload?: Array<{ payload: Ranked }>; format: (value: number) => string }) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  return <TooltipBox title={row.label} rows={[{ label: row.detail ?? '', value: format(row.value) }]} />;
}

/** Horizontal bars on one baseline, one hue, the value at each bar's end. */
function RankedBars({ rows, format, label }: { rows: Ranked[]; format: (value: number) => string; label: string }) {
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

export default function DashboardCharts({ overview }: { overview: DashboardOverview }) {
  const [productMetric, setProductMetric] = useState<'units' | 'revenue'>('units');
  const { daily } = overview;
  const noSales = daily.every((day) => day.orders === 0);
  const showDots = daily.length <= 2; // a single day has no line to draw
  const dayTable = {
    columns: ['Day', 'Revenue', 'Orders'],
    rows: daily.map((day) => [formatDay(day.day), formatNaira(day.revenueKobo), formatCount(day.orders)]),
  };

  const statusRows: Ranked[] = overview.ordersByStatus.map((row) => ({ label: statusLabel(row.status), value: row.count, detail: row.count === 1 ? 'order' : 'orders' }));
  const categoryRows: Ranked[] = overview.revenueByCategory.map((row) => ({ label: row.name, value: row.revenueKobo, detail: `item sales, ${formatCount(row.units)} sold` }));
  const products = productMetric === 'units' ? overview.topProducts.byUnits : overview.topProducts.byRevenue;
  const productRows: Ranked[] = products.map((row) =>
    productMetric === 'units'
      ? { label: row.name, value: row.units, detail: `sold, ${formatNaira(row.revenueKobo)}` }
      : { label: row.name, value: row.revenueKobo, detail: `item sales, ${formatCount(row.units)} sold` },
  );
  const productFormat = productMetric === 'units' ? formatCount : formatNairaWhole;

  const switchButton = (metric: 'units' | 'revenue', text: string) => (
    <button
      type="button"
      aria-pressed={productMetric === metric}
      onClick={() => setProductMetric(metric)}
      className={`px-3 py-1.5 text-xs font-medium ${productMetric === metric ? 'bg-gray-900 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
    >
      {text}
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard title="Revenue per day" subtitle="Sales net of refunds" table={dayTable} empty={noSales ? 'No sales in this period.' : null}>
          <div role="img" aria-label="Revenue per day. Use Show table for the values.">
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={daily} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="day" tickFormatter={(day: string) => formatDay(day, false)} stroke={AXIS} tick={TICK} tickLine={false} minTickGap={28} />
                <YAxis tickFormatter={axisNaira} axisLine={false} tickLine={false} tick={TICK} width={64} allowDecimals={false} />
                <Tooltip content={<DayTooltip />} cursor={{ stroke: AXIS, strokeWidth: 1 }} />
                <Area
                  type="linear"
                  dataKey="revenueKobo"
                  stroke={SERIES}
                  strokeWidth={2}
                  fill={SERIES}
                  fillOpacity={0.1}
                  dot={showDots ? { r: 4, fill: SERIES, stroke: '#fff', strokeWidth: 2 } : false}
                  activeDot={{ r: 4, fill: SERIES, stroke: '#fff', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Orders per day" subtitle="Paid orders that weren't cancelled" table={dayTable} empty={noSales ? 'No orders in this period.' : null}>
          <div role="img" aria-label="Orders per day. Use Show table for the values.">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={daily} margin={{ top: 8, right: 16, bottom: 0, left: 0 }} barCategoryGap={2}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="day" tickFormatter={(day: string) => formatDay(day, false)} stroke={AXIS} tick={TICK} tickLine={false} minTickGap={28} />
                <YAxis axisLine={false} tickLine={false} tick={TICK} width={40} allowDecimals={false} />
                <Tooltip content={<DayTooltip />} cursor={{ fill: 'rgba(11,11,11,0.04)' }} />
                <Bar dataKey="orders" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title="Orders by status"
          subtitle="Every order placed in the period, paid or not, in the order they move through"
          table={{ columns: ['Status', 'Orders'], rows: statusRows.map((row) => [row.label, formatCount(row.value)]) }}
          empty={statusRows.every((row) => row.value === 0) ? 'No orders placed in this period.' : null}
        >
          <RankedBars rows={statusRows} format={formatCount} label="Orders by status" />
        </ChartCard>

        <ChartCard
          title="Item sales by category"
          subtitle="Price x quantity, before discounts and delivery"
          table={{ columns: ['Category', 'Item sales', 'Sold'], rows: overview.revenueByCategory.map((row) => [row.name, formatNaira(row.revenueKobo), formatCount(row.units)]) }}
          empty={categoryRows.length === 0 ? 'No sales in this period.' : null}
        >
          <RankedBars rows={categoryRows} format={formatNairaWhole} label="Item sales by category" />
        </ChartCard>
      </div>

      <ChartCard
        title="Top products"
        subtitle={productMetric === 'units' ? 'Top 10 by units sold' : 'Top 10 by item sales'}
        actions={
          <div className="inline-flex overflow-hidden rounded-lg border border-gray-200" role="group" aria-label="Rank products by">
            {switchButton('units', 'Units')}
            {switchButton('revenue', 'Item sales')}
          </div>
        }
        table={{ columns: ['Product', 'Sold', 'Item sales'], rows: products.map((row) => [row.name, formatCount(row.units), formatNaira(row.revenueKobo)]) }}
        empty={productRows.length === 0 ? 'No sales in this period.' : null}
      >
        <RankedBars rows={productRows} format={productFormat} label={productMetric === 'units' ? 'Top products by units sold' : 'Top products by item sales'} />
      </ChartCard>
    </div>
  );
}
