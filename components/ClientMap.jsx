"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  Popup,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { ref, onValue, update } from "firebase/database";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Crosshair,
  Layers,
  Maximize2,
  Navigation,
  Plane,
  Radio,
} from "lucide-react";
import { db } from "@/lib/firebase";
import {
  buildCumulativeDistances,
  calculateBearing,
  formatDistance,
  formatDuration,
  getPositionAtDistance,
} from "@/utils/locationUtils";

const MAP_LAYERS = {
  map: {
    label: "Map",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
  },
  satellite: {
    label: "Satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
  },
  osm: {
    label: "Detailed",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
  },
};

function createDriveBeaconIcon(bearingDeg = 0) {
  return L.divIcon({
    className: "custom-pin-icon",
    html: `
      <div style="position:relative;width:0;height:0;">
        <div class="gps-beacon-pulse" style="
          position:absolute;
          left:0;top:0;
          width:36px;height:36px;
          border-radius:9999px;
          background:rgba(37,99,235,0.35);
        "></div>
        <div style="
          position:absolute;left:0;top:0;
          transform:translate(-50%,-50%) rotate(${Math.round(bearingDeg)}deg);
          width:36px;height:36px;
          display:flex;align-items:center;justify-content:center;
        ">
          <div style="
            position:absolute;top:1px;
            width:0;height:0;
            border-left:7px solid transparent;
            border-right:7px solid transparent;
            border-bottom:12px solid rgba(37,99,235,0.85);
          "></div>
          <div style="
            width:16px;height:16px;
            border-radius:9999px;
            background:#2563eb;
            border:3px solid #ffffff;
            box-shadow:0 2px 8px rgba(0,0,0,0.4);
          "></div>
        </div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createPlaneBeaconIcon(bearingDeg = 0) {
  return L.divIcon({
    className: "custom-pin-icon",
    html: `
      <div style="position:relative;width:0;height:0;">
        <div class="gps-beacon-pulse" style="
          position:absolute;left:0;top:0;
          width:44px;height:44px;
          border-radius:9999px;
          background:rgba(79,70,229,0.28);
        "></div>
        <div style="
          position:absolute;left:0;top:0;
          transform:translate(-50%,-50%) rotate(${Math.round(bearingDeg)}deg);
          width:36px;height:36px;
          display:flex;align-items:center;justify-content:center;
          filter:drop-shadow(0 3px 8px rgba(0,0,0,0.45));
        ">
          <svg viewBox="0 0 24 24" width="30" height="30" fill="#4f46e5" stroke="#ffffff" stroke-width="1.4">
            <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
          </svg>
        </div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createEndpointIcon(color, innerLabel) {
  return L.divIcon({
    className: "custom-pin-icon",
    html: `
      <div style="
        transform:translate(-50%,-50%);
        width:22px;height:22px;
        border-radius:9999px;
        background:${color};
        border:2.5px solid #ffffff;
        box-shadow:0 2px 8px rgba(0,0,0,0.35);
        color:#ffffff;
        font-size:10px;
        font-weight:700;
        display:flex;align-items:center;justify-content:center;
        font-family:system-ui,sans-serif;
      ">${innerLabel}</div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function formatCompassDirection(deg) {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(((deg % 360) / 45)) % 8];
}

function MapViewportController({
  position,
  follow,
  onUserPan,
  fitTrigger,
  route,
}) {
  const map = useMap();
  const lastFitRef = useRef(0);

  useMapEvents({
    dragstart() {
      onUserPan?.();
    },
  });

  useEffect(() => {
    if (!follow || !position) return;
    map.panTo(position, { animate: true, duration: 0.45 });
  }, [position, follow, map]);

  useEffect(() => {
    if (!fitTrigger || fitTrigger === lastFitRef.current) return;
    lastFitRef.current = fitTrigger;
    if (route && route.length > 1) {
      map.fitBounds(L.latLngBounds(route), { padding: [60, 60], maxZoom: 16 });
    }
  }, [fitTrigger, route, map]);

  return null;
}

export default function ClientMap() {
  const { id } = useParams();
  const [route, setRoute] = useState([]);
  const [currentPos, setCurrentPos] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [speedKmh, setSpeedKmh] = useState(40);
  const [travelMode, setTravelMode] = useState("drive");
  const [bearingDeg, setBearingDeg] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [traveledMeters, setTraveledMeters] = useState(0);
  const [remainingMeters, setRemainingMeters] = useState(0);
  const [labels, setLabels] = useState({ start: "", end: "" });
  const [followTracker, setFollowTracker] = useState(true);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [mapStyle, setMapStyle] = useState("map");
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const [lastUpdatedText, setLastUpdatedText] = useState("Just now");

  const routeRef = useRef([]);
  const cumulativeRef = useRef([]);
  const distanceRef = useRef(0);
  const speedRef = useRef(40);
  const intervalRef = useRef(null);
  const lastDbSyncRef = useRef(0);
  const lastUpdateTsRef = useRef(Date.now());

  const stopTimer = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => {
    const ticker = setInterval(() => {
      const secs = Math.floor((Date.now() - lastUpdateTsRef.current) / 1000);
      if (secs < 3) setLastUpdatedText("Just now");
      else if (secs < 60) setLastUpdatedText(`${secs}s ago`);
      else setLastUpdatedText(`${Math.floor(secs / 60)}m ago`);
    }, 1000);
    return () => clearInterval(ticker);
  }, []);

  useEffect(() => {
    if (!id) return;
    const simRef = ref(db, `simulations/${id}`);

    const syncFromDistance = (coords, cumulative, nextDist) => {
      const totalDist = cumulative[cumulative.length - 1] || 0;
      const { position, index } = getPositionAtDistance(
        coords,
        cumulative,
        nextDist
      );
      const nextIndex = Math.min(coords.length - 1, index + 1);
      if (coords[nextIndex] && position) {
        const distToNext =
          Math.abs(position[0] - coords[nextIndex][0]) +
          Math.abs(position[1] - coords[nextIndex][1]);
        if (distToNext > 1e-7) {
          setBearingDeg(calculateBearing(position, coords[nextIndex]));
        }
      }
      setCurrentPos(position);
      setCurrentIdx(index);
      setTraveledMeters(nextDist);
      setRemainingMeters(Math.max(0, totalDist - nextDist));
      setProgressPct(
        totalDist > 0 ? Math.min(100, (nextDist / totalDist) * 100) : 100
      );
      lastUpdateTsRef.current = Date.now();
      return { index, totalDist };
    };

    const startTimer = () => {
      if (intervalRef.current) return;
      const tickMs = 500;

      intervalRef.current = setInterval(() => {
        const coords = routeRef.current;
        const cumulative = cumulativeRef.current;
        if (!coords.length || !cumulative.length) return;

        const totalDist = cumulative[cumulative.length - 1];
        const stepMeters = ((speedRef.current * 1000) / 3600) * (tickMs / 1000);
        const nextDist = Math.min(totalDist, distanceRef.current + stepMeters);
        distanceRef.current = nextDist;

        const { index } = syncFromDistance(coords, cumulative, nextDist);

        const done = nextDist >= totalDist;
        const now = Date.now();
        if (done || now - lastDbSyncRef.current >= 1000) {
          lastDbSyncRef.current = now;
          update(simRef, {
            currentIndex: index,
            distanceMeters: Number(nextDist.toFixed(1)),
          }).catch(() => {});
        }

        if (done) {
          setIsCompleted(true);
          stopTimer();
        }
      }, tickMs);
    };

    const unsubscribe = onValue(simRef, (snapshot) => {
      if (!snapshot.exists()) {
        setNotFound(true);
        stopTimer();
        return;
      }

      const data = snapshot.val();
      const coords = Array.isArray(data.coordinates) ? data.coordinates : [];
      if (!coords.length) {
        setNotFound(true);
        stopTimer();
        return;
      }

      setNotFound(false);

      if (routeRef.current.length !== coords.length) {
        routeRef.current = coords;
        cumulativeRef.current = buildCumulativeDistances(coords);
        setRoute(coords);
      }

      const cumulative = cumulativeRef.current;
      const totalDist = cumulative[cumulative.length - 1] || 0;
      const remoteSpeed = Number(data.speedKmh) > 0 ? Number(data.speedKmh) : 40;
      speedRef.current = remoteSpeed;
      setSpeedKmh(remoteSpeed);
      setTravelMode(data.travelMode === "flight" ? "flight" : "drive");

      setLabels({
        start: data.startLabel || "Origin",
        end: data.endLabel || "Destination",
      });

      const remoteDist =
        typeof data.distanceMeters === "number"
          ? data.distanceMeters
          : cumulative[Math.min(data.currentIndex || 0, cumulative.length - 1)] ||
            0;

      if (
        distanceRef.current === 0 ||
        remoteDist === 0 ||
        remoteDist > distanceRef.current + 5
      ) {
        distanceRef.current = remoteDist;
      }

      syncFromDistance(coords, cumulative, distanceRef.current);

      const completed = totalDist > 0 && distanceRef.current >= totalDist;
      setIsCompleted(completed);

      const paused = Boolean(data.isPaused);
      setIsPaused(paused);

      if (paused || completed) {
        stopTimer();
      } else {
        startTimer();
      }
    });

    return () => {
      unsubscribe();
      stopTimer();
    };
  }, [id]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const originIcon = useMemo(() => createEndpointIcon("#16a34a", "A"), []);
  const destIcon = useMemo(() => createEndpointIcon("#e11d48", "B"), []);
  const liveIcon = useMemo(
    () =>
      travelMode === "flight"
        ? createPlaneBeaconIcon(bearingDeg)
        : createDriveBeaconIcon(bearingDeg),
    [travelMode, bearingDeg]
  );

  const traveledCoords = useMemo(() => {
    if (!route.length || !currentPos) return [];
    return [...route.slice(0, currentIdx + 1), currentPos];
  }, [route, currentIdx, currentPos]);

  const remainingCoords = useMemo(() => {
    if (!route.length || !currentPos) return [];
    return [currentPos, ...route.slice(currentIdx + 1)];
  }, [route, currentIdx, currentPos]);

  const remainingSeconds =
    speedKmh > 0 ? remainingMeters / ((speedKmh * 1000) / 3600) : null;

  const etaClock = useMemo(() => {
    if (isCompleted) return "Arrived";
    if (remainingSeconds === null || !Number.isFinite(remainingSeconds)) {
      return "—";
    }
    return new Date(Date.now() + remainingSeconds * 1000).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }, [isCompleted, remainingSeconds]);

  const statusMeta = useMemo(() => {
    if (isCompleted) {
      return {
        label: travelMode === "flight" ? "Landed" : "Arrived",
        dotCls: "bg-sky-500",
        pillCls: "bg-sky-50 text-sky-700 border-sky-200",
      };
    }
    if (isPaused) {
      return {
        label: travelMode === "flight" ? "Holding" : "Stopped",
        dotCls: "bg-amber-500",
        pillCls: "bg-amber-50 text-amber-700 border-amber-200",
      };
    }
    return {
      label: travelMode === "flight" ? "In Flight" : "Live En Route",
      dotCls: "bg-emerald-500 animate-pulse",
      pillCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  }, [isCompleted, isPaused, travelMode]);

  if (notFound) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-2 bg-slate-950 p-6 text-center text-white">
        <Radio className="h-8 w-8 text-slate-500" />
        <h1 className="text-lg font-semibold">Tracking link unavailable</h1>
        <p className="max-w-sm text-sm text-slate-400">
          This live location link has expired or is no longer active.
        </p>
      </div>
    );
  }

  if (!currentPos) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 bg-slate-950 text-slate-300">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-sky-500 border-t-transparent" />
        <p className="text-sm">Connecting to live GPS feed...</p>
      </div>
    );
  }

  const activeLayer = MAP_LAYERS[mapStyle] || MAP_LAYERS.map;

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-slate-900 select-none">
      <MapContainer
        center={currentPos}
        zoom={travelMode === "flight" ? 5 : 15}
        zoomControl={false}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          key={mapStyle}
          url={activeLayer.url}
          attribution={activeLayer.attribution}
        />

        {/* Traveled Path */}
        {traveledCoords.length > 1 && (
          <Polyline
            positions={traveledCoords}
            pathOptions={
              travelMode === "flight"
                ? { color: "#4f46e5", weight: 3.5, opacity: 0.95 }
                : { color: "#2563eb", weight: 5.5, opacity: 0.95 }
            }
          />
        )}

        {/* Remaining Path */}
        {remainingCoords.length > 1 && (
          <Polyline
            positions={remainingCoords}
            pathOptions={
              travelMode === "flight"
                ? {
                    color: "#6366f1",
                    weight: 2.5,
                    opacity: 0.55,
                    dashArray: "6 8",
                  }
                : {
                    color: "#60a5fa",
                    weight: 4.5,
                    opacity: 0.6,
                    dashArray: "4 6",
                  }
            }
          />
        )}

        {/* Origin & Destination Markers */}
        {route[0] && (
          <Marker position={route[0]} icon={originIcon}>
            <Popup>
              <div className="text-xs">
                <strong>Origin:</strong> {labels.start}
              </div>
            </Popup>
          </Marker>
        )}
        {route[route.length - 1] && (
          <Marker position={route[route.length - 1]} icon={destIcon}>
            <Popup>
              <div className="text-xs">
                <strong>Destination:</strong> {labels.end}
              </div>
            </Popup>
          </Marker>
        )}

        {/* Live Moving Beacon */}
        <Marker position={currentPos} icon={liveIcon} zIndexOffset={1000} />

        <MapViewportController
          position={currentPos}
          follow={followTracker}
          onUserPan={() => setFollowTracker(false)}
          fitTrigger={fitTrigger}
          route={route}
        />
      </MapContainer>

      {/* Top Map Style & Quick Controls (Mobile-friendly wrapping & tap targets) */}
      <div className="pointer-events-none absolute left-3 right-3 top-3 z-[1000] flex flex-wrap items-start justify-end gap-2 sm:left-auto sm:right-4 sm:top-4 sm:flex-col sm:items-end">
        <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl bg-white/95 p-1 text-xs font-medium text-slate-700 shadow-lg ring-1 ring-black/10 backdrop-blur">
          <Layers className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-slate-400" />
          {Object.entries(MAP_LAYERS).map(([key, cfg]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMapStyle(key)}
              className={`rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
                mapStyle === key
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {cfg.label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setFollowTracker(true)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold shadow-lg ring-1 ring-black/10 backdrop-blur transition cursor-pointer ${
              followTracker
                ? "bg-blue-600 text-white"
                : "bg-white/95 text-slate-800 hover:bg-white"
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>{followTracker ? "Following" : "Re-center"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFollowTracker(false);
              setFitTrigger((n) => n + 1);
            }}
            title="Show full route"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-3 py-2 text-xs font-semibold text-slate-800 shadow-lg ring-1 ring-black/10 backdrop-blur transition hover:bg-white cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Full Route</span>
            <span className="sm:hidden">Route</span>
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            title="Copy tracking link"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-3 py-2 text-xs font-semibold text-slate-800 shadow-lg ring-1 ring-black/10 backdrop-blur transition hover:bg-white cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Share</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Native-feeling Mobile Bottom Sheet / Desktop Top-left Card */}
      <div className="absolute bottom-0 left-0 right-0 z-[1000] md:bottom-auto md:left-4 md:right-auto md:top-4 md:w-[375px]">
        <div
          className="overflow-hidden rounded-t-3xl bg-white/95 text-slate-900 shadow-2xl ring-1 ring-black/10 backdrop-blur md:rounded-2xl"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          {/* Mobile Drag-handle Pill + Header */}
          <button
            type="button"
            onClick={() => setIsPanelOpen((prev) => !prev)}
            className="flex w-full flex-col border-b border-slate-100 px-4 pb-2.5 pt-2 text-left cursor-pointer"
            aria-label={isPanelOpen ? "Collapse details" : "Expand details"}
          >
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-300 md:hidden" />
            <div className="flex w-full items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.pillCls}`}
                >
                  <span className={`h-2 w-2 rounded-full ${statusMeta.dotCls}`} />
                  {statusMeta.label}
                </span>
                <span className="text-[11px] text-slate-400">
                  • {lastUpdatedText}
                </span>
              </div>

              <span className="rounded-lg p-1 text-slate-400">
                {isPanelOpen ? (
                  <ChevronDown className="h-4 w-4 md:hidden" />
                ) : (
                  <ChevronUp className="h-4 w-4 md:hidden" />
                )}
                {isPanelOpen ? (
                  <ChevronUp className="hidden h-4 w-4 md:block" />
                ) : (
                  <ChevronDown className="hidden h-4 w-4 md:block" />
                )}
              </span>
            </div>
          </button>

          {/* Primary ETA Summary (Always Visible) */}
          <div className="flex items-center justify-between px-4 py-3">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                {isCompleted ? "Status" : "Estimated Arrival"}
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900">
                  {isCompleted
                    ? travelMode === "flight"
                      ? "Landed"
                      : "Arrived"
                    : formatDuration(remainingSeconds)}
                </span>
                {!isCompleted && (
                  <span className="text-xs font-medium text-slate-500">
                    ({etaClock})
                  </span>
                )}
              </div>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              {travelMode === "flight" ? (
                <Plane className="h-5 w-5 text-indigo-600" />
              ) : (
                <Navigation className="h-5 w-5 text-blue-600" />
              )}
            </div>
          </div>

          {isPanelOpen && (
            <div className="space-y-3 border-t border-slate-100 px-4 pb-4 pt-3">
              {/* Origin -> Destination Timeline */}
              <div className="relative space-y-2.5 pl-5">
                <div className="absolute bottom-2 left-[7px] top-2 w-0.5 bg-slate-200" />
                <div className="relative flex items-center justify-between gap-2">
                  <span className="absolute -left-5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-600 shadow" />
                  <span className="truncate text-xs font-medium text-slate-700">
                    {labels.start}
                  </span>
                </div>
                <div className="relative flex items-center justify-between gap-2">
                  <span className="absolute -left-5 h-3.5 w-3.5 rounded-full border-2 border-white bg-rose-600 shadow" />
                  <span className="truncate text-xs font-semibold text-slate-900">
                    {labels.end}
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div>
                <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-500">
                  <span>{formatDistance(traveledMeters)} covered</span>
                  <span>
                    {formatDistance(remainingMeters)} left ({progressPct.toFixed(0)}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      travelMode === "flight" ? "bg-indigo-600" : "bg-blue-600"
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Telemetry Row */}
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center">
                <div>
                  <div className="text-[10px] font-medium uppercase text-slate-400">
                    Speed
                  </div>
                  <div className="mt-0.5 text-xs font-bold text-slate-800">
                    {isPaused || isCompleted ? "0" : speedKmh} km/h
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-medium uppercase text-slate-400">
                    Heading
                  </div>
                  <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-slate-800">
                    <Compass className="h-3 w-3 text-slate-400" />
                    {Math.round(bearingDeg)}° {formatCompassDirection(bearingDeg)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-medium uppercase text-slate-400">
                    GPS Coords
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] font-semibold text-slate-700">
                    {currentPos[0].toFixed(3)}, {currentPos[1].toFixed(3)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
