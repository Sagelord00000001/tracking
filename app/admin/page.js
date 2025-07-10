"use client";

import { useEffect, useState } from "react";
import { ref, onValue, update, remove } from "firebase/database";
import { db } from "@/lib/firebase";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";

export default function AdminDashboard() {
  const [simulations, setSimulations] = useState({});
  const router = useRouter();

  useEffect(() => {
    const simRef = ref(db, "simulations");
    const unsubscribe = onValue(simRef, (snapshot) => {
      const data = snapshot.val() || {};
      setSimulations(data);
    });

    return () => unsubscribe();
  }, []);

  const handleTogglePause = async (simId, currentStatus) => {
    await update(ref(db, `simulations/${simId}`), {
      isPaused: !currentStatus,
    });
  };

  const handleDelete = async (simId) => {
    const confirm = window.confirm("Are you sure you want to delete this simulation?");
    if (confirm) {
      await remove(ref(db, `simulations/${simId}`));
    }
  };

  return (
    <div className="p-10 bg-[#0f172a] text-white min-h-screen">
      <h1 className="text-3xl font-bold mb-6">🛠 Admin Tracker Dashboard</h1>

      <div className="overflow-x-auto">
        <table className="w-full table-auto border border-gray-700">
          <thead className="bg-[#1e293b] text-left">
            <tr>
              <th className="p-3 border-b border-gray-700">Simulation ID</th>
              <th className="p-3 border-b border-gray-700">Status</th>
              <th className="p-3 border-b border-gray-700">Created At</th>
              <th className="p-3 border-b border-gray-700">Actions</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(simulations).map(([simId, sim]) => (
              <tr key={simId} className="border-t border-gray-700">
                <td className="p-3">{simId}</td>
                <td className="p-3">
                  {sim.isPaused ? (
                    <span className="text-yellow-400">Paused</span>
                  ) : (
                    <span className="text-green-400">Running</span>
                  )}
                </td>
                <td className="p-3 text-sm text-gray-400">
                  {new Date(sim.createdAt).toLocaleString()}
                </td>
                <td className="p-3 space-x-2">
                  <Button
                    className="bg-blue-600 hover:bg-blue-700"
                    onClick={() => router.push(`/track/${simId}`)}
                  >
                    View
                  </Button>
                  <Button
                    className="bg-yellow-600 hover:bg-yellow-700"
                    onClick={() => handleTogglePause(simId, sim.isPaused)}
                  >
                    {sim.isPaused ? "Resume" : "Pause"}
                  </Button>
                  <Button
                    className="bg-red-600 hover:bg-red-700"
                    onClick={() => handleDelete(simId)}
                  >
                    Delete
                  </Button>
                </td>
              </tr>
            ))}
            {Object.keys(simulations).length === 0 && (
              <tr>
                <td colSpan="4" className="text-center p-4 text-gray-400">
                  No simulations found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
