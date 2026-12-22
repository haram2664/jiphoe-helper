/// <reference types="kakao.maps.d.ts" />
import { photon } from "../photon";
export type Result = {
  label: string;
  address: string;
  name: string;
  pin: string;
  source?: string;
  approximate?: boolean;
};
let loading: Promise<boolean> | undefined;
export function retryKakao() {
  loading = undefined;
  cache.clear();
  return koreaMap();
}
export function koreaMap() {
  return (loading ??= new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), 4000);
    const done = (ok: boolean) => {
      clearTimeout(timer);
      resolve(ok);
    };
    fetch("/api/maps")
      .then((r) => r.json())
      .then(({ key }) => {
        if (!key) return done(false);
        const script = document.createElement("script");
        script.src =
          "https://dapi.kakao.com/v2/maps/sdk.js?autoload=false&libraries=services&appkey=" +
          encodeURIComponent(key);
        script.onerror = () => {
          script.remove();
          done(false);
        };
        script.onload = () => {
          if (typeof kakao === "undefined" || !kakao.maps?.load)
            return done(false);
          kakao.maps.load(() => done(!!kakao.maps.services));
        };
        document.head.append(script);
      })
      .catch(() => done(false));
  }));
}
const cache = new Map<string, Result[]>();
function domestic(value: string, reverse: boolean) {
  return new Promise<Result[]>((resolve) => {
    const services = kakao.maps.services,
      geocoder = new services.Geocoder();
    const timeout = setTimeout(() => resolve([]), 3000);
    const finish = (items: Result[]) => {
      clearTimeout(timeout);
      resolve(items.map((x) => ({ ...x, source: "카카오맵" })));
    };
    if (reverse) {
      const [lat, lng] = value.split(",").map(Number);
      geocoder.coord2Address(lng, lat, (rows) => {
        const address =
          rows?.[0]?.road_address?.address_name ||
          rows?.[0]?.address?.address_name;
        finish(
          address ? [{ address, label: address, pin: value, name: "" }] : [],
        );
      });
    } else {
      const addresses = new Promise<Result[]>((r) =>
        geocoder.addressSearch(value, (rows) =>
          r(
            (rows || []).map((x) => ({
              address: x.road_address?.address_name || x.address_name,
              name: "",
              pin: x.y + "," + x.x,
              label: x.road_address?.address_name || x.address_name,
            })),
          ),
        ),
      );
      const places = new Promise<Result[]>((r) =>
        new services.Places().keywordSearch(value, (rows) =>
          r(
            (rows || []).map((x) => {
              const address = x.road_address_name || x.address_name;
              return {
                address,
                name: x.place_name,
                pin: x.y + "," + x.x,
                label: address + " " + x.place_name,
              };
            }),
          ),
        ),
      );
      Promise.all([addresses, places]).then(([a, b]) =>
        finish([...a.slice(0, 3), ...b, ...a.slice(3)].slice(0, 6)),
      );
    }
  });
}
function matches(query: string, item: Result) {
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(
        /(서울|부산|인천|대구|광주|대전|울산)(?:특별시|광역시|시)(?=\s|$)/g,
        "$1",
      )
      .replace(/전북특별자치도|전라북도/g, "전북")
      .replace(/강원특별자치도|강원도/g, "강원")
      .replace(/[\s·()]/g, "")
      .replace(/i-?park/g, "아이파크");
  const label = normalize(item.label);
  const parts = query.trim().split(/\s+/);
  return parts.every((part) => {
    const word = normalize(part);
    if (
      word.endsWith("구") &&
      parts.some(
        (p) =>
          p.endsWith("시") || /^(서울|부산|인천|대구|광주|대전|울산)$/.test(p),
      ) &&
      !item.address.split(/\s+/).some((p) => p.endsWith("구")) &&
      !item.source &&
      parts.length >= 3
    )
      return true;
    if (/^\d+(-\d+)?$/.test(word))
      return item.address.split(/\s+/).includes(word);
    return label.includes(word);
  });
}
export function previewWithoutKakao() {
  return (
    location.hostname.endsWith(".preview-ncp.baze.cloud") &&
    !window.kakao?.maps?.services
  );
}
export async function lookup(
  value: string,
  reverse: boolean,
  signal: AbortSignal,
) {
  if (!reverse)
    value = value.trim().replace(/(대로|로|길)(\d+(?:-\d+)?)$/, "$1 $2");
  const key = (reverse ? "pin=" : "q=") + encodeURIComponent(value);
  const cached = cache.get(key);
  if (cached) return cached;
  let data: Result[] = [];
  if (await koreaMap()) data = await domestic(value, reverse).catch(() => []);
  if (!reverse) data = data.filter((item) => matches(value, item));
  signal.throwIfAborted();
  if (!data.length) {
    async function fallback(text: string): Promise<Result[]> {
      try {
        return await photon(
          reverse ? "" : text,
          reverse ? text : "",
          AbortSignal.any([signal, AbortSignal.timeout(4500)]),
        );
      } catch {
        signal.throwIfAborted();
        const response = await fetch(
          "/api/places?" + (reverse ? "pin=" : "q=") + encodeURIComponent(text),
          { signal },
        );
        if (!response.ok) throw Error();
        return response.json();
      }
    }
    data = await fallback(value.replace(/아이파크/g, " I-PARK").trim());
    if (!reverse) data = data.filter((item) => matches(value, item));
    const road = !reverse && value.match(/^(.+(?:로|길))\s+\d+(?:-\d+)?$/);
    if (!data.length && road) {
      data = (await fallback(road[1]))
        .map((item) => ({
          ...item,
          approximate: true,
        }))
        .filter((item) => matches(road[1], item));
    }
  }
  if (!reverse) {
    const exact = data.filter((item) => matches(value, item));
    if (exact.length) data = exact;
    else if (data.some((item) => item.source)) data = [];
    data = data.filter(
      (item, i) =>
        data.findIndex(
          (other) => other.label === item.label && other.pin === item.pin,
        ) === i,
    );
    if (/(?:로|길)\s+\d+(?:-\d+)?$/.test(value)) {
      data.sort((a, b) => Number(!!a.name) - Number(!!b.name));
    }
  }
  if (data.length) {
    if (cache.size >= 40) cache.delete(cache.keys().next().value!);
    cache.set(key, data);
  }
  return data;
}
