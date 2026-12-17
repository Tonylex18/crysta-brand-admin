import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { contentAPI, contentFieldErrors } from "../../lib/api";
import type { ContentSetting, SettingKey } from "../../lib/api";
import { FieldsEditor } from "./FieldsEditor";
import { SETTING_FORMS, blankFor } from "./specs";
import { StatusBadge } from "./StatusBadge";

function SettingCard({ setting, onSaved }: { setting: ContentSetting; onSaved: () => Promise<void> }) {
  const form = SETTING_FORMS[setting.key];
  const [value, setValue] = useState<Record<string, unknown>>(setting.draft ?? blankFor(form.fields));
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const saved = await contentAPI.saveSetting(setting.key, value);
      // Show what the server stored (e.g. phone numbers normalised to +234…).
      setValue(saved.draft);
      setDirty(false);
      setErrors({});
      await onSaved();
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
      await contentAPI.publishSetting(setting.key);
      await onSaved();
      toast.success(`${form.title} is live`);
    } catch {
      toast.error("Could not publish. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">{form.title}</h3>
          <p className="text-sm text-gray-500">{form.description}</p>
        </div>
        <StatusBadge draftOnly={!setting.published} hasUnpublishedChanges={setting.hasUnpublishedChanges} dirty={dirty} />
      </div>
      <FieldsEditor
        fields={form.fields}
        value={value}
        errors={errors}
        onChange={(next) => {
          setValue(next);
          setDirty(true);
        }}
      />
      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
        <button type="button" disabled={busy || !dirty} onClick={save} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-40">
          Save draft
        </button>
        <button
          type="button"
          disabled={busy || dirty || !setting.draft || (!setting.hasUnpublishedChanges && Boolean(setting.published))}
          onClick={publish}
          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-40"
        >
          Publish
        </button>
        {dirty && <span className="text-xs text-gray-500">Save before publishing.</span>}
      </div>
    </section>
  );
}

export function SettingsTab({ keys }: { keys: SettingKey[] }) {
  const [settings, setSettings] = useState<ContentSetting[] | null>(null);

  const load = useCallback(async () => {
    try {
      setSettings(await contentAPI.listSettings());
    } catch {
      toast.error("Could not load settings.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!settings) return <p className="text-sm text-gray-500">Loading…</p>;

  return (
    <div className="space-y-6">
      {keys.map((key) => {
        const setting = settings.find((item) => item.key === key);
        return setting ? <SettingCard key={`${key}:${setting.updatedAt ?? "new"}`} setting={setting} onSaved={load} /> : null;
      })}
    </div>
  );
}
