import { Download } from 'lucide-react';
import { useState } from 'react';
import { insightsAPI } from '../../lib/api';

type ApiError = { response?: { data?: { message?: string } } };
type Format = 'xlsx' | 'pdf';
type Period = { from: string; to: string };

const FORMATS: Array<{ format: Format; label: string }> = [
  { format: 'xlsx', label: 'Excel' },
  { format: 'pdf', label: 'PDF' },
];

/** enewa_collection-sales-2026-11-22-to-2026-12-21.xlsx, as the server names it. */
const fileName = ({ from, to }: Period, format: Format) => `enewa_collection-sales-${from === to ? from : `${from}-to-${to}`}.${format}`;

/**
 * Downloads the period on screen as Excel or PDF: the dashboard figures plus every order placed
 * in it, without customer details. The server asks for the password if it wasn't confirmed in
 * the last 5 minutes.
 */
export default function ExportButtons({ period, disabled }: { period: Period; disabled?: boolean }) {
  const [busy, setBusy] = useState<Format | null>(null);
  const [error, setError] = useState<string | null>(null);

  const download = async (format: Format) => {
    setBusy(format);
    setError(null);
    try {
      const file = await insightsAPI.exportOverview(period.from, period.to, format);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName(period, format);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError((err as ApiError)?.response?.data?.message || "We couldn't create the file right now.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Download this period">
        {FORMATS.map(({ format, label }) => (
          <button
            key={format}
            type="button"
            onClick={() => void download(format)}
            disabled={disabled || busy !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {busy === format ? 'Preparing…' : `Download ${label}`}
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-500">Figures and orders, without customer details.</p>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
