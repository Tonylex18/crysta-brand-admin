import { useCallback, useEffect, useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { contentAPI, contentFieldErrors } from "../../lib/api";
import type { FaqItem } from "../../lib/api";
import { RichTextEditor } from "../../components/RichTextEditor";
import { ServerHtml } from "../../components/ServerHtml";
import { StatusBadge } from "./StatusBadge";

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-200";

type Draft = { question: string; answer: string };

/** Question + answer editor. The answer HTML goes to the server only. */
function FaqFields({
  draft,
  editorKey,
  errors,
  onChange,
}: {
  draft: Draft;
  editorKey: string;
  errors: Record<string, string>;
  onChange: (next: Draft) => void;
}) {
  const id = useId();
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`${id}-q`} className="mb-1 block text-sm font-medium text-gray-700">
          Question <span className="text-red-500">*</span>
        </label>
        <input
          id={`${id}-q`}
          className={inputClass}
          maxLength={200}
          value={draft.question}
          aria-invalid={Boolean(errors.question)}
          aria-describedby={errors.question ? `${id}-qe` : undefined}
          onChange={(e) => onChange({ ...draft, question: e.target.value })}
        />
        {errors.question && (
          <p id={`${id}-qe`} className="mt-1 text-xs text-red-600">
            {errors.question}
          </p>
        )}
      </div>
      <div>
        <p className="mb-1 text-sm font-medium text-gray-700">
          Answer <span className="text-red-500">*</span>
        </p>
        <RichTextEditor
          key={editorKey}
          label="Answer"
          initialHtml={draft.answer}
          describedBy={errors.answer ? `${id}-ae` : undefined}
          onChange={(answer) => onChange({ ...draft, answer })}
        />
        {errors.answer && (
          <p id={`${id}-ae`} className="mt-1 text-xs text-red-600">
            {errors.answer}
          </p>
        )}
      </div>
    </div>
  );
}

function FaqCard({
  item,
  index,
  count,
  busy,
  onMove,
  onChanged,
}: {
  item: FaqItem;
  index: number;
  count: number;
  busy: boolean;
  onMove: (from: number, to: number) => void;
  onChanged: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<Draft>({ question: item.question, answer: item.answer });
  const [saved, setSaved] = useState<FaqItem>(item);
  const [editorKey, setEditorKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [working, setWorking] = useState(false);

  // Take the server's copy (sanitised) as the new starting point for the editor.
  const adopt = (next: FaqItem) => {
    setSaved(next);
    setDraft({ question: next.question, answer: next.answer });
    setEditorKey((key) => key + 1);
    setDirty(false);
    setErrors({});
  };

  const run = async (action: () => Promise<FaqItem>, message: string) => {
    setWorking(true);
    try {
      adopt(await action());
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
    if (!window.confirm(`Delete “${saved.question}”? This can't be undone.`)) return;
    setWorking(true);
    try {
      await contentAPI.deleteFaq(item.id);
      await onChanged();
      toast.success("Question deleted");
    } catch {
      toast.error("Could not delete the question.");
    } finally {
      setWorking(false);
    }
  };

  const isLive = saved.status === "PUBLISHED";

  return (
    <article className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Question {index + 1}</span>
        <div className="flex items-center gap-2">
          <StatusBadge draftOnly={!isLive} hasUnpublishedChanges={saved.hasUnpublishedChanges} dirty={dirty} />
          <button type="button" aria-label={`Move question ${index + 1} up`} disabled={busy || index === 0} onClick={() => onMove(index, index - 1)} className="rounded p-1.5 hover:bg-gray-100 disabled:opacity-30">
            <ArrowUp className="h-4 w-4" />
          </button>
          <button type="button" aria-label={`Move question ${index + 1} down`} disabled={busy || index === count - 1} onClick={() => onMove(index, index + 1)} className="rounded p-1.5 hover:bg-gray-100 disabled:opacity-30">
            <ArrowDown className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <FaqFields
          draft={draft}
          editorKey={`${item.id}:${editorKey}`}
          errors={errors}
          onChange={(next) => {
            setDraft(next);
            setDirty(true);
          }}
        />
        <div className="space-y-4">
          <div className="rounded-lg bg-gray-50 p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Saved draft, as the server stored it</p>
            <p className="font-semibold text-gray-900">{saved.question}</p>
            <ServerHtml html={saved.answer} className="mt-2 text-sm text-gray-600" />
            {dirty && <p className="mt-3 text-xs text-amber-700">Save to update this preview.</p>}
          </div>
          {isLive && saved.hasUnpublishedChanges && (
            <div className="rounded-lg border border-green-200 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-green-700">Live on the storefront now</p>
              <p className="font-semibold text-gray-900">{saved.publishedQuestion}</p>
              <ServerHtml html={saved.publishedAnswer} className="mt-2 text-sm text-gray-600" />
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
        <button type="button" disabled={working || !dirty} onClick={() => run(() => contentAPI.updateFaq(item.id, draft), "Saved as a draft")} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-40">
          Save draft
        </button>
        <button
          type="button"
          disabled={working || dirty || (isLive && !saved.hasUnpublishedChanges)}
          onClick={() => run(() => contentAPI.publishFaq(item.id), "Question is live")}
          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-40"
        >
          Publish
        </button>
        {isLive && (
          <button type="button" disabled={working} onClick={() => run(() => contentAPI.unpublishFaq(item.id), "Question taken off the storefront")} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40">
            Unpublish
          </button>
        )}
        <button type="button" disabled={working} onClick={remove} className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40">
          <Trash2 className="h-4 w-4" /> Delete
        </button>
      </div>
    </article>
  );
}

function NewFaq({ onCreated }: { onCreated: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>({ question: "", answer: "" });
  const [editorKey, setEditorKey] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [working, setWorking] = useState(false);

  const create = async () => {
    setWorking(true);
    try {
      await contentAPI.createFaq(draft);
      setDraft({ question: "", answer: "" });
      setEditorKey((key) => key + 1);
      setErrors({});
      setOpen(false);
      await onCreated();
      toast.success("Question added as a draft");
    } catch (error) {
      setErrors(contentFieldErrors(error));
      toast.error("Not added. Please check the fields.");
    } finally {
      setWorking(false);
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800">
        <Plus className="h-4 w-4" /> Add question
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-green-200 bg-white p-5 shadow-sm">
      <h3 className="mb-4 font-semibold text-gray-900">New question</h3>
      <FaqFields draft={draft} editorKey={`new:${editorKey}`} errors={errors} onChange={setDraft} />
      <div className="mt-4 flex gap-3">
        <button type="button" disabled={working} onClick={create} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-40">
          Save as draft
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
          Cancel
        </button>
      </div>
    </div>
  );
}

export function FaqTab() {
  const [items, setItems] = useState<FaqItem[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems(await contentAPI.listFaqs());
    } catch {
      toast.error("Could not load the FAQ.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!items) return <p className="text-sm text-gray-500">Loading…</p>;

  const move = async (from: number, to: number) => {
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setBusy(true);
    try {
      await contentAPI.reorderFaqs(next.map((faq) => faq.id));
      await load();
    } catch {
      toast.error("Could not reorder. Reload and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-500">The heading beside the questions is under Site settings → FAQ page heading. New order applies to the live page straight away.</p>
      <NewFaq onCreated={load} />
      {items.length === 0 && <p className="text-sm text-gray-500">No questions yet.</p>}
      {items.map((item, index) => (
        <FaqCard key={item.id} item={item} index={index} count={items.length} busy={busy} onMove={move} onChanged={load} />
      ))}
    </div>
  );
}
