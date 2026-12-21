import type { Env } from "./account";
import type { Context } from "hono";
import { clean, rateLimited, bad } from "./lib";

type Result = {
  properties: Record<string, string>;
  geometry: { coordinates: [number, number] };
};
export async function places(c: Context<Env>) {
  const q = clean(c.req.query("q"), 100).replace(/\s+/g, " ");
  const pin = c.req.query("pin") || "",
    [lat, lon] = pin.split(",").map(Number);
  const reverse = !!pin && lat >= 33 && lat <= 39 && lon >= 124 && lon <= 132;
  if (!reverse && q.length < 2) return c.json([]);
  if (await rateLimited(c, "places", 90, 60))
    return bad(c, "잠시 후 다시 검색해 주세요.", 429);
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
  try {
    const resp = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "JiphoeHelper/1.0 (https://jiphoe-helper.baze.cloud)",
      },
      signal: AbortSignal.timeout(6500),
    });
    if (!resp.ok) throw Error();
    const { features } = await resp.json<{ features: Result[] }>();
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
      if (results.length === 5) break;
    }
    return c.json(results);
  } catch {
    return c.json(
      {
        error:
          "주소 검색에 연결하지 못했어요. 직접 입력하거나 지도에서 선택해 주세요.",
      },
      503,
    );
  }
}
