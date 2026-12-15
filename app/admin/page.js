"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ref, onValue, update, remove } from "firebase/database";
import { Check, Copy, PlusCircle } from "lucide-react";
import { db } from "@/lib/firebase";
import { Button } from "@/components/ui/button";

export default function AdminDashboard() {
  const [simulations, setSimulations] = useState({});
  const [copiedId, setCopiedId] = useState(null);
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
    const confirmed = window.confirm(
      "Are you sure you want to delete this simulation?"
    );
    if (confirmed) {
      await remove(ref(db, `simulations/${simId}`));
    }
  };

  const handleCopyTrackLink = async (simId) => {
    try {
      const url = `${window.location.origin}/track/${simId}`;
      await navigator.clipboard.writeText(url);
      setCopiedId(simId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const sortedEntries = Object.entries(simulations).sort(
    ([, a], [, b]) => (b?.createdAt || 0) - (a?.createdAt || 0)
  );

  const renderActions = (simId, sim) => (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        className="bg-sky-600 hover:bg-sky-500 cursor-pointer"
        onClick={() => router.push(`/track/${simId}`)}
      >
        View
      </Button>
      <Button
        size="sm"
        variant="secondary"
        className="bg-slate-700 text-white hover:bg-slate-600 cursor-pointer"
        onClick={() => handleCopyTrackLink(simId)}
      >
        {copiedId === simId ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-400" />
            Copied
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            Copy Link
          </>
        )}
      </Button>
      <Button
        size="sm"
        className="bg-amber-600 hover:bg-amber-500 cursor-pointer"
        onClick={() => handleTogglePause(simId, sim.isPaused)}
      >
        {sim.isPaused ? "Resume" : "Pause"}
      </Button>
      <Button
        size="sm"
        className="bg-rose-600 hover:bg-rose-500 cursor-pointer"
        onClick={() => handleDelete(simId)}
      >
        Delete
      </Button>
    </div>
  );

  return (
    <div className="min-h-dvh bg-slate-950 p-4 text-white sm:p-6 md:p-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold md:text-3xl">
              Admin Tracker Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Manage active and past GPS route simulations.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-500"
          >
            <PlusCircle className="h-4 w-4" />
            New Route Simulation
          </Link>
        </div>

        {/* Mobile Cards */}
        <div className="space-y-3 md:hidden">
          {sortedEntries.map(([simId, sim]) => {
            const coordsCount = Array.isArray(sim.coordinates)
              ? sim.coordinates.length
              : 0;
            const progress =
              coordsCount > 1
                ? Math.min(
                    100,
                    Math.round(((sim.currentIndex || 0) / (coordsCount - 1)) * 100)
                  )
                : 0;

            return (
              <div
                key={simId}
                className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-white">
                      {sim.startLabel || sim.endLabel
                        ? `${sim.startLabel || "Start"} → ${sim.endLabel || "End"}`
                        : simId}
                    </div>
                    <div className="truncate font-mono text-[11px] text-slate-400">
                      {simId}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      sim.isPaused
                        ? "bg-amber-500/15 text-amber-300"
                        : "bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    {sim.isPaused ? `Paused (${progress}%)` : `Running (${progress}%)`}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Speed: {sim.speedKmh ? `${sim.speedKmh} km/h` : "Default"}</span>
                  <span>
                    {sim.createdAt
                      ? new Date(sim.createdAt).toLocaleDateString()
                      : "—"}
                  </span>
                </div>

                {renderActions(simId, sim)}
              </div>
            );
          })}
          {sortedEntries.length === 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-400">
              No simulations found. Create one from the route builder!
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 md:block">
          <table className="w-full table-auto text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-800/70 text-xs uppercase tracking-wide text-slate-300">
              <tr>
                <th className="p-3.5">Route / ID</th>
                <th className="p-3.5">Speed</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Created</th>
                <th className="p-3.5">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedEntries.map(([simId, sim]) => {
                const coordsCount = Array.isArray(sim.coordinates)
                  ? sim.coordinates.length
                  : 0;
                const progress =
                  coordsCount > 1
                    ? Math.min(
                        100,
                        Math.round(((sim.currentIndex || 0) / (coordsCount - 1)) * 100)
                      )
                    : 0;

                return (
                  <tr
                    key={simId}
                    className="border-t border-slate-800/80 hover:bg-slate-800/30"
                  >
                    <td className="p-3.5">
                      {sim.startLabel || sim.endLabel ? (
                        <div>
                          <div className="font-medium text-white">
                            {sim.startLabel || "Start"} → {sim.endLabel || "End"}
                          </div>
                          <div className="font-mono text-xs text-slate-400">
                            {simId}
                          </div>
                        </div>
                      ) : (
                        <span className="font-mono text-xs text-slate-200">
                          {simId}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 font-mono text-xs text-slate-300">
                      {sim.speedKmh ? `${sim.speedKmh} km/h` : "Default"}
                    </td>
                    <td className="p-3.5">
                      {sim.isPaused ? (
                        <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                          Paused ({progress}%)
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                          Running ({progress}%)
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-xs text-slate-400">
                      {sim.createdAt
                        ? new Date(sim.createdAt).toLocaleString()
                        : "—"}
                    </td>
                    <td className="p-3.5">{renderActions(simId, sim)}</td>
                  </tr>
                );
              })}
              {sortedEntries.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">
                    No simulations found. Create one from the route builder!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
