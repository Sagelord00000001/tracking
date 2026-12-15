export async function POST(req) {
  const apiKey =
    process.env.ORS_API_KEY || process.env.NEXT_PUBLIC_ORS_API_KEY;

  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: "Routing service API key is not configured." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ error: "Invalid or empty JSON request body." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const { start, end } = body || {};

    if (
      !start ||
      !end ||
      !Number.isFinite(Number(start.lat)) ||
      !Number.isFinite(Number(start.lng)) ||
      !Number.isFinite(Number(end.lat)) ||
      !Number.isFinite(Number(end.lng))
    ) {
      return new Response(
        JSON.stringify({
          error: "Valid start and destination coordinates are required.",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const orsRes = await fetch(
      "https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson",
      {
        method: "POST",
        headers: {
          Authorization: apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          coordinates: [
            [Number(start.lng), Number(start.lat)],
            [Number(end.lng), Number(end.lat)],
          ],
        }),
      }
    );

    if (!orsRes.ok) {
      const errText = await orsRes.text();
      let parsedErr = null;
      try {
        parsedErr = JSON.parse(errText);
      } catch {
        parsedErr = null;
      }

      const orsCode = parsedErr?.error?.code;
      const orsMessage = parsedErr?.error?.message;
      const isTooLongOrUnroutable =
        orsCode === 2004 || orsCode === 2009 || orsCode === 2010;

      console.error("ORS Error:", errText);

      return new Response(
        JSON.stringify({
          error:
            orsCode === 2004
              ? "Distance exceeds the 6,000 km road-routing limit. Use Flight Mode for long-distance or airport routes."
              : orsMessage || "Failed to fetch road route from OpenRouteService.",
          code: orsCode || null,
          suggestFlight: isTooLongOrUnroutable,
        }),
        {
          status: orsRes.status >= 400 && orsRes.status < 500 ? 400 : 502,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const data = await orsRes.json();
    return new Response(JSON.stringify(data), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("API error:", error);
    return new Response(
      JSON.stringify({
        error: "Something went wrong while fetching the route.",
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
