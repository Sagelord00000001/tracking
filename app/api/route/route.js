export async function POST(req) {
    const apiKey = process.env.NEXT_PUBLIC_ORS_API_KEY;
  try {
    const { start, end } = await req.json();

    if (!start || !end) {
      return new Response(JSON.stringify({ error: "Missing coordinates" }), { status: 400 });
    }

    const orsRes = await fetch("https://api.openrouteservice.org/v2/directions/driving-car/geojson", {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        coordinates: [
          [start.lng, start.lat],
          [end.lng, end.lat],
        ],
      }),
    });

    if (!orsRes.ok) {
      const err = await orsRes.text();
      console.error("ORS Error:", err);
      return new Response(JSON.stringify({ error: "Failed to fetch route from ORS" }), { status: 500 });
    }

    const data = await orsRes.json();
    return new Response(JSON.stringify(data), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("API error:", error);
    return new Response(JSON.stringify({ error: "Something went wrong" }), { status: 500 });
  }
}
