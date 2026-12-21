import { useId, useState, type ReactNode } from 'react';

export type TableView = { columns: string[]; rows: Array<Array<string | number>>; numericFrom?: number };

/**
 * A chart in a card, with its table view one click away (every value on the chart can be read
 * without hovering). `actions` sit next to the title, e.g. a units / revenue switch.
 */
export default function ChartCard({
  title,
  subtitle,
  table,
  actions,
  empty,
  children,
}: {
  title: string;
  subtitle?: string;
  table: TableView;
  actions?: ReactNode;
  empty?: string | null;
  children: ReactNode;
}) {
  const [showTable, setShowTable] = useState(false);
  const titleId = useId();
  const numericFrom = table.numericFrom ?? 1;

  return (
    <section className="rounded-lg bg-white p-5 shadow-sm" aria-labelledby={titleId}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-48">
          <h3 id={titleId} className="text-lg font-semibold text-gray-900">
            {title}
          </h3>
          {subtitle && <p className="mt-0.5 text-xs text-gray-500">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {!empty && (
            <button
              type="button"
              aria-pressed={showTable}
              onClick={() => setShowTable((value) => !value)}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              {showTable ? 'Show chart' : 'Show table'}
            </button>
          )}
        </div>
      </div>

      {empty ? (
        <p className="py-10 text-center text-sm text-gray-500">{empty}</p>
      ) : showTable ? (
        <div className="max-h-80 overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white text-left text-gray-500">
              <tr className="border-b">
                {table.columns.map((column, index) => (
                  <th key={column} className={`py-2 pr-4 font-medium ${index >= numericFrom ? 'text-right' : ''}`}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {table.rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-b last:border-0">
                  {row.map((cell, index) => (
                    <td key={index} className={`py-2 pr-4 text-gray-700 ${index >= numericFrom ? 'text-right' : ''}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}
