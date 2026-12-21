// Chart styling shared by the dashboard tabs: one series hue (validated against the white card),
// hairline grid, recessive axes, secondary ink for all text.
export const SERIES = '#257de0';
export const GRID = '#e7e7e7';
export const AXIS = '#c2c2c2';
export const INK = '#191919';
export const INK_2 = '#666666';
export const TICK = { fill: INK_2, fontSize: 12 };

export const truncate = (text: string, max = 22) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** A period button: dark when chosen (with a tick next to the words), outlined otherwise. */
export const pillButton = (active: boolean) =>
  `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    active ? 'bg-gray-900 text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
  }`;
