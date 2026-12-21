import { Check } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { lagosToday } from './format';
import { MAX_RANGE_DAYS, PRESETS, presetRange, type DateRange } from './range';

/**
 * The dashboard's one filter row: preset ranges, then a custom range. Everything below it uses
 * the same range.
 */
export default function DateRangeBar({ value, onChange, busy }: { value: DateRange; onChange: (range: DateRange) => void; busy?: boolean }) {
  const [customOpen, setCustomOpen] = useState(value.preset === 'custom');
  const [from, setFrom] = useState(value.from);
  const [to, setTo] = useState(value.to);
  const [error, setError] = useState<string | null>(null);
  const today = lagosToday();

  const applyCustom = (event: FormEvent) => {
    event.preventDefault();
    if (!from || !to) return setError('Choose both dates.');
    if (from > to) return setError('The start date must be on or before the end date.');
    const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
    if (days > MAX_RANGE_DAYS) return setError(`Choose at most ${MAX_RANGE_DAYS} days.`);
    setError(null);
    onChange({ preset: 'custom', from, to });
  };

  const presetButton = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      active ? 'bg-gray-900 text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
    }`;

  return (
    <div className="mb-6 space-y-3" aria-busy={busy || undefined}>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Date range">
        {PRESETS.map((preset) => {
          const active = value.preset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setCustomOpen(false);
                onChange(presetRange(preset.id));
              }}
              className={presetButton(active)}
            >
              {active && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
              {preset.label}
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={value.preset === 'custom'}
          aria-expanded={customOpen}
          onClick={() => setCustomOpen((open) => !open)}
          className={presetButton(value.preset === 'custom')}
        >
          {value.preset === 'custom' && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
          Custom
        </button>
      </div>

      {customOpen && (
        <form onSubmit={applyCustom} className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
          <label className="text-sm text-gray-600">
            From
            <input type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} className="mt-1 block rounded-lg border border-gray-300 px-3 py-2 text-gray-900" />
          </label>
          <label className="text-sm text-gray-600">
            To
            <input type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} className="mt-1 block rounded-lg border border-gray-300 px-3 py-2 text-gray-900" />
          </label>
          <button type="submit" className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800">
            Apply
          </button>
          {error && (
            <p role="alert" className="w-full text-sm text-red-700">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
