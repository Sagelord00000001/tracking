const EARTH_RADIUS_METERS = 6371000;
const RECENT_PLACES_STORAGE_KEY = "gps_sim_recent_places_v1";
const MAX_RECENT_PLACES = 6;

function toLatLngTuple(point) {
  if (Array.isArray(point)) {
    return [Number(point[0]), Number(point[1])];
  }
  return [Number(point?.lat), Number(point?.lng)];
}

/**
 * Parse a coordinate string like "6.5244, 3.3792" or "6.5244 3.3792".
 */
export function parseCoordinates(input) {
  if (typeof input !== "string") return null;
  const cleaned = input.trim().replace(/^@/, "");
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;

  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

  return { lat, lng };
}

export function formatCoordinates(point, digits = 5) {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) {
    return "";
  }
  return `${point.lat.toFixed(digits)}, ${point.lng.toFixed(digits)}`;
}

/**
 * Haversine distance between two points ({lat, lng} or [lat, lng]) in meters.
 */
export function haversineMeters(a, b) {
  const [lat1, lng1] = toLatLngTuple(a);
  const [lat2, lng2] = toLatLngTuple(b);

  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);

  const h =
    sinLat * sinLat +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinLng * sinLng;

  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Compute initial bearing (degrees clockwise from North) between two [lat, lng] or {lat, lng} points.
 */
export function calculateBearing(from, to) {
  const [lat1Deg, lng1Deg] = toLatLngTuple(from);
  const [lat2Deg, lng2Deg] = toLatLngTuple(to);
  const toRad = (d) => (d * Math.PI) / 180;
  const toDeg = (r) => (r * 180) / Math.PI;

  const lat1 = toRad(lat1Deg);
  const lat2 = toRad(lat2Deg);
  const dLng = toRad(lng2Deg - lng1Deg);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Build a smooth great-circle (geodesic) arc between two points for flight simulation.
 */
export function buildGreatCircleRoute(start, end, numSegments = 200) {
  const [lat1Deg, lng1Deg] = toLatLngTuple(start);
  const [lat2Deg, lng2Deg] = toLatLngTuple(end);

  const distanceMeters = haversineMeters(start, end);
  if (distanceMeters < 1) {
    return {
      coordinates: [
        [lat1Deg, lng1Deg],
        [lat2Deg, lng2Deg],
      ],
      distanceMeters,
    };
  }

  const toRad = (d) => (d * Math.PI) / 180;
  const toDeg = (r) => (r * 180) / Math.PI;

  const lat1 = toRad(lat1Deg);
  const lng1 = toRad(lng1Deg);
  const lat2 = toRad(lat2Deg);
  const lng2 = toRad(lng2Deg);

  const angularDist = distanceMeters / EARTH_RADIUS_METERS;
  const sinTotal = Math.sin(angularDist);

  const coordinates = [];
  for (let i = 0; i <= numSegments; i += 1) {
    const f = i / numSegments;
    const a = sinTotal > 1e-9 ? Math.sin((1 - f) * angularDist) / sinTotal : 1 - f;
    const b = sinTotal > 1e-9 ? Math.sin(f * angularDist) / sinTotal : f;

    const x =
      a * Math.cos(lat1) * Math.cos(lng1) + b * Math.cos(lat2) * Math.cos(lng2);
    const y =
      a * Math.cos(lat1) * Math.sin(lng1) + b * Math.cos(lat2) * Math.sin(lng2);
    const z = a * Math.sin(lat1) + b * Math.sin(lat2);

    const lat = Math.atan2(z, Math.sqrt(x * x + y * y));
    const lng = Math.atan2(y, x);
    coordinates.push([toDeg(lat), toDeg(lng)]);
  }

  return { coordinates, distanceMeters };
}

/**
 * Compute cumulative distances (in meters) along a [lat, lng][] polyline.
 */
export function buildCumulativeDistances(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length === 0) return [];
  const cumulative = [0];
  for (let i = 1; i < coordinates.length; i += 1) {
    cumulative.push(
      cumulative[i - 1] + haversineMeters(coordinates[i - 1], coordinates[i])
    );
  }
  return cumulative;
}

/**
 * Interpolate exact [lat, lng] position and nearest vertex index at a given distance along a route.
 */
export function getPositionAtDistance(coordinates, cumulative, targetMeters) {
  if (!coordinates?.length) return { position: null, index: 0 };
  if (coordinates.length === 1 || targetMeters <= 0) {
    return { position: coordinates[0], index: 0 };
  }

  const total = cumulative[cumulative.length - 1];
  if (targetMeters >= total) {
    return {
      position: coordinates[coordinates.length - 1],
      index: coordinates.length - 1,
    };
  }

  let low = 0;
  let high = cumulative.length - 1;
  while (low < high - 1) {
    const mid = Math.floor((low + high) / 2);
    if (cumulative[mid] <= targetMeters) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const segStartDist = cumulative[low];
  const segEndDist = cumulative[low + 1];
  const segLen = segEndDist - segStartDist;
  const ratio = segLen > 0 ? (targetMeters - segStartDist) / segLen : 0;

  const [lat1, lng1] = coordinates[low];
  const [lat2, lng2] = coordinates[low + 1];

  return {
    position: [lat1 + (lat2 - lat1) * ratio, lng1 + (lng2 - lng1) * ratio],
    index: low,
  };
}

export function formatDistance(meters) {
  if (!Number.isFinite(meters) || meters < 0) return "—";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${Math.max(1, mins)} min`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

/**
 * Search addresses/places via OpenStreetMap Nominatim.
 */
export async function searchPlaces(query, signal) {
  const trimmed = query?.trim();
  if (!trimmed || trimmed.length < 2) return [];

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", trimmed);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "5");
  url.searchParams.set("addressdetails", "1");

  const res = await fetch(url.toString(), {
    signal,
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return [];

  const results = await res.json();
  return (results || []).map((item) => ({
    lat: Number(item.lat),
    lng: Number(item.lon),
    label: item.display_name,
    shortLabel: item.name || item.display_name?.split(",")[0] || "Selected Place",
  }));
}

/**
 * Reverse geocode a lat/lng coordinate to a short readable label.
 */
export async function reverseGeocode(lat, lng, signal) {
  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lng));
    url.searchParams.set("format", "jsonv2");

    const res = await fetch(url.toString(), {
      signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;

    const data = await res.json();
    if (!data?.display_name) return null;
    const parts = data.display_name.split(",").map((p) => p.trim());
    return parts.slice(0, 2).join(", ");
  } catch {
    return null;
  }
}

export function loadRecentPlaces() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_PLACES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecentPlace(place) {
  if (typeof window === "undefined" || !place) return [];
  if (!Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return [];

  const entry = {
    lat: Number(place.lat.toFixed(5)),
    lng: Number(place.lng.toFixed(5)),
    label: place.label || formatCoordinates(place, 4),
    savedAt: Date.now(),
  };

  try {
    const existing = loadRecentPlaces().filter(
      (item) =>
        Math.abs(item.lat - entry.lat) > 0.0005 ||
        Math.abs(item.lng - entry.lng) > 0.0005
    );
    const updated = [entry, ...existing].slice(0, MAX_RECENT_PLACES);
    window.localStorage.setItem(
      RECENT_PLACES_STORAGE_KEY,
      JSON.stringify(updated)
    );
    return updated;
  } catch {
    return [];
  }
}
