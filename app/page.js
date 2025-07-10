"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import Head from "next/head";
import "leaflet/dist/leaflet.css";
import { getRoute } from "@/utils/routeService";
import { v4 as uuidv4 } from "uuid";
import { useRouter } from "next/navigation";
import { ref, set } from "firebase/database";
import { db } from "@/lib/firebase";

const MapPicker = dynamic(() => import("@/components/MapPicker"), {
  ssr: false,
});

export default function Home() {
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(null);

  const router = useRouter();

  const handleMapSelection = ({ start, end }) => {
    if (start) setStart(start);
    if (end) setEnd(end);
  };

  return (
    <>
      <Head>
        <title>Fake GPS Tracker</title>
      </Head>

      <main className="h-screen w-screen flex flex-col md:flex-row bg-[#0f172a] text-white">
        {/* Map */}
        <div className="flex-1 relative z-0">
          <MapPicker onSelectPoints={handleMapSelection} />
        </div>

        {/* Control Panel */}
        <aside className="w-full md:w-[420px] p-8 bg-[#1e293b] border-l border-gray-700 flex flex-col justify-between">
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-white">GPS Tracker</h1>
              <p className="text-sm text-gray-400 mt-1">
                Simulate a moving location in real-time.
              </p>
            </div>

            {/* Inputs */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-300 mb-1">
                  Start Location
                </label>
                <input
                  value={
                    start
                      ? `${start.lat.toFixed(5)}, ${start.lng.toFixed(5)}`
                      : ""
                  }
                  placeholder="Click on map"
                  disabled
                  className="w-full px-4 py-2 rounded-md bg-gray-800 border border-gray-700 text-gray-300"
                />
              </div>

              <div>
                <label className="block text-sm text-gray-300 mb-1">
                  Destination
                </label>
                <input
                  value={
                    end ? `${end.lat.toFixed(5)}, ${end.lng.toFixed(5)}` : ""
                  }
                  placeholder="Click again to set destination"
                  disabled
                  className="w-full px-4 py-2 rounded-md bg-gray-800 border border-gray-700 text-gray-300"
                />
              </div>

              <div>
                <label className="block text-sm text-gray-300 mb-1">
                  Speed (km/h)
                </label>
                <input
                  type="number"
                  placeholder="e.g. 40"
                  className="w-full px-4 py-2 rounded-md bg-gray-800 border border-gray-700 text-white"
                />
              </div>
            </div>
          </div>

          {/* Button */}
          <div className="mt-6">
            <Button
              className="w-full bg-blue-600 hover:bg-blue-700 text-white py-5 text-md"
              onClick={async () => {
                if (!start || !end) {
                  alert("Please select both start and destination");
                  return;
                }

                try {
                  const route = await getRoute(start, end);

                  if (route) {
                    const coordinates =
                      route.features[0].geometry.coordinates.map(
                        ([lng, lat]) => [lat, lng]
                      );
                    const simId = uuidv4();

                    const simRef = ref(db, `simulations/${simId}`);
                    await set(simRef, {
                      coordinates,
                      currentIndex: 0,
                      isPaused: false,
                      createdAt: Date.now(),
                    });
                    router.push(`/track/${simId}`);
                  }
                } catch (error) {}
              }}
            >
              🚀 Start Simulation
            </Button>
          </div>
        </aside>
      </main>
    </>
  );
}
