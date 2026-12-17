import { useId, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { toast } from "react-toastify";
import { contentAPI } from "../../lib/api";
import type { Field } from "./specs";

type Value = Record<string, unknown>;

type Props = {
  fields: Field[];
  value: Value;
  onChange: (next: Value) => void;
  /** Server field errors keyed by path ("columns.0.title"). */
  errors: Record<string, string>;
  path?: string;
};

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-200";

function ImageField({ id, value, onChange, describedBy }: { id: string; value: string; onChange: (url: string) => void; describedBy?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      onChange(await contentAPI.uploadImage(file));
    } catch {
      toast.error("Image upload failed. Use a JPEG, PNG or WebP under 5 MB.");
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="flex items-center gap-3">
      {value ? (
        <img src={value} alt="" className="h-16 w-16 rounded-lg border border-gray-200 object-cover" />
      ) : (
        <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-gray-300 text-xs text-gray-400">
          Default
        </div>
      )}
      <button
        id={id}
        type="button"
        aria-describedby={describedBy}
        disabled={uploading}
        onClick={() => input.current?.click()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
      >
        <ImagePlus className="h-4 w-4" />
        {uploading ? "Uploading…" : value ? "Replace" : "Upload"}
      </button>
      {value && (
        <button type="button" onClick={() => onChange("")} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-red-600">
          <X className="h-4 w-4" /> Remove
        </button>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
    </div>
  );
}

export function FieldsEditor({ fields, value, onChange, errors, path = "" }: Props) {
  const baseId = useId();
  const set = (name: string, next: unknown) => onChange({ ...value, [name]: next });

  return (
    <div className="space-y-4">
      {fields.map((field) => {
        const fieldPath = path ? `${path}.${field.name}` : field.name;
        const id = `${baseId}-${field.name}`;
        const error = errors[fieldPath];
        const hint = "hint" in field ? field.hint : undefined;
        const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
        const current = value[field.name];

        const help = (
          <>
            {hint && (
              <p id={`${id}-hint`} className="mt-1 text-xs text-gray-500">
                {hint}
              </p>
            )}
            {error && (
              <p id={`${id}-error`} className="mt-1 text-xs text-red-600">
                {error}
              </p>
            )}
          </>
        );

        if (field.kind === "bool") {
          return (
            <label key={field.name} className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <input type="checkbox" checked={Boolean(current)} onChange={(e) => set(field.name, e.target.checked)} className="h-4 w-4" />
              {field.label}
            </label>
          );
        }

        if (field.kind === "list") {
          const items = Array.isArray(current) ? (current as Value[]) : [];
          const move = (from: number, to: number) => {
            const next = [...items];
            const [item] = next.splice(from, 1);
            next.splice(to, 0, item);
            set(field.name, next);
          };
          return (
            <fieldset key={field.name} className="rounded-lg border border-gray-200 p-3">
              <legend className="px-1 text-sm font-semibold text-gray-700">{field.label}</legend>
              {error && <p className="mb-2 text-xs text-red-600">{error}</p>}
              <div className="space-y-3">
                {items.map((item, index) => (
                  <div key={index} className="rounded-lg bg-gray-50 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        {field.itemLabel} {index + 1}
                      </span>
                      <div className="flex gap-1">
                        <button type="button" aria-label={`Move ${field.itemLabel} ${index + 1} up`} disabled={index === 0} onClick={() => move(index, index - 1)} className="rounded p-1 hover:bg-gray-200 disabled:opacity-30">
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button type="button" aria-label={`Move ${field.itemLabel} ${index + 1} down`} disabled={index === items.length - 1} onClick={() => move(index, index + 1)} className="rounded p-1 hover:bg-gray-200 disabled:opacity-30">
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${field.itemLabel} ${index + 1}`}
                          disabled={items.length <= (field.min ?? 0)}
                          onClick={() => set(field.name, items.filter((_, i) => i !== index))}
                          className="rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <FieldsEditor
                      fields={field.fields}
                      value={item}
                      errors={errors}
                      path={`${fieldPath}.${index}`}
                      onChange={(nextItem) => set(field.name, items.map((existing, i) => (i === index ? nextItem : existing)))}
                    />
                  </div>
                ))}
              </div>
              {items.length < field.max && (
                <button
                  type="button"
                  onClick={() => set(field.name, [...items, structuredClone(field.blank)])}
                  className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-green-700 hover:text-green-800"
                >
                  <Plus className="h-4 w-4" /> Add {field.itemLabel.toLowerCase()}
                </button>
              )}
            </fieldset>
          );
        }

        return (
          <div key={field.name}>
            <label htmlFor={id} className="mb-1 block text-sm font-medium text-gray-700">
              {field.label}
              {field.kind === "text" && field.required && <span className="text-red-500"> *</span>}
            </label>
            {field.kind === "image" ? (
              <ImageField id={id} value={String(current ?? "")} onChange={(url) => set(field.name, url)} describedBy={describedBy} />
            ) : field.kind === "select" ? (
              <select id={id} value={String(current ?? "")} onChange={(e) => set(field.name, e.target.value)} className={inputClass} aria-describedby={describedBy}>
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : field.kind === "text" && field.multiline ? (
              <textarea
                id={id}
                rows={3}
                maxLength={field.max}
                value={String(current ?? "")}
                onChange={(e) => set(field.name, e.target.value)}
                placeholder={field.placeholder}
                aria-invalid={Boolean(error)}
                aria-describedby={describedBy}
                className={inputClass}
              />
            ) : (
              <input
                id={id}
                type="text"
                maxLength={field.kind === "text" ? field.max : 500}
                value={String(current ?? "")}
                onChange={(e) => set(field.name, e.target.value)}
                placeholder={field.kind === "text" ? field.placeholder : field.kind === "link" ? "/products" : undefined}
                aria-invalid={Boolean(error)}
                aria-describedby={describedBy}
                className={inputClass}
              />
            )}
            {help}
          </div>
        );
      })}
    </div>
  );
}
