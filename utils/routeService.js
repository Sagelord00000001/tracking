export async function getRoute(start, end) {
  try {
    const response = await fetch("/api/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ start, end }),
    });

    if (!response.ok) {
      console.error("Failed to call /api/route");
      return null;
    }

    return await response.json();
  } catch (error) {
    console.error("getRoute error:", error);
    return null;
  }
}
