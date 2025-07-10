"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { MapContainer, TileLayer, Marker, Polyline } from "react-leaflet";
import L from "leaflet";
import { db } from "@/lib/firebase";
import { ref, get, onValue, set, update } from "firebase/database";

// Custom tracker icon
const icon = new L.Icon({
  iconUrl: "/tracker-icon.png",
  iconSize: [30, 30],
  iconAnchor: [15, 30],
});

export default function ClientMap() {
  const { id } = useParams(); // get /track/:id
  const [route, setRoute] = useState([]);
  const [currentPos, setCurrentPos] = useState(null);
  const indexRef = useRef(0);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (!id) return;

    const simRef = ref(db, `simulations/${id}`);

    // Fetch once to get coordinates and current index
    get(simRef).then(snapshot => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const { coordinates, currentIndex = 0, isPaused = false } = data;

        setRoute(coordinates);
        indexRef.current = currentIndex;
        setCurrentPos(coordinates[currentIndex]);

        if (!isPaused) {
          startSimulation(coordinates, simRef, currentIndex);
        }
      } else {
        console.warn("Simulation not found");
      }
    });

    // Listen for pause/resume
    onValue(simRef, snapshot => {
      const data = snapshot.val();
      if (data?.isPaused) {
        clearInterval(intervalRef.current);
      } else if (route.length > 0 && !intervalRef.current) {
        startSimulation(route, simRef, indexRef.current);
      }
    });

    return () => clearInterval(intervalRef.current);
  }, [id]);

  function startSimulation(coordinates, simRef, startIndex) {
    clearInterval(intervalRef.current);

    intervalRef.current = setInterval(() => {
      indexRef.current += 1;

      if (indexRef.current >= coordinates.length) {
        clearInterval(intervalRef.current);
        return;
      }

      const nextPos = coordinates[indexRef.current];
      setCurrentPos(nextPos);

      // update index in DB
      update(simRef, {
        currentIndex: indexRef.current,
      });
    }, 1000);
  }

  if (!currentPos) return <p className="text-white p-6">Loading simulation...</p>;

  return (
    <MapContainer center={currentPos} zoom={16} style={{ height: "100vh", width: "100%" }}>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Polyline positions={route} color="blue" />
      <Marker position={currentPos} icon={icon} />
    </MapContainer>
  );
}
