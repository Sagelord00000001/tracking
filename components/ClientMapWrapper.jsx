"use client";

import dynamic from "next/dynamic";

// Dynamically import ClientMap (Leaflet), disable SSR
const ClientMap = dynamic(() => import("./ClientMap"), { ssr: false });

export default function ClientMapWrapper() {
  return <ClientMap />;
}
