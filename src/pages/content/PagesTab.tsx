import { useCallback, useEffect, useId, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { contentAPI, contentFieldErrors } from "../../lib/api";
import type { ContentPageDetail, ContentPageSummary } from "../../lib/api";
import { RichTextEditor } from "../../components/RichTextEditor";
import { ServerHtml } from "../../components/ServerHtml";
import { StatusBadge } from "./StatusBadge";

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-200";

function PageEditor({ pageId, onChanged }: { pageId: string; onChanged: () => Promise<void> }) {
  const id = useId();
  const [page, setPage] = useState<ContentPageDetail | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [working, setWorking] = useState(false);

  // Always continue from the server's stored (sanitised) copy.
  const reload = useCallback(async () => {
    const fresh = await contentAPI.getPage(pageId);
    setPage(fresh);
    setTitle(fresh.title);
    setBody(fresh.body);
    setEditorKey((key) => key + 1);
    setDirty(false);
    setErrors({});
  }, [pageId]);

  useEffect(() => {
    reload().catch(() => toast.error("Could not load the page."));
  }, [reload]);

  if (!page) return <p className="text-sm text-gray-500">Loading…</p>;

  const run = async (action: () => Promise<unknown>, message: string) => {
    setWorking(true);
    try {
      await action();
      await reload();
      await onChanged();
      toast.success(message);
    } catch (error) {
      setErrors(contentFieldErrors(error));
      toast.error("That didn't work. Please check the fields and try again.");
    } finally {
      setWorking(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete the page “${page.title}”? This can't be undone.`)) return;
    setWorking(true);
    try {
      await contentAPI.deletePage(page.id);
      await onChanged();
      toast.success("Page deleted");
    } catch {
      toast.error("Could not delete the page.");
      setWorking(false);
    }
  };

  const isLive = page.status === "PUBLISHED";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-500">
          Address: <code className="rounded bg-gray-100 px-1.5 py-0.5">/pages/{page.slug}</code>
        </p>
        <StatusBadge draftOnly={!isLive} hasUnpublishedChanges={page.hasUnpublishedChanges} dirty={dirty} />
      </div>

      <div>
        <label htmlFor={`${id}-title`} className="mb-1 block text-sm font-medium text-gray-700">
          Title <span className="text-red-500">*</span>
        </label>
        <input
          id={`${id}-title`}
          className={inputClass}
          maxLength={160}
          value={title}
          aria-invalid={Boolean(errors.title)}
          onChange={(e) => {
            setTitle(e.target.value);
            setDirty(true);
          }}
        />
        {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title}</p>}
      </div>

      <div>
        <p className="mb-1 text-sm font-medium text-gray-700">Content</p>
        <RichTextEditor
          key={`${page.id}:${editorKey}`}
          label="Page content"
          initialHtml={body}
          onChange={(html) => {
            setBody(html);
            setDirty(true);
          }}
        />
        {errors.body && <p className="mt-1 text-xs text-red-600">{errors.body}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
        <button type="button" disabled={working || !dirty} onClick={() => run(() => contentAPI.updatePage(page.id, { title, body }), "Saved as a draft")} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-40">
          Save draft
        </button>
        <button
          type="button"
          disabled={working || dirty || (isLive && !page.hasUnpublishedChanges)}
          onClick={() => run(() => contentAPI.publishPage(page.id), "Page is live")}
          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-40"
        >
          Publish
        </button>
        {isLive && (
          <button type="button" disabled={working} onClick={() => run(() => contentAPI.unpublishPage(page.id), "Page taken off the storefront")} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40">
            Unpublish
          </button>
        )}
        {dirty && <span className="text-xs text-gray-500">Save before publishing.</span>}
        <button type="button" disabled={working} onClick={remove} className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40">
          <Trash2 className="h-4 w-4" /> Delete
        </button>
      </div>

      <section className="rounded-xl border border-gray-200 bg-gray-50 p-5">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Saved draft, as the server stored it</p>
        <h2 className="mb-3 text-2xl font-semibold text-gray-900">{page.title}</h2>
        <ServerHtml html={page.body} className="text-sm text-gray-700" />
        {dirty && <p className="mt-3 text-xs text-amber-700">Save to update this preview.</p>}
      </section>
      {isLive && page.hasUnpublishedChanges && (
        <section className="rounded-xl border border-green-200 bg-white p-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-green-700">Live on the storefront now</p>
          <ServerHtml html={page.publishedBody} className="text-sm text-gray-700" />
        </section>
      )}
    </div>
  );
}

function NewPage({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  const id = useId();
  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [working, setWorking] = useState(false);

  const create = async () => {
    setWorking(true);
    try {
      const page = await contentAPI.createPage({ slug, title, body: "" });
      setSlug("");
      setTitle("");
      setErrors({});
      await onCreated(page.id);
      toast.success("Page created as a draft");
    } catch (error) {
      const fields = contentFieldErrors(error);
      setErrors(fields);
      toast.error(Object.keys(fields).length ? "Please check the fields." : "That page address is already used, or something went wrong.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-sm font-semibold text-gray-900">New page</p>
      <label htmlFor={`${id}-title`} className="block text-xs font-medium text-gray-600">
        Title
      </label>
      <input id={`${id}-title`} className={inputClass} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />
      {errors.title && <p className="text-xs text-red-600">{errors.title}</p>}
      <label htmlFor={`${id}-slug`} className="block text-xs font-medium text-gray-600">
        Address (/pages/…)
      </label>
      <input
        id={`${id}-slug`}
        className={inputClass}
        maxLength={80}
        placeholder="size-guide"
        value={slug}
        onChange={(e) => setSlug(e.target.value.toLowerCase())}
        aria-describedby={`${id}-slug-hint`}
      />
      <p id={`${id}-slug-hint`} className="text-xs text-gray-500">
        Lowercase letters, numbers and hyphens.
      </p>
      {errors.slug && <p className="text-xs text-red-600">{errors.slug}</p>}
      <button type="button" disabled={working || !slug || !title} onClick={create} className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-40">
        <Plus className="h-4 w-4" /> Create draft
      </button>
    </div>
  );
}

export function PagesTab() {
  const [pages, setPages] = useState<ContentPageSummary[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await contentAPI.listPages();
      setPages(list);
      setSelected((current) => (current && list.some((page) => page.id === current) ? current : (list[0]?.id ?? null)));
    } catch {
      toast.error("Could not load pages.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!pages) return <p className="text-sm text-gray-500">Loading…</p>;

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      <aside className="space-y-4">
        <nav aria-label="Pages" className="space-y-1">
          {pages.length === 0 && <p className="text-sm text-gray-500">No pages yet.</p>}
          {pages.map((page) => (
            <button
              key={page.id}
              type="button"
              aria-current={selected === page.id ? "page" : undefined}
              onClick={() => setSelected(page.id)}
              className={`w-full rounded-lg px-3 py-2 text-left text-sm ${selected === page.id ? "bg-green-100 font-semibold text-gray-900" : "text-gray-600 hover:bg-gray-100"}`}
            >
              <span className="block">{page.title}</span>
              <span className="text-xs text-gray-500">{page.status === "PUBLISHED" ? (page.hasUnpublishedChanges ? "Live · draft changes" : "Live") : "Draft"}</span>
            </button>
          ))}
        </nav>
        <NewPage
          onCreated={async (id) => {
            setSelected(id);
            await load();
          }}
        />
      </aside>
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        {selected ? <PageEditor key={selected} pageId={selected} onChanged={load} /> : <p className="text-sm text-gray-500">Choose a page.</p>}
      </div>
    </div>
  );
}
