import type { Env } from "./account";
import type { Context } from "hono";
import { clean, rateLimited, bad } from "./lib";

import { photon } from "../src/photon";
export async function places(c: Context<Env>) {
  const q = clean(c.req.query("q"), 100).replace(/\s+/g, " ");
  const pin = c.req.query("pin") || "",
    [lat, lon] = pin.split(",").map(Number);
  const reverse = !!pin && lat >= 33 && lat <= 39 && lon >= 124 && lon <= 132;
  if (!reverse && q.length < 2) return c.json([]);
  if (await rateLimited(c, "places", 90, 60))
    return bad(c, "잠시 후 다시 검색해 주세요.", 429);
  try {
    return c.json(
      await photon(q, reverse ? pin : "", AbortSignal.timeout(5500)),
    );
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
