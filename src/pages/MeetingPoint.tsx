import { useEffect, useRef, useState } from "react";
import { parsePin } from "../fields";
import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap, CircleMarker } from "leaflet";
import { LocateFixed } from "lucide-react";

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
  const [locating, setLocating] = useState(false),
    [message, say] = useState("");
  const attempt = useRef(0);
  function locate() {
    if (!navigator.geolocation) {
      say("이 브라우저에서는 위치를 사용할 수 없어요.");
      return;
    }
    const key = ++attempt.current;
    setLocating(true);
    say("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (key !== attempt.current || !map.current) return;
        setLocating(false);
        map.current.setView([coords.latitude, coords.longitude], 17, {
          animate: false,
        });
        say("현재 위치를 중심으로 이동했어요. 집결지를 눌러 확정해 주세요.");
      },
      (err) => {
        if (key !== attempt.current) return;
        setLocating(false);
        say(
          err.code === 1
            ? "기기와 브라우저의 위치 권한을 허용하거나 주소로 검색해 주세요."
            : "현재 위치를 찾지 못했어요. 주소나 지도에서 선택해 주세요.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }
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
        if (callback.current && !point) locate();
        m.on("dragstart", () => {
          attempt.current++;
          setLocating(false);
          say("");
        });
        m.zoomControl
          .getContainer()
          ?.querySelectorAll("a")
          .forEach((a, i) => {
            a.title = i ? "축소" : "확대";
            a.setAttribute("aria-label", a.title);
          });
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
      attempt.current++;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);
  useEffect(() => {
    if (!ready || !marker.current || !map.current) return;
    const point = parsePin(pin);
    if (point) {
      attempt.current++;
      setLocating(false);
      say("");
      marker.current.setLatLng(point).addTo(map.current);
      map.current.setView(point, Math.max(16, map.current.getZoom()), {
        animate: false,
      });
    } else marker.current.remove();
  }, [pin, ready]);
  return (
    <>
      <div ref={box} className="meeting-map" aria-label="집결지 지도" />
      {onChange && message && (
        <p role="status" className="note">
          {message}
        </p>
      )}
      {error && (
        <p role="alert">지도를 불러오지 못했어요. 연결 상태를 확인해 주세요.</p>
      )}
      {onChange && (
        <div className="tools">
          <button type="button" onClick={locate} disabled={!ready || locating}>
            <LocateFixed size={16} style={{ display: "inline" }} />{" "}
            {locating ? "위치 확인 중…" : "현재 위치"}
          </button>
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
