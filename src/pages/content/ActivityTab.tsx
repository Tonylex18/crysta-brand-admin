import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { contentAPI } from "../../lib/api";
import type { ContentAuditEntry } from "../../lib/api";

const ACTIONS: Record<string, string> = {
  CREATE: "Created",
  SAVE_DRAFT: "Saved draft",
  PUBLISH: "Published",
  UNPUBLISH: "Unpublished",
  DELETE: "Deleted",
  REORDER: "Reordered",
  SHOW: "Showed",
  HIDE: "Hid",
  SEED: "Added default",
};

const ENTITIES: Record<string, string> = {
  SiteSetting: "Setting",
  ContentPage: "Page",
  FaqItem: "FAQ",
  HomeSection: "Homepage section",
};

/** A plain-text summary of what changed. Values are never rendered as HTML. */
const describe = (entry: ContentAuditEntry) => {
  const details = entry.details ?? {};
  const label = details.slug ?? details.type ?? details.question ?? (entry.entityType === "SiteSetting" ? entry.entityId : null);
  const changes = details.changes && typeof details.changes === "object" ? Object.keys(details.changes as object) : [];
  return [label ? String(label) : null, changes.length ? `changed: ${changes.join(", ")}` : null].filter(Boolean).join(" · ");
};

export function ActivityTab() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: ContentAuditEntry[]; total: number; pageSize: number } | null>(null);

  useEffect(() => {
    contentAPI
      .audit(page)
      .then(setData)
      .catch(() => toast.error("Could not load the activity log."));
  }, [page]);

  if (!data) return <p className="text-sm text-gray-500">Loading…</p>;
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const formatter = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Who</th>
              <th className="px-4 py-3">What</th>
              <th className="px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {data.items.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-gray-500">
                  No changes yet.
                </td>
              </tr>
            )}
            {data.items.map((entry) => (
              <tr key={entry.id}>
                <td className="whitespace-nowrap px-4 py-3 text-gray-600">{formatter.format(new Date(entry.createdAt))}</td>
                <td className="px-4 py-3 text-gray-900">{entry.actorEmail}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  {ACTIONS[entry.action] ?? entry.action} {ENTITIES[entry.entityType] ?? entry.entityType}
                </td>
                <td className="px-4 py-3 text-gray-600">{describe(entry)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-sm">
        <span className="text-gray-500">
          Page {page} of {pages}
        </span>
        <div className="flex gap-2">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-gray-300 px-3 py-1.5 disabled:opacity-40">
            Newer
          </button>
          <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-gray-300 px-3 py-1.5 disabled:opacity-40">
            Older
          </button>
        </div>
      </div>
    </div>
  );
}
