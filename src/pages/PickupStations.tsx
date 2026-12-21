import { cloneElement, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, KeyboardEvent, ReactElement } from "react";
import { ExternalLink, MapPin, Pencil, Power, RefreshCw, Search, X } from "lucide-react";
import { toast } from "react-toastify";
import { pickupStationsAPI, shippingAPI } from "../lib/api";
import type { PickupStation, PickupStationInput, ShippingRate } from "../lib/api";
import { createPlacesSearch, googleMapsLink, placesSearchAvailable } from "../lib/googlePlaces";
import type { PlaceSuggestion, PlacesSearch } from "../lib/googlePlaces";

// Pickup stations: the parks shoppers choose at checkout. The delivery fee comes from the state's
// rate on the Shipping page, so a station can only be in a state with an active rate. Stations
// are deactivated, never deleted, so past orders keep theirs.

type Form = {
  name: string;
  address: string;
  state: string;
  city: string;
  latitude: string;
  longitude: string;
  googlePlaceId: string | null;
  logisticsName: string;
  logisticsPhone: string;
};

const EMPTY: Form = {
  name: "",
  address: "",
  state: "",
  city: "",
  latitude: "",
  longitude: "",
  googlePlaceId: null,
  logisticsName: "",
  logisticsPhone: "",
};

type Fields = Partial<Record<keyof Form | "_", string>>;

type ServerError = { response?: { data?: { message?: string; fields?: Fields } } };

const errorOf = (e: unknown, fallback = "We couldn't save the pickup station right now.") => {
  const data = (e as ServerError)?.response?.data;
  return { message: data?.message || fallback, fields: data?.fields || {} };
};

const messageOf = (e: unknown, fallback: string) => (e instanceof Error && e.message) || fallback;

const inputClass = (error?: string) =>
  `w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-green-300 ${error ? "border-red-400" : "border-gray-200"}`;

/** The state as shipping rates store it, from Google's name for it ("Lagos", "Federal Capital Territory"). */
const matchRateState = (region: string, rateStates: string[]) => {
  const upper = region.trim().toUpperCase();
  const candidates = [upper, upper.replace(/\s+STATE$/, "")];
  if (upper === "FEDERAL CAPITAL TERRITORY") candidates.push("FCT", "ABUJA", "FCT ABUJA");
  return candidates.find((c) => rateStates.includes(c)) ?? "";
};

// The label names the field; the hint or error is linked as its description, so a screen reader
// reads "Station name" and then the message, not one long name.
function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: ReactElement<Record<string, unknown>> }) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error || hint;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1">
        {label}
      </label>
      {cloneElement(children, { id, "aria-invalid": error ? true : undefined, "aria-describedby": note ? noteId : undefined })}
      {note && (
        <span id={noteId} className={`block mt-1 text-xs ${error ? "text-red-600" : "text-gray-500"}`}>
          {note}
        </span>
      )}
    </div>
  );
}

