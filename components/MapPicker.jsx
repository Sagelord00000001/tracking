"use client";

import { useEffect, useMemo, useRef } from "react";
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
import { LocateFixed, MapPin, Flag } from "lucide-react";
import GeoSearchControl from "@/components/GeoSearchControl";

function createPinIcon(label, bgColor, ringColor) {
  return L.divIcon({
    className: "custom-pin-icon",
    html: `
      <div style="
        display:flex;
        flex-direction:column;
        align-items:center;
        transform:translate(-50%, -100%);
      ">
        <div style="
          width:30px;
          height:30px;
          border-radius:9999px;
          background:${bgColor};
          border:3px solid #ffffff;
          box-shadow:0 4px 12px rgba(0,0,0,0.45), 0 0 0 2px ${ringColor};
          color:#ffffff;
          font-weight:700;
          font-size:13px;
          display:flex;
          align-items:center;
          justify-content:center;
          font-family:system-ui,sans-serif;
        ">${label}</div>
        <div style="
          width:0;
          height:0;
          border-left:6px solid transparent;
          border-right:6px solid transparent;
          border-top:8px solid ${bgColor};
          margin-top:-2px;
        "></div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -34],
  });
}

function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click(e) {
      onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

function MapViewportSync({ focusPoint, routeCoordinates, start, end }) {
  const map = useMap();
  const lastFocusKeyRef = useRef("");
  const lastBoundsKeyRef = useRef("");

  useEffect(() => {
    if (!focusPoint || !Number.isFinite(focusPoint.lat) || !Number.isFinite(focusPoint.lng)) {
      return;
    }
    const key = `${focusPoint.lat.toFixed(5)},${focusPoint.lng.toFixed(5)},${focusPoint.nonce || 0}`;
    if (key === lastFocusKeyRef.current) return;
    lastFocusKeyRef.current = key;
    map.flyTo([focusPoint.lat, focusPoint.lng], Math.max(map.getZoom(), 14), {
      duration: 0.6,
    });
  }, [focusPoint, map]);

  useEffect(() => {
    if (routeCoordinates && routeCoordinates.length > 1) {
      const first = routeCoordinates[0];
      const last = routeCoordinates[routeCoordinates.length - 1];
      const key = `${first[0].toFixed(4)},${first[1].toFixed(4)}-${last[0].toFixed(4)},${last[1].toFixed(4)}-${routeCoordinates.length}`;
      if (key === lastBoundsKeyRef.current) return;
      lastBoundsKeyRef.current = key;
      const bounds = L.latLngBounds(routeCoordinates);
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
    } else if (start && end) {
      const key = `${start.lat.toFixed(4)},${start.lng.toFixed(4)}-${end.lat.toFixed(4)},${end.lng.toFixed(4)}`;
      if (key === lastBoundsKeyRef.current) return;
      lastBoundsKeyRef.current = key;
      const bounds = L.latLngBounds([
        [start.lat, start.lng],
        [end.lat, end.lng],
      ]);
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 15 });
    }
  }, [routeCoordinates, start, end, map]);

  return null;
}

export default function MapPicker({
  start,
  end,
  activeField = "start",
  onActiveFieldChange,
  onPickPoint,
  onDragPoint,
  routeCoordinates = [],
  travelMode = "drive",
  focusPoint = null,
  onLocateMe,
  isLocating = false,
}) {
  const startIcon = useMemo(() => createPinIcon("A", "#16a34a", "rgba(22,163,74,0.4)"), []);
  const endIcon = useMemo(() => createPinIcon("B", "#dc2626", "rgba(220,38,38,0.4)"), []);

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={[6.5244, 3.3792]}
        zoom={13}
        className="h-full w-full z-0"
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
        />

        <GeoSearchControl onSelect={(loc) => onPickPoint?.(loc, { fromSearch: true })} />
        <MapClickHandler onMapClick={(loc) => onPickPoint?.(loc, { fromMap: true })} />
        <MapViewportSync
          focusPoint={focusPoint}
          routeCoordinates={routeCoordinates}
          start={start}
          end={end}
        />

        {routeCoordinates.length > 1 && (
          <Polyline
            positions={routeCoordinates}
            pathOptions={
              travelMode === "flight"
                ? {
                    color: "#818cf8",
                    weight: 3.5,
                    opacity: 0.9,
                    dashArray: "8 8",
                  }
                : { color: "#3b82f6", weight: 5, opacity: 0.85 }
            }
          />
        )}

        {start && (
          <Marker
            position={[start.lat, start.lng]}
            icon={startIcon}
            draggable
            eventHandlers={{
              dragend: (e) => {
                const pos = e.target.getLatLng();
                onDragPoint?.("start", { lat: pos.lat, lng: pos.lng });
              },
            }}
          >
            <Popup>
              <div className="text-xs font-medium">
                <strong>Start (A)</strong>
                <div className="text-gray-600">
                  {start.label || `${start.lat.toFixed(5)}, ${start.lng.toFixed(5)}`}
                </div>
                <div className="text-[11px] text-gray-400 mt-1">Drag pin to adjust</div>
              </div>
            </Popup>
          </Marker>
        )}

        {end && (
          <Marker
            position={[end.lat, end.lng]}
            icon={endIcon}
            draggable
            eventHandlers={{
              dragend: (e) => {
                const pos = e.target.getLatLng();
                onDragPoint?.("end", { lat: pos.lat, lng: pos.lng });
              },
            }}
          >
            <Popup>
              <div className="text-xs font-medium">
                <strong>Destination (B)</strong>
                <div className="text-gray-600">
                  {end.label || `${end.lat.toFixed(5)}, ${end.lng.toFixed(5)}`}
                </div>
                <div className="text-[11px] text-gray-400 mt-1">Drag pin to adjust</div>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Floating Map Mode & Locate Controls */}
      <div className="pointer-events-none absolute bottom-4 left-4 right-4 z-[1000] flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl bg-slate-900/90 p-1.5 text-xs text-white shadow-lg ring-1 ring-white/10 backdrop-blur">
          <span className="px-2 text-slate-300 hidden sm:inline">Click map sets:</span>
          <button
            type="button"
            onClick={() => onActiveFieldChange?.("start")}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition cursor-pointer ${
              activeField === "start"
                ? "bg-emerald-600 text-white shadow"
                : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            Start (A)
          </button>
          <button
            type="button"
            onClick={() => onActiveFieldChange?.("end")}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition cursor-pointer ${
              activeField === "end"
                ? "bg-rose-600 text-white shadow"
                : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            Destination (B)
          </button>
        </div>

        {onLocateMe && (
          <button
            type="button"
            onClick={onLocateMe}
            disabled={isLocating}
            title="Use my current location"
            className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-slate-900/90 px-3 py-2 text-xs font-medium text-white shadow-lg ring-1 ring-white/10 backdrop-blur transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            <LocateFixed className={`h-4 w-4 text-sky-400 ${isLocating ? "animate-spin" : ""}`} />
            <span>{isLocating ? "Locating..." : "Locate Me"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
