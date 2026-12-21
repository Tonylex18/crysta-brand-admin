// Formatting and date helpers for the dashboard. Amounts arrive in kobo; days are Lagos days.

const LAGOS_OFFSET_MS = 60 * 60 * 1000; // UTC+1 all year
const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's Lagos date, YYYY-MM-DD. */
export const lagosToday = (now = Date.now()) => new Date(now + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

const naira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const nairaCompact = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', notation: 'compact', maximumFractionDigits: 1 });
const count = new Intl.NumberFormat('en-NG');

/** ₦12,345.5 (kobo shown only when there are some). */
export const formatNaira = (kobo: number) => naira.format(kobo / 100);
/** ₦1.2M, for tiles and axes. Small amounts stay in full. */
export const formatNairaShort = (kobo: number) => (Math.abs(kobo) >= 10_000_000 ? nairaCompact.format(kobo / 100) : formatNaira(kobo));
export const formatCount = (value: number) => count.format(value);

/** "21 Dec 2026" for a Lagos day. */
export const formatDay = (day: string, withYear = true) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });

/** "21 Dec 2026, 14:05" in Lagos time. */
export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' });

/** The same order number the Orders page shows. */
export const orderNumber = (id: string) => `#${id.slice(-8).toUpperCase()}`;

const STATUS_LABELS: Record<string, string> = {
  PENDING_FULFILLMENT: 'Pending',
  PROCESSING: 'Processing',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};
export const statusLabel = (status: string) => STATUS_LABELS[status] ?? status.toLowerCase().replace(/_/g, ' ');

const PAYMENT_LABELS: Record<string, string> = {
  SUCCESS: 'Paid',
  PENDING: 'Awaiting payment',
  FAILED: 'Payment failed',
  ABANDONED: 'Payment abandoned',
  REFUND_PENDING: 'Refund pending',
  REFUNDED: 'Refunded',
  REFUND_FAILED: 'Refund failed',
};
export const paymentLabel = (status: string | null) => (status ? PAYMENT_LABELS[status] ?? status : 'No payment');
