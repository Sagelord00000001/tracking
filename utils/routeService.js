// utils/routeService.js
import axios from "axios";

export async function getRoute(start, end) {
  const apiKey = process.env.NEXT_PUBLIC_ORS_API_KEY;

  const body = {
    coordinates: [
      [start.lng, start.lat], // [lng, lat]
      [end.lng, end.lat],
    ],
  };
// console.log("🧭 Route coordinates:", JSON.stringify(body, null, 2));
// console.log("🔐 Using ORS Key:", apiKey);

  try {
    const response = await axios.post(
      "https://api.openrouteservice.org/v2/directions/driving-car/geojson",
      body,
      {
        headers: {
          Authorization: apiKey,
          "Content-Type": "application/json",
        },
      }
    );

    return response.data; // contains geometry.coordinates
  } catch (error) {
    console.error("Error fetching route:", error);
    return null;
  }
}
