import { AlertTriangle, PackageX } from 'lucide-react';
import type { JSX } from 'react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { insightsAPI, type DashboardOverview, type OverviewOrder } from '../lib/api';
import DateRangeBar from '../components/dashboard/DateRangeBar';
import { presetRange, type DateRange } from '../components/dashboard/range';
import KpiTile from '../components/dashboard/KpiTile';
import ExportButtons from '../components/dashboard/ExportButtons';
import { formatCount, formatDateTime, formatDay, formatNaira, formatNairaShort, orderNumber, paymentLabel, statusLabel } from '../components/dashboard/format';

// The charts library is loaded separately, so the figures and lists show without waiting for it.
const DashboardCharts = lazy(() => import('../components/dashboard/DashboardCharts'));
const ShopperActivity = lazy(() => import('../components/dashboard/ShopperActivity'));

type Tab = 'overview' | 'activity';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'activity', label: 'Shopper activity' },
];

type ApiError = { response?: { data?: { message?: string } } };

const card = 'rounded-lg bg-white p-5 shadow-sm';

/** "the previous 7 days (14 Dec - 20 Dec 2026)" */
const comparisonLabel = (overview: DashboardOverview) => {
  const { from, to, days } = overview.previousRange;
  const span = from === to ? formatDay(from) : `${formatDay(from, false)} - ${formatDay(to)}`;
  return `${days === 1 ? 'the day before' : `the previous ${days} days`} (${span})`;
};

const customer = (order: OverviewOrder) => order.customerName || order.customerEmail;

function Skeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-hidden="true">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-36 rounded-lg bg-white shadow-sm" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-64 rounded-lg bg-white shadow-sm" />
        <div className="h-64 rounded-lg bg-white shadow-sm" />
      </div>
      <div className="h-80 rounded-lg bg-white shadow-sm" />
    </div>
  );
}

