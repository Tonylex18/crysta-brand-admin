import { Check, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { insightsAPI, type ActivityInsights } from '../../lib/api';
import ChartCard from './ChartCard';
import { RankedBars, Segmented, TooltipBox, type Ranked } from './ChartParts';
import { AXIS, GRID, SERIES, TICK, pillButton } from './chartTheme';
import { formatCount, formatDay } from './format';

type ApiError = { response?: { data?: { message?: string } } };
type Period = 7 | 30 | 90;
type Measure = 'views' | 'searches' | 'categories';

const PERIODS: Period[] = [7, 30, 90];
const MEASURES: Array<{ value: Measure; text: string; short: string; one: string; many: string }> = [
  { value: 'views', text: 'Product views', short: 'Views', one: 'product view', many: 'product views' },
  { value: 'searches', text: 'Searches', short: 'Searches', one: 'search', many: 'searches' },
  { value: 'categories', text: 'Category visits', short: 'Categories', one: 'category visit', many: 'category visits' },
];
const measure = (value: Measure) => MEASURES.find((item) => item.value === value)!;

type DayPoint = ActivityInsights['daily'][number];

function ActivityDayTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: DayPoint }> }) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  return (
    <TooltipBox
      title={formatDay(point.day)}
      rows={MEASURES.map((item) => ({ label: point[item.value] === 1 ? item.one : item.many, value: formatCount(point[item.value]) }))}
    />
  );
}

/**
 * Store-wide shopper activity: product views, searches and category visits. The server keeps
 * daily totals only (no shopper, account, device or IP), so nothing here leads back to a person.
 */
export default function ShopperActivity() {
  const [days, setDays] = useState<Period>(30);
  const [shown, setShown] = useState<Measure>('views');
  const [data, setData] = useState<ActivityInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async (period: Period) => {
    const request = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const result = await insightsAPI.getActivity(period);
      if (request === latest.current) setData(result);
    } catch (err) {
      if (request === latest.current) setError((err as ApiError)?.response?.data?.message || "We couldn't load shopper activity right now.");
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(days);
  }, [days, load]);

  const productRows: Ranked[] = (data?.topProducts ?? []).map((row) => ({ label: row.name ?? 'Deleted product', value: row.count, detail: row.count === 1 ? 'view' : 'views' }));
  const categoryRows: Ranked[] = (data?.topCategories ?? []).map((row) => ({ label: row.name ?? 'Deleted category', value: row.count, detail: row.count === 1 ? 'visit' : 'visits' }));
  const searchRows: Ranked[] = (data?.topSearches ?? []).map((row) => ({ label: row.term, value: row.count, detail: row.count === 1 ? 'search' : 'searches' }));
  const current = measure(shown);
  const quiet = !data || data.daily.every((day) => day[shown] === 0);

  return (
    <div className="space-y-6" aria-busy={loading || undefined}>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Activity period">
        {PERIODS.map((period) => (
          <button key={period} type="button" aria-pressed={days === period} onClick={() => setDays(period)} className={pillButton(days === period)}>
            {days === period && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
            Last {period} days
          </button>
        ))}
      </div>

      <p className="flex items-start gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />
        <span>
          Store-wide totals only. Each day keeps a count per product, category and search term, with no shopper, account or device attached, so nothing here can be traced to a
          person.
        </span>
      </p>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" onClick={() => void load(days)} className="font-semibold underline">
            Try again
          </button>
        </div>
      )}

      {!data && loading && <div className="h-72 animate-pulse rounded-lg bg-white shadow-sm" aria-hidden="true" />}

      {data && (
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <p className="text-sm text-gray-500">
            {formatDay(data.from)} - {formatDay(data.to)} (Lagos time), today included.
          </p>

          <section aria-label="Activity totals" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {MEASURES.map((item) => (
              <div key={item.value} className="rounded-lg bg-white p-5 shadow-sm">
                <h3 className="text-sm font-medium text-gray-500">{item.text}</h3>
                <p className="mt-2 text-3xl font-semibold text-gray-900">{formatCount(data.totals[item.value])}</p>
              </div>
            ))}
          </section>

          <ChartCard
            title={`${current.text} per day`}
            subtitle="Pages opened and searches made on the storefront"
            actions={<Segmented label="Show per day" value={shown} onChange={setShown} options={MEASURES.map((item) => ({ value: item.value, text: item.short }))} />}
            table={{
              columns: ['Day', ...MEASURES.map((item) => item.text)],
              rows: data.daily.map((day) => [formatDay(day.day), ...MEASURES.map((item) => formatCount(day[item.value]))]),
            }}
            empty={quiet ? `No ${current.many} in this period.` : null}
          >
            <div role="img" aria-label={`${current.text} per day. Use Show table for the values.`}>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={data.daily} margin={{ top: 8, right: 16, bottom: 0, left: 0 }} barCategoryGap={2}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="day" tickFormatter={(day: string) => formatDay(day, false)} stroke={AXIS} tick={TICK} tickLine={false} minTickGap={28} />
                  <YAxis axisLine={false} tickLine={false} tick={TICK} width={40} allowDecimals={false} />
                  <Tooltip content={<ActivityDayTooltip />} cursor={{ fill: 'rgba(11,11,11,0.04)' }} />
                  <Bar dataKey={shown} name={current.text} fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ChartCard
              title="Most viewed products"
              subtitle="Top 10 product pages opened"
              table={{ columns: ['Product', 'Views'], rows: productRows.map((row) => [row.label, formatCount(row.value)]) }}
              empty={productRows.length === 0 ? 'No product views in this period.' : null}
            >
              <RankedBars rows={productRows} format={formatCount} label="Most viewed products" />
            </ChartCard>

            <ChartCard
              title="Most visited categories"
              subtitle="Top 10 category pages opened"
              table={{ columns: ['Category', 'Visits'], rows: categoryRows.map((row) => [row.label, formatCount(row.value)]) }}
              empty={categoryRows.length === 0 ? 'No category visits in this period.' : null}
            >
              <RankedBars rows={categoryRows} format={formatCount} label="Most visited categories" />
            </ChartCard>
          </div>

          <ChartCard
            title="Top searches"
            subtitle={`Only terms used at least ${data.minSearchCount} times in the period are listed, so a rare term (a name, say) can't point to one shopper`}
            table={{ columns: ['Search term', 'Searches'], rows: searchRows.map((row) => [row.label, formatCount(row.value)]) }}
            empty={searchRows.length === 0 ? `No search term was used ${data.minSearchCount} or more times in this period.` : null}
          >
            <RankedBars rows={searchRows} format={formatCount} label="Top searches" />
          </ChartCard>
        </div>
      )}
    </div>
  );
}
