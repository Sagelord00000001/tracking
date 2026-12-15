import ClientMapWrapper from "@/components/ClientMapWrapper";

export const metadata = {
  title: "Live Location Tracking",
  description: "Real-time location, route progress, and arrival ETA",
};

export default function TrackingPage() {
  return <ClientMapWrapper />;
}
