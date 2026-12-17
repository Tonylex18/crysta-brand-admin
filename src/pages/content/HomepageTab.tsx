import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Eye, EyeOff } from "lucide-react";
import { toast } from "react-toastify";
import { contentAPI, contentFieldErrors } from "../../lib/api";
import type { HomeSection } from "../../lib/api";
import { FieldsEditor } from "./FieldsEditor";
import { SECTION_FORMS } from "./specs";
import { StatusBadge } from "./StatusBadge";

function SectionEditor({ section, onChanged }: { section: HomeSection; onChanged: () => Promise<void> }) {
  const form = SECTION_FORMS[section.type];
  const [value, setValue] = useState<Record<string, unknown>>(section.config);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const saved = await contentAPI.saveSection(section.id, value);
      // Continue from what the server stored, not from the form.
      setValue(saved.config);
      setDirty(false);
      setErrors({});
      await onChanged();
      toast.success(`${form.title} saved as a draft`);
    } catch (error) {
      setErrors(contentFieldErrors(error));
      toast.error("Not saved. Please check the highlighted fields.");
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    setBusy(true);
    try {
      await contentAPI.publishSection(section.id);
      await onChanged();
      toast.success(`${form.title} is live`);
    } catch {
      toast.error("Could not publish. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-t border-gray-100 p-4">
      {form.note && <p className="mb-4 text-sm text-gray-500">{form.note}</p>}
      {form.fields.length > 0 && (
        <FieldsEditor
          fields={form.fields}
          value={value}
          errors={errors}
          onChange={(next) => {
            setValue(next);
            setDirty(true);
          }}
        />
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {form.fields.length > 0 && (
          <button type="button" disabled={busy || !dirty} onClick={save} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-40">
            Save draft
          </button>
        )}
        <button
          type="button"
          disabled={busy || dirty || (section.status === "PUBLISHED" && !section.hasUnpublishedChanges)}
          onClick={publish}
          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-40"
        >
          Publish
        </button>
        {dirty && <span className="text-xs text-gray-500">Save before publishing.</span>}
      </div>
    </div>
  );
}

export function HomepageTab() {
  const [sections, setSections] = useState<HomeSection[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setSections(await contentAPI.listSections());
    } catch {
      toast.error("Could not load homepage sections.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!sections) return <p className="text-sm text-gray-500">Loading…</p>;
  if (sections.length === 0) {
    return <p className="text-sm text-gray-500">No homepage sections yet. Run the content seed on the server (npm run seed:content).</p>;
  }

  const move = async (index: number, to: number) => {
    const next = [...sections];
    const [item] = next.splice(index, 1);
    next.splice(to, 0, item);
    setBusy(true);
    try {
      await contentAPI.reorderSections(next.map((section) => section.id));
      await load();
    } catch {
      toast.error("Could not reorder. Reload and try again.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (section: HomeSection) => {
    setBusy(true);
    try {
      await contentAPI.setSectionVisibility(section.id, !section.visible);
      await load();
      toast.success(`${SECTION_FORMS[section.type].title} ${section.visible ? "hidden" : "shown"} on the homepage`);
    } catch {
      toast.error("Could not change visibility.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500">Order and show/hide apply to the live homepage straight away. Text and images go live when you publish.</p>
      {sections.map((section, index) => {
        const form = SECTION_FORMS[section.type];
        const isOpen = open === section.id;
        return (
          <div key={section.id} className={`rounded-xl border bg-white shadow-sm ${section.visible ? "border-gray-200" : "border-dashed border-gray-300 opacity-75"}`}>
            <div className="flex flex-wrap items-center gap-3 p-4">
              <button type="button" onClick={() => setOpen(isOpen ? null : section.id)} aria-expanded={isOpen} className="flex flex-1 items-center gap-2 text-left">
                {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                <span className="font-semibold text-gray-900">{form.title}</span>
                {!section.visible && <span className="text-xs text-gray-500">(hidden)</span>}
              </button>
              <StatusBadge draftOnly={section.status !== "PUBLISHED"} hasUnpublishedChanges={section.hasUnpublishedChanges} />
              <div className="flex gap-1">
                <button type="button" aria-label={`Move ${form.title} up`} disabled={busy || index === 0} onClick={() => move(index, index - 1)} className="rounded p-1.5 hover:bg-gray-100 disabled:opacity-30">
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button type="button" aria-label={`Move ${form.title} down`} disabled={busy || index === sections.length - 1} onClick={() => move(index, index + 1)} className="rounded p-1.5 hover:bg-gray-100 disabled:opacity-30">
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={section.visible ? `Hide ${form.title}` : `Show ${form.title}`}
                  title={section.visible ? "Hide on homepage" : "Show on homepage"}
                  disabled={busy}
                  onClick={() => toggle(section)}
                  className="rounded p-1.5 hover:bg-gray-100 disabled:opacity-30"
                >
                  {section.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
              </div>
            </div>
            {isOpen && <SectionEditor key={section.id} section={section} onChanged={load} />}
          </div>
        );
      })}
    </div>
  );
}
