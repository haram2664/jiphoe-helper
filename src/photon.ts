type Result = {
  properties: Record<string, string>;
  geometry: { coordinates: [number, number] };
};
export async function photon(q: string, pin: string, signal: AbortSignal) {
  const reverse = !!pin,
    [lat, lon] = pin.split(",").map(Number);
  const url = new URL(
    reverse
      ? "https://photon.komoot.io/reverse"
      : "https://photon.komoot.io/api/",
  );
  url.search = reverse
    ? new URLSearchParams({
        lat: String(lat),
        lon: String(lon),
        limit: "5",
        radius: "0.5",
      }).toString()
    : new URLSearchParams({
        q,
        bbox: "124,33,132,39",
        limit: "10",
      }).toString();
  const options = { signal, headers: { Accept: "application/json" } };
  const resp = await fetch(url, options);
  if (!resp.ok) throw Error();
  const { features } = (await resp.json()) as { features: Result[] };
  const seen = new Set<string>();
  const results = [];
  for (const {
    properties: p,
    geometry: {
      coordinates: [lng, lat],
    },
  } of features) {
    if (
      p.countrycode !== "KR" ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng)
    )
      continue;
    const parts = [
      p.state,
      p.city,
      p.county,
      p.district,
      p.street || p.locality,
      p.housenumber,
    ].filter(Boolean);
    const address = Array.from(new Set(parts)).join(" "),
      name = p.name || "";
    const label = [address, name && !address.includes(name) ? name : ""]
      .filter(Boolean)
      .join(" ")
      .trim();
    if (!label || seen.has(label)) continue;
    results.push({
      label,
      name,
      address,
      pin: `${lat.toFixed(6)},${lng.toFixed(6)}`,
    });
    seen.add(label);
    if (results.length === 10) break;
  }
  return results;
}
