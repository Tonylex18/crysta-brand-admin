import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, PackageCheck, Printer, Truck, X } from "lucide-react";
import { toast } from "react-toastify";
import { pickupOrdersAPI } from "../lib/api";
import type { OrderPickup, PickupLabel } from "../lib/api";

// Pickup orders on the admin order page: where the parcel goes, the steps (Dispatch with the
// driver's details, Ready for pickup, Collected) and the parcel label.

type ServerError = { response?: { data?: { message?: string; fields?: Record<string, string> } } };
const errorOf = (e: unknown, fallback: string) => {
  const data = (e as ServerError)?.response?.data;
  return { message: data?.message || fallback, fields: data?.fields || {} };
};

const formatTime = (value: string | null) =>
  value ? new Date(value).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : null;

export function PickupDetails({ pickup }: { pickup: OrderPickup }) {
  const steps = [
    ["Dispatched", formatTime(pickup.dispatched_at)],
    ["Ready for pickup", formatTime(pickup.ready_at)],
    ["Collected", formatTime(pickup.collected_at)],
  ].filter(([, time]) => time);
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-gray-400">Pickup</p>
      <div className="mt-3 space-y-2 text-sm text-gray-700">
        <p className="font-semibold text-gray-900">{pickup.station_name}</p>
        <p>{pickup.station_address}</p>
        <p>{[pickup.city, pickup.state].filter(Boolean).join(", ")}</p>
        <p>
          Park contact: {pickup.logistics_name}, {pickup.logistics_phone}
        </p>
        <p>
          Collected by: {pickup.contact_name}, {pickup.contact_phone}
        </p>
        {pickup.driver_name && (
          <p>
            Driver: {pickup.driver_name}, {pickup.driver_phone}
          </p>
        )}
        {pickup.waybill_number && <p>Waybill: {pickup.waybill_number}</p>}
        {steps.map(([label, time]) => (
          <p key={label} className="text-xs text-gray-500">
            {label}: {time}
          </p>
        ))}
      </div>
    </div>
  );
}

