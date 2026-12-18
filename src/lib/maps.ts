export interface ShopLocationInput {
  shopName?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  mapUrl?: string | null;
}

export interface ResolvedShopMapLinks {
  hasExactPin: boolean;
  hasLocation: boolean;
  queryLabel: string;
  embedUrl: string | null;
  externalUrl: string | null;
  directionsUrl: string | null;
}

const ALLOWED_MAP_HOSTS = new Set([
  "maps.google.com",
  "www.google.com",
  "google.com",
  "maps.app.goo.gl",
  "goo.gl",
]);

export function isValidCoordinates(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Validates that a user-provided map URL uses https:// and points to a trusted Google Maps host.
 */
export function isSafeGoogleMapsUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (!ALLOWED_MAP_HOSTS.has(host)) return false;
    if ((host === "www.google.com" || host === "google.com") && !url.pathname.startsWith("/maps")) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Extracts latitude and longitude from raw "lat, lng" pairs or Google Maps share/pin URLs.
 */
export function parseGoogleMapsCoordinates(
  input: string
): { latitude: number; longitude: number } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const patterns = [
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|ll|destination|query)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/,
  ];

  for (const re of patterns) {
    const match = trimmed.match(re);
    if (!match) continue;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (isValidCoordinates(lat, lng)) {
      return {
        latitude: Math.round(lat * 1_000_000) / 1_000_000,
        longitude: Math.round(lng * 1_000_000) / 1_000_000,
      };
    }
  }

  return null;
}

/**
 * Builds embed and external Google Maps / Directions URLs for a shop's exact coordinates or address.
 */
export function buildShopMapLinks(input: ShopLocationInput): ResolvedShopMapLinks {
  const lat = input.latitude ?? null;
  const lng = input.longitude ?? null;
  const address = (input.address || "").trim();
  const safeCustomUrl =
    input.mapUrl && isSafeGoogleMapsUrl(input.mapUrl) ? input.mapUrl.trim() : null;

  if (isValidCoordinates(lat, lng)) {
    const coordStr = `${lat},${lng}`;
    return {
      hasExactPin: true,
      hasLocation: true,
      queryLabel: coordStr,
      embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(coordStr)}&z=16&output=embed`,
      externalUrl: safeCustomUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordStr)}`,
      directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(coordStr)}`,
    };
  }

  if (address) {
    const query = input.shopName ? `${input.shopName}, ${address}` : address;
    return {
      hasExactPin: false,
      hasLocation: true,
      queryLabel: address,
      embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=15&output=embed`,
      externalUrl:
        safeCustomUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
      directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`,
    };
  }

  if (safeCustomUrl) {
    const parsed = parseGoogleMapsCoordinates(safeCustomUrl);
    if (parsed) {
      return buildShopMapLinks({ ...input, latitude: parsed.latitude, longitude: parsed.longitude });
    }
    return {
      hasExactPin: false,
      hasLocation: true,
      queryLabel: input.shopName || "Shop Location",
      embedUrl: null,
      externalUrl: safeCustomUrl,
      directionsUrl: safeCustomUrl,
    };
  }

  return {
    hasExactPin: false,
    hasLocation: false,
    queryLabel: "",
    embedUrl: null,
    externalUrl: null,
    directionsUrl: null,
  };
}
