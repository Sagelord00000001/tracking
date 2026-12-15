"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ref, set } from "firebase/database";
import { v4 as uuidv4 } from "uuid";
import {
  ArrowUpDown,
  Car,
  Clock,
  Navigation,
  Plane,
  Play,
  Route,
  Settings2,
  Shield,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import LocationInputCard from "@/components/LocationInputCard";
import { db } from "@/lib/firebase";
import { getRoute } from "@/utils/routeService";
import {
  formatCoordinates,
  formatDistance,
  formatDuration,
  loadRecentPlaces,
  reverseGeocode,
  saveRecentPlace,
} from "@/utils/locationUtils";

const MapPicker = dynamic(() => import("@/components/MapPicker"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-slate-900 text-sm text-slate-400">
      Loading map...
    </div>
  ),
});

const DRIVE_SPEED_PRESETS = [
  { label: "Walk", value: 6 },
  { label: "Cycle", value: 20 },
  { label: "City", value: 40 },
  { label: "Highway", value: 80 },
];

const FLIGHT_SPEED_PRESETS = [
  { label: "Heli", value: 220 },
  { label: "Prop", value: 450 },
  { label: "Jet", value: 850 },
  { label: "Fast", value: 1000 },
];

export default function Home() {
  const router = useRouter();
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(null);
  const [activeField, setActiveField] = useState("start");
  const [travelMode, setTravelMode] = useState("drive");
  const [speedKmh, setSpeedKmh] = useState(40);
  const [focusPoint, setFocusPoint] = useState(null);

  const [previewRoute, setPreviewRoute] = useState(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [suggestFlightSwitch, setSuggestFlightSwitch] = useState(false);
  const [recentPlaces, setRecentPlaces] = useState([]);

  const focusNonceRef = useRef(0);

  useEffect(() => {
    setRecentPlaces(loadRecentPlaces());
  }, []);

  const triggerFocus = useCallback((point) => {
    if (!point) return;
    focusNonceRef.current += 1;
    setFocusPoint({ ...point, nonce: focusNonceRef.current });
  }, []);

  const assignPoint = useCallback(
    async (field, point, { focus = false, resolveLabel = false } = {}) => {
      setErrorMsg("");
      const setter = field === "start" ? setStart : setEnd;
      setter(point);
      if (focus) triggerFocus(point);

      if (resolveLabel && !point.label) {
        const label = await reverseGeocode(point.lat, point.lng);
        if (label) {
          setter((prev) =>
            prev &&
            Math.abs(prev.lat - point.lat) < 0.0001 &&
            Math.abs(prev.lng - point.lng) < 0.0001
              ? { ...prev, label }
              : prev
          );
        }
      }
    },
    [triggerFocus]
  );

  // Handle click on map or GeoSearch result
  const handleMapPick = useCallback(
    (loc, meta = {}) => {
      const target = activeField;
      assignPoint(target, loc, {
        focus: Boolean(meta.fromSearch),
        resolveLabel: !loc.label,
      });

      // Auto-advance to Destination after picking Start when Destination is still empty
      if (target === "start" && !end) {
        setActiveField("end");
      } else if (target === "end" && !start) {
        setActiveField("start");
      }
    },
    [activeField, assignPoint, end, start]
  );

  const handleDragPoint = useCallback(
    (field, coords) => {
      assignPoint(field, { ...coords, label: null }, { resolveLabel: true });
    },
    [assignPoint]
  );

  const handleUseMyLocation = useCallback(
    (targetField) => {
      const field = targetField || activeField;
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        setErrorMsg("Geolocation is not supported by your browser.");
        return;
      }

      setIsLocating(true);
      setErrorMsg("");
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          setIsLocating(false);
          assignPoint(field, coords, { focus: true, resolveLabel: true });
          if (field === "start" && !end) {
            setActiveField("end");
          }
        },
        (err) => {
          setIsLocating(false);
          setErrorMsg(
            err?.message || "Unable to access your current GPS location."
          );
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    },
    [activeField, assignPoint, end]
  );

  const handleSwap = () => {
    setStart(end);
    setEnd(start);
    setErrorMsg("");
  };

  const handleClearAll = () => {
    setStart(null);
    setEnd(null);
    setPreviewRoute(null);
    setActiveField("start");
    setErrorMsg("");
  };

  const handleModeChange = (nextMode) => {
    setTravelMode(nextMode);
    setErrorMsg("");
    setSuggestFlightSwitch(false);
    if (nextMode === "flight" && speedKmh < 150) {
      setSpeedKmh(850);
    } else if (nextMode === "drive" && speedKmh > 150) {
      setSpeedKmh(40);
    }
  };

  // Auto-fetch preview route whenever both start & end or travelMode change
  useEffect(() => {
    if (!start || !end) {
      setPreviewRoute(null);
      setSuggestFlightSwitch(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsLoadingRoute(true);
      setErrorMsg("");
      setSuggestFlightSwitch(false);
      try {
        const route = await getRoute(start, end, {
          mode: travelMode,
          signal: controller.signal,
        });
        setPreviewRoute(route);
      } catch (err) {
        if (err?.name !== "AbortError") {
          setPreviewRoute(null);
          setErrorMsg(err?.message || "Could not calculate route.");
          setSuggestFlightSwitch(Boolean(err?.suggestFlight));
        }
      } finally {
        setIsLoadingRoute(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [start, end, travelMode]);

  const handleStartSimulation = async () => {
    if (!start || !end) {
      setErrorMsg("Please mark both a Start and Destination location.");
      return;
    }

    const numericSpeed = Math.max(1, Math.min(2000, Number(speedKmh) || 40));

    setIsStarting(true);
    setErrorMsg("");
    try {
      const route =
        previewRoute || (await getRoute(start, end, { mode: travelMode }));
      const simId = uuidv4();
      const startLabel = start.label || formatCoordinates(start, 4);
      const endLabel = end.label || formatCoordinates(end, 4);

      saveRecentPlace({ ...start, label: startLabel });
      const updatedRecent = saveRecentPlace({ ...end, label: endLabel });
      setRecentPlaces(updatedRecent);

      await set(ref(db, `simulations/${simId}`), {
        coordinates: route.coordinates,
        currentIndex: 0,
        distanceMeters: 0,
        totalDistanceMeters: route.distanceMeters ?? null,
        speedKmh: numericSpeed,
        travelMode,
        startLabel,
        endLabel,
        isPaused: false,
        createdAt: Date.now(),
      });

      router.push(`/track/${simId}`);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to start simulation.");
      setSuggestFlightSwitch(Boolean(err?.suggestFlight));
      setIsStarting(false);
    }
  };

  const estimatedSimSeconds =
    previewRoute?.distanceMeters && speedKmh > 0
      ? previewRoute.distanceMeters / ((speedKmh * 1000) / 3600)
      : null;

  return (
    <main className="flex min-h-dvh w-screen flex-col bg-slate-950 text-white md:h-dvh md:flex-row md:overflow-hidden">
      {/* Interactive Map */}
      <div className="relative h-[45dvh] min-h-[280px] flex-1 md:h-full">
        <MapPicker
          start={start}
          end={end}
          activeField={activeField}
          onActiveFieldChange={setActiveField}
          onPickPoint={handleMapPick}
          onDragPoint={handleDragPoint}
          routeCoordinates={previewRoute?.coordinates || []}
          travelMode={travelMode}
          focusPoint={focusPoint}
          onLocateMe={() => handleUseMyLocation(activeField)}
          isLocating={isLocating}
        />
      </div>

      {/* Control Sidebar */}
      <aside className="flex w-full flex-col justify-between border-t border-slate-800 bg-slate-900 p-5 md:h-full md:w-[440px] md:overflow-y-auto md:border-l md:border-t-0 md:p-6">
        <div className="space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Navigation className="h-5 w-5 text-sky-400" />
                <h1 className="text-xl font-bold tracking-tight text-white">
                  GPS Route Simulator
                </h1>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Click the map, search an address, or paste coordinates to mark points.
              </p>
            </div>

            <Link
              href="/admin"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
            >
              <Shield className="h-3.5 w-3.5 text-sky-400" />
              Admin
            </Link>
          </div>

          {/* Travel Mode Switcher (Drive vs Flight) */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 p-1">
            <button
              type="button"
              onClick={() => handleModeChange("drive")}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                travelMode === "drive"
                  ? "bg-sky-600 text-white shadow"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Car className="h-4 w-4" />
              Drive (Roads)
            </button>
            <button
              type="button"
              onClick={() => handleModeChange("flight")}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                travelMode === "flight"
                  ? "bg-indigo-600 text-white shadow"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Plane className="h-4 w-4" />
              Flight / Air (Any Distance)
            </button>
          </div>

          {/* Start & Destination Location Cards */}
          <div className="space-y-2.5">
            <LocationInputCard
              field="start"
              title="Start Location"
              badge="A"
              badgeClassName="bg-emerald-600"
              placeholder="Search place, paste lat, lng, or click map"
              value={start}
              isActive={activeField === "start"}
              onActivate={() => setActiveField("start")}
              onSelectLocation={(loc) => {
                assignPoint("start", loc, { focus: true });
                if (!end) setActiveField("end");
              }}
              onClear={() => {
                setStart(null);
                setActiveField("start");
              }}
              onLocateMe={handleUseMyLocation}
              isLocating={isLocating && activeField === "start"}
            />

            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                onClick={handleSwap}
                disabled={!start && !end}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-sky-400" />
                Swap Start &amp; Destination
              </button>

              {(start || end) && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 transition hover:bg-slate-800 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All
                </button>
              )}
            </div>

            <LocationInputCard
              field="end"
              title="Destination"
              badge="B"
              badgeClassName="bg-rose-600"
              placeholder="Search destination, paste lat, lng, or click map"
              value={end}
              isActive={activeField === "end"}
              onActivate={() => setActiveField("end")}
              onSelectLocation={(loc) => assignPoint("end", loc, { focus: true })}
              onClear={() => {
                setEnd(null);
                setActiveField("end");
              }}
              onLocateMe={handleUseMyLocation}
              isLocating={isLocating && activeField === "end"}
            />
          </div>

          {/* Quick Recent Places */}
          {recentPlaces.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                <Clock className="h-3 w-3" />
                <span>
                  Quick fill ({activeField === "start" ? "Start A" : "Destination B"})
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recentPlaces.map((place, idx) => (
                  <button
                    key={`${place.lat}-${place.lng}-${idx}`}
                    type="button"
                    onClick={() => {
                      assignPoint(activeField, place, { focus: true });
                      if (activeField === "start" && !end) {
                        setActiveField("end");
                      }
                    }}
                    className="max-w-[190px] truncate rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs text-slate-200 transition hover:border-sky-500 hover:text-white cursor-pointer"
                    title={`${place.label} (${place.lat}, ${place.lng})`}
                  >
                    {place.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Speed Control */}
          <div className="rounded-xl border border-slate-800 bg-slate-800/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="speed-input"
                className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-300"
              >
                <Settings2 className="h-3.5 w-3.5 text-sky-400" />
                Simulation Speed
              </label>
              <span className="text-xs font-mono text-sky-300">
                {speedKmh} km/h
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="speed-input"
                type="number"
                min={1}
                max={2000}
                value={speedKmh}
                onChange={(e) => setSpeedKmh(Number(e.target.value) || 1)}
                className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white focus:border-sky-500 focus:outline-none"
              />
              <div className="flex flex-1 flex-wrap gap-1.5">
                {(travelMode === "flight"
                  ? FLIGHT_SPEED_PRESETS
                  : DRIVE_SPEED_PRESETS
                ).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setSpeedKmh(preset.value)}
                    className={`rounded-md px-2 py-1 text-xs font-medium transition cursor-pointer ${
                      speedKmh === preset.value
                        ? "bg-sky-600 text-white"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Route Preview Summary */}
          {(isLoadingRoute || previewRoute) && (
            <div className="rounded-xl border border-slate-700/80 bg-slate-800/60 p-3 text-xs">
              {isLoadingRoute ? (
                <p className="text-slate-300">Calculating route...</p>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-200">
                    {travelMode === "flight" ? (
                      <Plane className="h-4 w-4 text-indigo-400" />
                    ) : (
                      <Route className="h-4 w-4 text-sky-400" />
                    )}
                    <span>
                      {travelMode === "flight" ? "Air Distance:" : "Distance:"}{" "}
                      <strong>{formatDistance(previewRoute.distanceMeters)}</strong>
                    </span>
                  </div>
                  <div className="text-slate-300">
                    Sim ETA:{" "}
                    <strong className="text-sky-300">
                      {formatDuration(estimatedSimSeconds)}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="space-y-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-300">
              <p>{errorMsg}</p>
              {suggestFlightSwitch && travelMode !== "flight" && (
                <button
                  type="button"
                  onClick={() => handleModeChange("flight")}
                  className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 cursor-pointer"
                >
                  <Plane className="h-3.5 w-3.5" />
                  Switch to Flight Mode
                </button>
              )}
            </div>
          )}
        </div>

        {/* Start Button */}
        <div className="mt-5 pt-3 border-t border-slate-800">
          <Button
            type="button"
            disabled={!start || !end || isStarting || isLoadingRoute}
            onClick={handleStartSimulation}
            className="w-full bg-sky-600 py-5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50 cursor-pointer"
          >
            <Play className="h-4 w-4" />
            {isStarting ? "Starting Simulation..." : "Start Simulation"}
          </Button>
        </div>
      </aside>
    </main>
  );
}
