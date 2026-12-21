import { useEffect, useRef, useState } from "react";
import { parsePin } from "../fields";
import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap, CircleMarker } from "leaflet";

export function MeetingPoint({
  pin = "",
  onChange,
}: {
  pin?: string;
  onChange?: (value: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null),
    map = useRef<LeafletMap | null>(null),
    marker = useRef<CircleMarker | null>(null);
  const [ready, setReady] = useState(false),
    [error, fail] = useState(false);
  const callback = useRef(onChange);
  callback.current = onChange;
  useEffect(() => {
    let disposed = false;
    import("leaflet")
      .then((L) => {
        if (disposed || !box.current) return;
        const point = parsePin(pin);
        const m = L.map(box.current, { scrollWheelZoom: false }).setView(
          point ?? [37.5665, 126.978],
          point ? 16 : 12,
        );
        map.current = m;
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
        })
          .on("tileerror", () => fail(true))
          .on("tileload", () => fail(false))
          .addTo(m);
        marker.current = L.circleMarker(m.getCenter(), {
          radius: 9,
          color: "#fff",
          weight: 3,
          fillColor: "#ff591c",
          fillOpacity: 1,
          interactive: false,
        });
        if (callback.current)
          m.on("click", ({ latlng }) =>
            callback.current?.(
              `${latlng.lat.toFixed(6)},${latlng.wrap().lng.toFixed(6)}`,
            ),
          );
        setReady(true);
      })
      .catch(() => fail(true));
    return () => {
      disposed = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);
  useEffect(() => {
    if (!ready || !marker.current || !map.current) return;
    const point = parsePin(pin);
    if (point) marker.current.setLatLng(point).addTo(map.current);
    else marker.current.remove();
  }, [pin, ready]);
  return (
    <>
      <div ref={box} className="meeting-map" aria-label="집결지 지도" />
      {error && (
        <p role="alert">지도를 불러오지 못했어요. 연결 상태를 확인해 주세요.</p>
      )}
      {onChange && (
        <div className="tools">
          <button
            type="button"
            onClick={() => {
              const p = map.current?.getCenter().wrap();
              if (p) onChange(`${p.lat.toFixed(6)},${p.lng.toFixed(6)}`);
            }}
          >
            지도 중심으로 지정
          </button>
          {pin && (
            <button type="button" onClick={() => onChange("")}>
              위치 지우기
            </button>
          )}
        </div>
      )}
    </>
  );
}
