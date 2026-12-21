/// <reference types="kakao.maps.d.ts" />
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
    const timer = setTimeout(() => resolve(false), 9000);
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
      .replace(/[\s·()]/g, "")
      .replace(/i-?park/g, "아이파크");
  const label = normalize(item.label);
  const parts = query.trim().split(/\s+/);
  return parts.every((part) => {
    const word = normalize(part);
    if (
      item.approximate &&
      word.endsWith("구") &&
      parts.some((p) => p.endsWith("시")) &&
      !item.address.split(/\s+/).some((p) => p.endsWith("구"))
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
    typeof kakao === "undefined"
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
  signal.throwIfAborted();
  if (!data.length) {
    const fallbackKey = reverse
      ? key
      : "q=" + encodeURIComponent(value.replace(/아이파크/g, " I-PARK").trim());
    const response = await fetch("/api/places?" + fallbackKey, { signal });
    if (!response.ok) throw Error();
    data = await response.json();
    if (!reverse) data = data.filter((item) => matches(value, item));
    const road = !reverse && value.match(/^(.+(?:로|길))\s+\d+(?:-\d+)?$/);
    if (!data.length && road) {
      const nearby = await fetch(
        "/api/places?q=" + encodeURIComponent(road[1]),
        { signal },
      );
      if (nearby.ok)
        data = ((await nearby.json()) as Result[])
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
      (item, i) => data.findIndex((other) => other.label === item.label) === i,
    );
  }
  if (data.length) {
    if (cache.size >= 40) cache.delete(cache.keys().next().value!);
    cache.set(key, data);
  }
  return data;
}