function AttentionGroup({ title, hint, group, orderLink }: { title: string; hint: string; group: { count: number; orders: OverviewOrder[] }; orderLink: (id: string) => string }) {
  if (group.count === 0) return null;
  const shown = group.orders.slice(0, 5);
  return (
    <div className="border-t border-gray-100 pt-4 first:border-0 first:pt-0">
      <h4 className="flex items-center justify-between text-sm font-semibold text-gray-900">
        {title}
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">{formatCount(group.count)}</span>
      </h4>
      <p className="mt-0.5 text-xs text-gray-500">{hint}</p>
      <ul className="mt-2 divide-y divide-gray-100">
        {shown.map((order) => (
          <li key={order.id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <Link to={orderLink(order.id)} className="font-medium text-[#0b66c3] hover:underline">
              {orderNumber(order.id)}
            </Link>
            <span className="min-w-0 flex-1 truncate text-gray-600">{customer(order)}</span>
            <span className="whitespace-nowrap text-xs text-gray-500">{formatDateTime(order.createdAt)}</span>
          </li>
        ))}
      </ul>
      {group.count > shown.length && <p className="mt-1 text-xs text-gray-500">and {formatCount(group.count - shown.length)} more (oldest shown first)</p>}
    </div>
  );
}

/** Sales, orders, stock and the lists that need action, for a chosen range. */
function OverviewTab({ adminId }: { adminId: string }): JSX.Element {
  const [range, setRange] = useState<DateRange>(() => presetRange('30d'));
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async (next: DateRange) => {
    const request = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const data = await insightsAPI.getOverview(next.from, next.to);
      if (request === latest.current) setOverview(data);
    } catch (err) {
      if (request === latest.current) setError((err as ApiError)?.response?.data?.message || "We couldn't load the dashboard right now.");
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(range);
  }, [range, load]);

  const orderLink = (id: string) => `/admin/${adminId}/orders?order=${encodeURIComponent(id)}`;

  return (
    <>
      <DateRangeBar value={range} onChange={setRange} busy={loading} />

      {error && (
        <div role="alert" className="mb-6 flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" onClick={() => void load(range)} className="font-semibold underline">
            Try again
          </button>
        </div>
      )}

      {!overview && loading && <Skeleton />}

      {overview && (
        // On a new range the previous figures stay, faded, until the new ones arrive.
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading || undefined}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className="min-w-0 flex-1 basis-64 text-sm text-gray-500">
              {overview.range.from === overview.range.to ? formatDay(overview.range.from) : `${formatDay(overview.range.from)} - ${formatDay(overview.range.to)}`} (Lagos time). Sales are paid orders that weren't cancelled, net of refunds.
              {overview.includesTestPayments && (
                <span className="mt-1 block text-amber-800">This server uses a Paystack test key, so test payments are included.</span>
              )}
            </p>
            <ExportButtons period={overview.range} disabled={loading} />
          </div>

          <section aria-label="Key figures" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiTile label="Revenue" kpi={overview.kpis.revenueKobo} format={formatNairaShort} comparison={comparisonLabel(overview)} />
            <KpiTile label="Orders" kpi={overview.kpis.orders} format={formatCount} comparison={comparisonLabel(overview)} />
            <KpiTile label="Average order value" kpi={overview.kpis.averageOrderValueKobo} format={formatNairaShort} comparison={comparisonLabel(overview)} />
            <KpiTile label="New customers" kpi={overview.kpis.newCustomers} format={formatCount} comparison={comparisonLabel(overview)} />
          </section>

          <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-white shadow-sm" aria-hidden="true" />}>
            <DashboardCharts overview={overview} />
          </Suspense>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className={card} aria-labelledby="attention-title">
              <h3 id="attention-title" className="mb-4 flex items-center gap-2 text-lg font-semibold text-gray-900">
                <AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden="true" />
                Needs attention
              </h3>
              {Object.values(overview.needsAttention).every((group) => group.count === 0) ? (
                <p className="text-sm text-gray-500">Nothing needs attention right now.</p>
              ) : (
                <div className="space-y-4">
                  <AttentionGroup title="Paid, not started" hint="Paid orders still waiting to be processed." group={overview.needsAttention.toFulfil} orderLink={orderLink} />
                  <AttentionGroup title="Awaiting payment" hint="Open orders whose payment hasn't gone through." group={overview.needsAttention.awaitingPayment} orderLink={orderLink} />
                  <AttentionGroup title="Refund failed" hint="Refunds that need doing by hand." group={overview.needsAttention.refundProblems} orderLink={orderLink} />
                </div>
              )}
            </section>

            <section className={card} aria-labelledby="stock-title">
              <h3 id="stock-title" className="mb-1 flex items-center gap-2 text-lg font-semibold text-gray-900">
                <PackageX className="h-5 w-5 text-gray-500" aria-hidden="true" />
                Low stock
              </h3>
              <p className="mb-4 text-xs text-gray-500">Active products with {overview.lowStock.threshold} or fewer left, emptiest first.</p>
              {overview.lowStock.count === 0 ? (
                <p className="text-sm text-gray-500">Every active product has more than {overview.lowStock.threshold} in stock.</p>
              ) : (
                <>
                  <ul className="divide-y divide-gray-100">
                    {overview.lowStock.products.map((product) => (
                      <li key={product.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <Link to={`/admin/${adminId}/products/${product.id}/edit`} className="min-w-0 flex-1 truncate font-medium text-[#0b66c3] hover:underline">
                          {product.name}
                        </Link>
                        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${product.stock === 0 ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>
                          {product.stock === 0 ? 'Out of stock' : `${product.stock} left`}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {overview.lowStock.count > overview.lowStock.products.length && (
                    <p className="mt-2 text-xs text-gray-500">and {formatCount(overview.lowStock.count - overview.lowStock.products.length)} more</p>
                  )}
                </>
              )}
            </section>
          </div>

          <section className={`${card} overflow-hidden`} aria-labelledby="recent-title">
            <h3 id="recent-title" className="mb-4 text-lg font-semibold text-gray-900">
              Recent orders
            </h3>
            {overview.recentOrders.length === 0 ? (
              <p className="text-sm text-gray-500">No orders in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b text-left text-gray-500">
                    <tr>
                      <th className="py-3 pr-4 font-medium">Order</th>
                      <th className="py-3 pr-4 font-medium">Date</th>
                      <th className="py-3 pr-4 font-medium">Customer</th>
                      <th className="py-3 pr-4 font-medium">Items</th>
                      <th className="py-3 pr-4 font-medium">Payment</th>
                      <th className="py-3 pr-4 font-medium">Status</th>
                      <th className="py-3 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {overview.recentOrders.map((order) => (
                      <tr key={order.id} className="border-b last:border-0">
                        <td className="py-3 pr-4">
                          <Link to={orderLink(order.id)} className="font-medium text-[#0b66c3] hover:underline">
                            {orderNumber(order.id)}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-gray-700">{formatDateTime(order.createdAt)}</td>
                        <td className="max-w-[14rem] truncate py-3 pr-4 text-gray-700">{customer(order)}</td>
                        <td className="py-3 pr-4 text-gray-700">
                          {formatCount(order.itemCount)} {order.itemCount === 1 ? 'item' : 'items'}
                        </td>
                        <td className="py-3 pr-4">
                          <span className={`rounded px-2 py-1 text-xs font-medium ${order.paid ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-900'}`}>
                            {paymentLabel(order.paymentStatus)}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-gray-700">{statusLabel(order.status)}</td>
                        <td className="py-3 text-right text-gray-900">{formatNaira(order.totalKobo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

export function DashboardPage(): JSX.Element {
  const { adminId = 'me' } = useParams();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'activity' ? 'activity' : 'overview';
  // Shopper activity loads on its first visit, then stays, so switching back and forth is instant.
  const [activityOpened, setActivityOpened] = useState(tab === 'activity');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const select = (next: Tab) => {
    if (next === 'activity') setActivityOpened(true);
    setParams(next === 'overview' ? {} : { tab: next }, { replace: true });
  };

  // Left / right arrows move between tabs (the usual tab pattern), Home / End to the ends.
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = TABS.length - 1;
    const target = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    select(TABS[target].id);
    tabRefs.current[target]?.focus();
  };

  return (
    <div className="p-4 lg:p-8">
      <h1 className="mb-4 text-2xl font-bold text-gray-900">Dashboard</h1>
      <div role="tablist" aria-label="Dashboard views" className="mb-6 flex gap-6 border-b border-gray-200">
        {TABS.map((item, index) => (
          <button
            key={item.id}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`dashboard-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`dashboard-panel-${item.id}`}
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => select(item.id)}
            onKeyDown={(event) => onTabKey(event, index)}
            className={`-mb-px border-b-2 px-1 pb-3 text-sm font-semibold transition-colors ${
              tab === item.id ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="dashboard-panel-overview" aria-labelledby="dashboard-tab-overview" hidden={tab !== 'overview'}>
        <OverviewTab adminId={adminId} />
      </div>
      <div role="tabpanel" id="dashboard-panel-activity" aria-labelledby="dashboard-tab-activity" hidden={tab !== 'activity'}>
        {(activityOpened || tab === 'activity') && (
          <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-white shadow-sm" aria-hidden="true" />}>
            <ShopperActivity />
          </Suspense>
        )}
      </div>
    </div>
  );
}
