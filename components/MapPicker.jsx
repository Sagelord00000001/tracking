import { useState } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
import L from "leaflet";
import GeoSearchControl from "@/components/GeoSearchControl"; // ✅ import

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: "https://unpkg.com/leaflet@1.9.3/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.3/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.3/dist/images/marker-shadow.png",
});

export default function MapPicker({ onSelectPoints }) {
  const [startMarker, setStartMarker] = useState(null);
  const [endMarker, setEndMarker] = useState(null);

  const handleLatLngSelection = (latlng) => {
    if (!startMarker) {
      setStartMarker(latlng);
      onSelectPoints({ start: latlng });
    } else if (!endMarker) {
      setEndMarker(latlng);
      onSelectPoints({ start: startMarker, end: latlng });
    } else {
      setStartMarker(latlng);
      setEndMarker(null);
      onSelectPoints({ start: latlng });
    }
  };

  const MapClickHandler = () => {
    useMapEvents({
      click(e) {
        handleLatLngSelection(e.latlng);
      },
    });
    return null;
  };

  return (
    <MapContainer center={[6.5244, 3.3792]} zoom={13} className="h-full w-full z-0">
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution="&copy; OpenStreetMap contributors"
      />
      <GeoSearchControl onSelect={handleLatLngSelection} /> {/* 🔍 Search support */}
      <MapClickHandler />
      {startMarker && <Marker position={startMarker} />}
      {endMarker && <Marker position={endMarker} />}
    </MapContainer>
  );
}
