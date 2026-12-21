// Google Places search for the pickup stations page. Loads the Maps JavaScript API only when the
// page asks for it (never on other pages), with the browser key from VITE_GOOGLE_MAPS_API_KEY.
// Uses the Places "Autocomplete Data" API: suggestions as the admin types, then the chosen
// place's name, address, coordinates and address parts. Typed here (only what we use) rather
// than adding @types/google.maps.

const KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || "";

/** False when no key is configured: the page then asks for the address and coordinates by hand. */
export const placesSearchAvailable = KEY.length > 0;

type LatLng = { lat: () => number; lng: () => number };
type AddressComponent = { longText: string | null; shortText: string | null; types: string[] };
type Place = {
  id: string;
  displayName?: string | null;
  formattedAddress?: string | null;
  location?: LatLng | null;
  addressComponents?: AddressComponent[] | null;
  fetchFields: (options: { fields: string[] }) => Promise<unknown>;
};
type FormattableText = { text: string; toString: () => string };
type PlacePrediction = {
  placeId: string;
  text: FormattableText;
  mainText?: FormattableText | null;
  secondaryText?: FormattableText | null;
  toPlace: () => Place;
};
type PlacesLibrary = {
  AutocompleteSessionToken: new () => object;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (request: Record<string, unknown>) => Promise<{ suggestions: { placePrediction: PlacePrediction | null }[] }>;
  };
};
type MapsWindow = Window & {
  google?: { maps?: { importLibrary?: (name: string) => Promise<unknown> } };
  gm_authFailure?: () => void;
  [callback: string]: unknown;
};

const w = window as unknown as MapsWindow;
let loading: Promise<void> | null = null;
let keyRejected = false;

const loadMaps = () => {
  if (w.google?.maps?.importLibrary) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const callback = "__enewaMapsReady";
    w[callback] = () => {
      delete w[callback];
      resolve();
    };
    // Google calls this when the key is refused (wrong key, or this domain isn't allowed).
    w.gm_authFailure = () => {
      keyRejected = true;
    };
    const params = new URLSearchParams({ key: KEY, v: "weekly", loading: "async", callback, language: "en", region: "NG" });
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.onerror = () => {
      loading = null;
      reject(new Error("Google Maps couldn't load."));
    };
    document.head.appendChild(script);
  });
  return loading;
};

export type PlaceSuggestion = { placeId: string; main: string; secondary: string; prediction: PlacePrediction };

export type PlaceDetails = {
  googlePlaceId: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  city: string;
  /** Administrative area (the state) as Google names it, e.g. "Lagos" or "Federal Capital Territory". */
  region: string;
};

const component = (parts: AddressComponent[], ...types: string[]) => {
  for (const type of types) {
    const found = parts.find((part) => part.types.includes(type));
    if (found?.longText) return found.longText;
  }
  return "";
};

/**
 * A search session: suggestions for what the admin types (Nigeria only), then the details of the
 * chosen one. Google bills a session as one search, so a new one starts after each choice.
 */
export const createPlacesSearch = async () => {
  if (!placesSearchAvailable) throw new Error("No Google Maps key is set.");
  await loadMaps();
  const places = (await w.google!.maps!.importLibrary!("places")) as PlacesLibrary;
  let token = new places.AutocompleteSessionToken();

  const failIfRejected = () => {
    if (keyRejected) throw new Error("Google refused the Maps key for this site.");
  };

  return {
    suggest: async (input: string): Promise<PlaceSuggestion[]> => {
      failIfRejected();
      const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input,
        sessionToken: token,
        includedRegionCodes: ["ng"],
        language: "en",
        region: "ng",
      });
      return suggestions
        .map((s) => s.placePrediction)
        .filter((p): p is PlacePrediction => Boolean(p))
        .map((p) => ({
          placeId: p.placeId,
          main: (p.mainText ?? p.text).toString(),
          secondary: p.secondaryText?.toString() ?? "",
          prediction: p,
        }));
    },
    details: async (suggestion: PlaceSuggestion): Promise<PlaceDetails> => {
      failIfRejected();
      const place = suggestion.prediction.toPlace();
      await place.fetchFields({ fields: ["id", "displayName", "formattedAddress", "location", "addressComponents"] });
      token = new places.AutocompleteSessionToken();
      if (!place.location) throw new Error("Google has no location for that place.");
      const parts = place.addressComponents ?? [];
      return {
        googlePlaceId: place.id,
        name: place.displayName ?? suggestion.main,
        address: place.formattedAddress ?? "",
        latitude: place.location.lat(),
        longitude: place.location.lng(),
        city: component(parts, "locality", "sublocality", "administrative_area_level_2"),
        region: component(parts, "administrative_area_level_1"),
      };
    },
  };
};

export type PlacesSearch = Awaited<ReturnType<typeof createPlacesSearch>>;

/** Opens the spot in Google Maps (a link, no key needed), so the admin can check it. */
export const googleMapsLink = (latitude: number, longitude: number, placeId?: string | null) => {
  const params = new URLSearchParams({ api: "1", query: `${latitude},${longitude}` });
  if (placeId) params.set("query_place_id", placeId);
  return `https://www.google.com/maps/search/?${params}`;
};
