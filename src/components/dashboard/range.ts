import { addDays, lagosToday } from './format';

export type RangePreset = 'today' | '7d' | '30d' | '90d' | 'custom';
export type DateRange = { preset: RangePreset; from: string; to: string };

export const PRESETS: Array<{ id: Exclude<RangePreset, 'custom'>; label: string; days: number }> = [
  { id: 'today', label: 'Today', days: 1 },
  { id: '7d', label: 'Last 7 days', days: 7 },
  { id: '30d', label: 'Last 30 days', days: 30 },
  { id: '90d', label: 'Last 90 days', days: 90 },
];

export const MAX_RANGE_DAYS = 366;

/** A preset range ending today (Lagos). */
export const presetRange = (preset: Exclude<RangePreset, 'custom'>): DateRange => {
  const to = lagosToday();
  const days = PRESETS.find((p) => p.id === preset)!.days;
  return { preset, from: addDays(to, -(days - 1)), to };
};