function PlaceSearchBox({ onPick }: { onPick: (suggestion: PlaceSuggestion, search: PlacesSearch) => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const search = useRef<PlacesSearch | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    const text = query.trim();
    if (text.length < 3) {
      setSuggestions([]);
      return;
    }
    const ticket = ++latest.current;
    const timer = window.setTimeout(async () => {
      try {
        search.current ??= await createPlacesSearch();
        const found = await search.current.suggest(text);
        if (ticket !== latest.current) return;
        setSuggestions(found);
        setActive(found.length ? 0 : -1);
        setOpen(true);
        setProblem("");
      } catch (e) {
        if (ticket === latest.current) setProblem(messageOf(e, "Google search isn't available right now."));
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const pick = async (suggestion: PlaceSuggestion) => {
    if (!search.current) return;
    setBusy(true);
    try {
      await onPick(suggestion, search.current);
      setQuery("");
      setSuggestions([]);
      setOpen(false);
      setProblem("");
    } catch (e) {
      setProblem(messageOf(e, "We couldn't get that place's details."));
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      void pick(suggestions[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <span className="block text-sm font-medium text-gray-700 mb-1">Find the park on Google Maps</span>
      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          role="combobox"
          aria-expanded={open && suggestions.length > 0}
          aria-controls="place-suggestions"
          aria-activedescendant={active >= 0 ? `place-${active}` : undefined}
          aria-autocomplete="list"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => suggestions.length && setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          disabled={busy}
          placeholder="e.g. Jibowu Motor Park, Yaba"
          className={`${inputClass()} pl-9`}
        />
      </div>
      {problem && <p className="mt-1 text-xs text-red-600">{problem}</p>}
      {!problem && <p className="mt-1 text-xs text-gray-500">Choosing a result fills in the name, address and location below.</p>}
      {open && suggestions.length > 0 && (
        <div className="absolute z-20 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg">
          <ul id="place-suggestions" role="listbox" className="max-h-72 overflow-y-auto py-1">
            {suggestions.map((s, i) => (
              <li
                key={s.placeId}
                id={`place-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  void pick(s);
                }}
                onMouseEnter={() => setActive(i)}
                className={`cursor-pointer px-3 py-2 text-sm ${i === active ? "bg-green-50" : ""}`}
              >
                <span className="block font-medium text-gray-900">{s.main}</span>
                {s.secondary && <span className="block text-xs text-gray-500">{s.secondary}</span>}
              </li>
            ))}
          </ul>
          <p className="border-t border-gray-100 px-3 py-1.5 text-right text-[11px] text-gray-500">Results from Google Maps</p>
        </div>
      )}
    </div>
  );
}

export default function PickupStationsPage() {
  const [stations, setStations] = useState<PickupStation[]>([]);
  const [rates, setRates] = useState<ShippingRate[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY);
  const [editing, setEditing] = useState<PickupStation | null>(null);
  const [fields, setFields] = useState<Fields>({});
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);
  const [regionHint, setRegionHint] = useState("");

  const rateStates = useMemo(
    () => rates.filter((r) => r.is_active).map((r) => r.state.toUpperCase()).sort(),
    [rates],
  );

  const load = async () => {
    try {
      setLoading(true);
      const [list, ratesRes] = await Promise.all([pickupStationsAPI.list(), shippingAPI.getRates()]);
      setStations(list);
      setRates(ratesRes?.rates || []);
    } catch (e) {
      toast.error(errorOf(e, "We couldn't load the pickup stations right now.").message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const set = (key: keyof Form) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    setFields((prev) => ({ ...prev, [key]: undefined }));
  };

  const reset = () => {
    setForm(EMPTY);
    setEditing(null);
    setFields({});
    setRegionHint("");
  };

  const startEdit = (station: PickupStation) => {
    setEditing(station);
    setFields({});
    setRegionHint("");
    setForm({
      name: station.name,
      address: station.address,
      state: station.state,
      city: station.city,
      latitude: String(station.latitude),
      longitude: String(station.longitude),
      googlePlaceId: station.googlePlaceId,
      logisticsName: station.logisticsName,
      logisticsPhone: station.logisticsPhone,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const fillFromPlace = async (suggestion: PlaceSuggestion, search: PlacesSearch) => {
    const place = await search.details(suggestion);
    const state = matchRateState(place.region, rateStates);
    setRegionHint(
      state || !place.region ? "" : `Google puts this in ${place.region}, which has no delivery fee yet. Add one on the Shipping page first.`,
    );
    setForm((prev) => ({
      ...prev,
      name: place.name,
      address: place.address,
      city: place.city || prev.city,
      state: state || prev.state,
      latitude: place.latitude.toFixed(6),
      longitude: place.longitude.toFixed(6),
      googlePlaceId: place.googlePlaceId,
    }));
    setFields({});
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const latitude = Number(form.latitude);
    const longitude = Number(form.longitude);
    const input: PickupStationInput = {
      name: form.name,
      address: form.address,
      state: form.state,
      city: form.city,
      // Empty boxes go as null so the server's message ("Choose the place on the map") shows.
      latitude: form.latitude.trim() && Number.isFinite(latitude) ? latitude : (null as unknown as number),
      longitude: form.longitude.trim() && Number.isFinite(longitude) ? longitude : (null as unknown as number),
      googlePlaceId: form.googlePlaceId,
      logisticsName: form.logisticsName,
      logisticsPhone: form.logisticsPhone,
    };
    try {
      setSaving(true);
      if (editing) {
        await pickupStationsAPI.update(editing.id, input);
        toast.success("Pickup station updated");
      } else {
        await pickupStationsAPI.create(input);
        toast.success("Pickup station added");
      }
      reset();
      await load();
    } catch (err) {
      const { message, fields: serverFields } = errorOf(err);
      setFields(serverFields);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (station: PickupStation) => {
    try {
      setToggling(station.id);
      await pickupStationsAPI.update(station.id, { isActive: !station.isActive });
      toast.success(station.isActive ? "Station deactivated: shoppers can no longer choose it" : "Station reactivated");
      await load();
    } catch (err) {
      const { message, fields: serverFields } = errorOf(err);
      toast.error(serverFields.state || message);
    } finally {
      setToggling(null);
    }
  };

  return (
    <div className="p-4 lg:p-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pickup stations</h1>
          <p className="text-sm text-gray-500">Parks where shoppers collect their orders. The delivery fee is the state's rate on the Shipping page.</p>
        </div>
        <button
          onClick={() => void load()}
          className="flex items-center gap-2 px-3 py-2 border border-gray-200 rounded-lg hover:bg-gray-50"
          disabled={loading}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {!loading && rateStates.length === 0 && (
        <div className="mb-6 rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800">
          No state has an active delivery fee yet. Add one on the Shipping page before adding stations.
        </div>
      )}

      <form onSubmit={save} className="bg-white rounded-lg shadow-sm p-6 mb-6 space-y-4" noValidate>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">{editing ? `Edit ${editing.name}` : "Add a station"}</h2>
          {editing && (
            <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
              <X className="w-4 h-4" /> Cancel editing
            </button>
          )}
        </div>

        {placesSearchAvailable ? (
          <PlaceSearchBox onPick={fillFromPlace} />
        ) : (
          <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600">
            Google search is off (no Maps key is set), so type the address and the coordinates. You can copy the coordinates
            from Google Maps by right-clicking the spot.
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Station name" error={fields.name}>
            <input value={form.name} onChange={set("name")} className={inputClass(fields.name)} maxLength={120} />
          </Field>
          <Field label="Address" error={fields.address}>
            <input value={form.address} onChange={set("address")} className={inputClass(fields.address)} maxLength={300} />
          </Field>
          <Field label="State" error={fields.state} hint={regionHint || "Only states with an active delivery fee are listed."}>
            <select value={form.state} onChange={set("state")} className={`${inputClass(fields.state)} bg-white`}>
              <option value="">Select state</option>
              {/* Keep an edited station's state listed even if its rate has since been switched off. */}
              {[...new Set([...rateStates, ...(form.state ? [form.state] : [])])].map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </select>
          </Field>
          <Field label="City or town" error={fields.city}>
            <input value={form.city} onChange={set("city")} className={inputClass(fields.city)} maxLength={80} />
          </Field>
          <Field label="Latitude" error={fields.latitude}>
            <input value={form.latitude} onChange={set("latitude")} inputMode="decimal" className={inputClass(fields.latitude)} />
          </Field>
          <Field label="Longitude" error={fields.longitude}>
            <input value={form.longitude} onChange={set("longitude")} inputMode="decimal" className={inputClass(fields.longitude)} />
          </Field>
          <Field label="Logistics company" error={fields.logisticsName}>
            <input value={form.logisticsName} onChange={set("logisticsName")} className={inputClass(fields.logisticsName)} maxLength={120} />
          </Field>
          <Field label="Logistics phone" error={fields.logisticsPhone} hint="Nigerian mobile, e.g. 0803 123 4567">
            <input value={form.logisticsPhone} onChange={set("logisticsPhone")} inputMode="tel" className={inputClass(fields.logisticsPhone)} />
          </Field>
        </div>

        {fields.googlePlaceId && <p className="text-sm text-red-600">{fields.googlePlaceId}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-gray-900 text-white hover:bg-black disabled:opacity-60">
            {saving ? "Saving..." : editing ? "Save changes" : "Add station"}
          </button>
          {form.latitude && form.longitude && Number.isFinite(Number(form.latitude)) && Number.isFinite(Number(form.longitude)) && (
            <a
              href={googleMapsLink(Number(form.latitude), Number(form.longitude), form.googlePlaceId)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900"
            >
              <MapPin className="w-4 h-4" /> Check the spot on Google Maps <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </form>

      <div className="bg-white rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr className="text-gray-500 text-left text-sm">
                <th className="py-3 px-4 font-medium">Station</th>
                <th className="py-3 px-4 font-medium">State / city</th>
                <th className="py-3 px-4 font-medium">Logistics</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && stations.length === 0 && (
                <tr>
                  <td className="py-6 px-4 text-gray-500" colSpan={5}>Loading...</td>
                </tr>
              )}
              {!loading && stations.length === 0 && (
                <tr>
                  <td className="py-6 px-4 text-gray-500" colSpan={5}>No pickup stations yet</td>
                </tr>
              )}
              {stations.map((station) => (
                <tr key={station.id} className={`border-b last:border-0 align-top ${station.isActive ? "" : "bg-gray-50 text-gray-500"}`}>
                  <td className="py-4 px-4">
                    <span className="block font-medium text-gray-900">{station.name}</span>
                    <span className="block text-sm text-gray-500">{station.address}</span>
                  </td>
                  <td className="py-4 px-4 text-sm">
                    <span className="block">{station.state}</span>
                    <span className="block text-gray-500">{station.city}</span>
                  </td>
                  <td className="py-4 px-4 text-sm">
                    <span className="block">{station.logisticsName}</span>
                    <span className="block text-gray-500">{station.logisticsPhone}</span>
                  </td>
                  <td className="py-4 px-4 text-sm">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        station.isActive ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-700"
                      }`}
                    >
                      {station.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="py-4 px-4">
                    <div className="flex items-center justify-end gap-1">
                      <a
                        href={googleMapsLink(station.latitude, station.longitude, station.googlePlaceId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 hover:bg-gray-100 rounded-lg"
                        title="Open in Google Maps"
                        aria-label={`Open ${station.name} in Google Maps`}
                      >
                        <MapPin className="w-4 h-4 text-gray-600" />
                      </a>
                      <button
                        onClick={() => startEdit(station)}
                        className="p-2 hover:bg-gray-100 rounded-lg"
                        title="Edit"
                        aria-label={`Edit ${station.name}`}
                      >
                        <Pencil className="w-4 h-4 text-gray-600" />
                      </button>
                      <button
                        onClick={() => void toggle(station)}
                        disabled={toggling === station.id}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-sm hover:bg-gray-100 rounded-lg disabled:opacity-60"
                      >
                        <Power className={`w-4 h-4 ${station.isActive ? "text-red-600" : "text-green-700"}`} />
                        {station.isActive ? "Deactivate" : "Reactivate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
