import { buildGreatCircleRoute } from "@/utils/locationUtils";

export async function getRoute(start, end, options = {}) {
  // Support legacy 3rd arg (AbortSignal) or options object { mode, signal }
  const isSignal =
    options && typeof options.aborted === "boolean" && !("mode" in options);
  const mode = isSignal ? "drive" : options?.mode || "drive";
  const signal = isSignal ? options : options?.signal;

  if (mode === "flight") {
    const { coordinates, distanceMeters } = buildGreatCircleRoute(start, end);
    return {
      coordinates,
      distanceMeters,
      durationSeconds: distanceMeters / ((850 * 1000) / 3600),
      mode: "flight",
    };
  }

  const response = await fetch("/api/route", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ start, end }),
    signal,
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(payload?.error || "Failed to fetch route");
    error.code = payload?.code || null;
    error.suggestFlight = Boolean(payload?.suggestFlight);
    throw error;
  }

  const feature = payload?.features?.[0];
  const rawCoordinates = feature?.geometry?.coordinates;
  if (!Array.isArray(rawCoordinates) || rawCoordinates.length < 2) {
    const error = new Error("No drivable route found between these locations.");
    error.suggestFlight = true;
    throw error;
  }

  const coordinates = rawCoordinates.map(([lng, lat]) => [lat, lng]);
  const summary = feature?.properties?.summary || {};

  return {
    coordinates,
    distanceMeters: summary.distance ?? null,
    durationSeconds: summary.duration ?? null,
    mode: "drive",
    raw: payload,
  };
}
