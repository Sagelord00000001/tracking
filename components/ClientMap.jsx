"use client";

import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Polyline } from "react-leaflet";
import L from "leaflet";

const icon = new L.Icon({
  iconUrl: "/tracker-icon.png",
  iconSize: [30, 30],
  iconAnchor: [15, 30],
});

export default function ClientMap() {
  const [route, setRoute] = useState([]);
  const [currentPos, setCurrentPos] = useState(null);
  const indexRef = useRef(0);

  useEffect(() => {
    const stored = sessionStorage.getItem("activeRoute");
    if (stored) {
      const points = JSON.parse(stored);
      setRoute(points);
      setCurrentPos(points[0]);
    }
  }, []);

  useEffect(() => {
    if (!route.length) return;
    const interval = setInterval(() => {
      indexRef.current += 1;
      if (indexRef.current >= route.length) {
        clearInterval(interval);
        return;
      }
      setCurrentPos(route[indexRef.current]);
    }, 1000);
    return () => clearInterval(interval);
  }, [route]);

  if (!currentPos) return null;

  return (
    <MapContainer center={currentPos} zoom={16} style={{ height: "100vh", width: "100%" }}>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Polyline positions={route} color="blue" />
      <Marker position={currentPos} icon={icon} />
    </MapContainer>
  );
}