function LabelDialog({ label, onClose }: { label: PickupLabel; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Rendered next to the app (not inside it), so printing can hide the app and keep only this.
  return createPortal(
    <div className="pickup-label-dialog fixed inset-0 z-[60] flex items-center justify-center bg-black/55 px-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <div className="no-print mb-4 flex items-center justify-between">
          <h3 id={titleId} className="text-lg font-semibold text-gray-900">
            Parcel label
          </h3>
          <button ref={closeRef} type="button" onClick={onClose} className="rounded-full p-2 text-gray-500 hover:bg-gray-100" aria-label="Close label">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="pickup-label rounded-lg border-2 border-black p-4 text-black">
          <p className="text-xs font-semibold uppercase tracking-widest">Order</p>
          <p className="text-3xl font-bold tracking-wider">#{label.order_number}</p>
          <hr className="my-3 border-black" />
          <p className="text-xs font-semibold uppercase tracking-widest">Collect at</p>
          <p className="text-lg font-bold">{label.station_name}</p>
          <p className="text-sm">{label.station_address}</p>
          <p className="text-sm">{[label.city, label.state].filter(Boolean).join(", ")}</p>
          <hr className="my-3 border-black" />
          <p className="text-xs font-semibold uppercase tracking-widest">Customer</p>
          <p className="text-lg font-bold">{label.customer_name}</p>
          <p className="text-lg">{label.customer_phone}</p>
          <hr className="my-3 border-black" />
          <p className="text-sm">
            Park contact: {label.logistics_name}, {label.logistics_phone}
          </p>
          {label.waybill_number && <p className="text-sm">Waybill: {label.waybill_number}</p>}
        </div>

        <div className="no-print mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-200 px-4 py-2 text-sm hover:bg-gray-50">
            Close
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white hover:bg-black">
            <Printer className="h-4 w-4" /> Print
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

type StepsProps = { orderId: string; status: string; onUpdated: (rawOrder: unknown) => void };

export function PickupSteps({ orderId, status, onUpdated }: StepsProps) {
  const [driver, setDriver] = useState({ driver_name: "", driver_phone: "", waybill_number: "" });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [label, setLabel] = useState<PickupLabel | null>(null);
  const closeLabel = useCallback(() => setLabel(null), []);
  const ids = { name: useId(), phone: useId(), waybill: useId() };

  const run = async (what: string, action: () => Promise<unknown>, done: string) => {
    setBusy(what);
    try {
      onUpdated(await action());
      setFields({});
      toast.success(done);
    } catch (e) {
      const { message, fields: serverFields } = errorOf(e, "We couldn't update the order right now.");
      setFields(serverFields);
      toast.error(message);
    } finally {
      setBusy(null);
    }
  };

  const dispatch = (e: FormEvent) => {
    e.preventDefault();
    const input = { driver_name: driver.driver_name, driver_phone: driver.driver_phone, ...(driver.waybill_number.trim() ? { waybill_number: driver.waybill_number } : {}) };
    void run("dispatch", () => pickupOrdersAPI.dispatch(orderId, input), "Order dispatched. The customer has been told.");
  };

  const openLabel = async () => {
    setBusy("label");
    try {
      setLabel(await pickupOrdersAPI.label(orderId));
    } catch (e) {
      toast.error(errorOf(e, "We couldn't load the label right now.").message);
    } finally {
      setBusy(null);
    }
  };

  const input = (key: keyof typeof driver, id: string, extra: object = {}) => (
    <input
      id={id}
      value={driver[key]}
      onChange={(e) => {
        setDriver((prev) => ({ ...prev, [key]: e.target.value }));
        setFields((prev) => ({ ...prev, [key]: "" }));
      }}
      aria-invalid={fields[key] ? true : undefined}
      aria-describedby={fields[key] ? `${id}-error` : undefined}
      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-300 ${fields[key] ? "border-red-400" : "border-gray-200"}`}
      {...extra}
    />
  );
  const error = (key: string, id: string) =>
    fields[key] ? (
      <span id={`${id}-error`} className="mt-1 block text-xs text-red-600">
        {fields[key]}
      </span>
    ) : null;

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-gray-400">Pickup steps</p>
        <button
          type="button"
          onClick={() => void openLabel()}
          disabled={busy !== null}
          className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-60"
        >
          <Printer className="h-4 w-4" /> {busy === "label" ? "Loading..." : "Print label"}
        </button>
      </div>

      <div className="mt-3 text-sm text-gray-700">
        {status === "pending" && <p>Set the order to processing when it's confirmed and packed. Then dispatch it here.</p>}

        {status === "processing" && (
          <form onSubmit={dispatch} className="space-y-3" noValidate>
            <p className="font-medium text-gray-900">Dispatch to the park</p>
            <div>
              <label htmlFor={ids.name} className="mb-1 block text-xs font-medium text-gray-600">
                Driver's name
              </label>
              {input("driver_name", ids.name, { maxLength: 100, autoComplete: "off" })}
              {error("driver_name", ids.name)}
            </div>
            <div>
              <label htmlFor={ids.phone} className="mb-1 block text-xs font-medium text-gray-600">
                Driver's phone
              </label>
              {input("driver_phone", ids.phone, { inputMode: "tel", autoComplete: "off" })}
              {error("driver_phone", ids.phone)}
            </div>
            <div>
              <label htmlFor={ids.waybill} className="mb-1 block text-xs font-medium text-gray-600">
                Waybill number (optional)
              </label>
              {input("waybill_number", ids.waybill, { maxLength: 60, autoComplete: "off" })}
              {error("waybill_number", ids.waybill)}
            </div>
            <button
              type="submit"
              disabled={busy !== null}
              className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white hover:bg-black disabled:opacity-60"
            >
              <Truck className="h-4 w-4" /> {busy === "dispatch" ? "Dispatching..." : "Dispatch"}
            </button>
            <p className="text-xs text-gray-500">The customer gets an email and a notice with the driver's details.</p>
          </form>
        )}

        {status === "dispatched" && (
          <div className="space-y-2">
            <p>On its way to the park. Mark it ready once the park has it.</p>
            <button
              type="button"
              onClick={() => void run("ready", () => pickupOrdersAPI.ready(orderId), "Marked ready for pickup. The customer has been told.")}
              disabled={busy !== null}
              className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white hover:bg-black disabled:opacity-60"
            >
              <PackageCheck className="h-4 w-4" /> {busy === "ready" ? "Saving..." : "Mark ready for pickup"}
            </button>
            <p className="text-xs text-gray-500">The customer gets an email and a notice to come and collect it.</p>
          </div>
        )}

        {status === "ready_for_pickup" && (
          <div className="space-y-2">
            <p>Waiting at the park for the customer.</p>
            <button
              type="button"
              onClick={() => void run("collected", () => pickupOrdersAPI.collected(orderId), "Marked collected.")}
              disabled={busy !== null}
              className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white hover:bg-black disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" /> {busy === "collected" ? "Saving..." : "Mark collected"}
            </button>
          </div>
        )}

        {status === "collected" && <p>Collected by the customer. Nothing more to do.</p>}
        {status === "cancelled" && <p>Cancelled.</p>}
      </div>

      {label && <LabelDialog label={label} onClose={closeLabel} />}
    </div>
  );
}
