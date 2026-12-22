import { useEffect, useRef, useState } from "react";
import { parsePin } from "../fields";
import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap, CircleMarker } from "leaflet";
import { koreaMap } from "./maps";
import { LocateFixed } from "lucide-react";

export function MeetingPoint({
  pin = "",
  vicinity = "",
  onChange,
}: {
  pin?: string;
  vicinity?: string;
  onChange?: (value: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null),
    map = useRef<LeafletMap | null>(null),
    marker = useRef<CircleMarker | null>(null);
  const km = useRef<kakao.maps.Map | null>(null),
    dot = useRef<kakao.maps.Marker | null>(null);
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
        if (key !== attempt.current || (!map.current && !km.current)) return;
        setLocating(false);
        if (km.current) {
          km.current.setLevel(2);
          km.current.setCenter(
            new kakao.maps.LatLng(coords.latitude, coords.longitude),
          );
        }
        map.current?.setView([coords.latitude, coords.longitude], 17, {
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
    let cleanup = () => {};
    const resize = new ResizeObserver(() => {
      km.current?.relayout();
      map.current?.invalidateSize();
    });
    if (box.current) resize.observe(box.current);
    void koreaMap().then(async (enabled) => {
      if (disposed || !box.current) return;
      if (enabled)
        try {
          const p = parsePin(pin);
          const m = new kakao.maps.Map(box.current, {
            center: new kakao.maps.LatLng(
              ...(p ?? ([37.5665, 126.978] as [number, number])),
            ),
            level: p ? 3 : 6,
          });
          km.current = m;
          const click = (e: { latLng: kakao.maps.LatLng }) =>
            callback.current?.(
              `${e.latLng.getLat().toFixed(6)},${e.latLng.getLng().toFixed(6)}`,
            );
          const drag = () => {
            attempt.current++;
            setLocating(false);
            say("");
          };
          kakao.maps.event.addListener(m, "click", click);
          kakao.maps.event.addListener(m, "dragstart", drag);
          m.addControl(
            new kakao.maps.ZoomControl(),
            kakao.maps.ControlPosition.RIGHT,
          );
          cleanup = () => {
            kakao.maps.event.removeListener(m, "click", click);
            kakao.maps.event.removeListener(m, "dragstart", drag);
          };
          if (callback.current && !p && !vicinity) locate();
          setReady(true);
          return;
        } catch {
          km.current = null;
          box.current.replaceChildren();
        }
      await import("leaflet")
        .then((L) => {
          if (disposed || !box.current) return;
          const point = parsePin(pin);
          const m = L.map(box.current, { scrollWheelZoom: false }).setView(
            point ?? [37.5665, 126.978],
            point ? 16 : 12,
          );
          map.current = m;
          if (callback.current && !point && !vicinity) locate();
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
            fillColor: "#111111",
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
    });
    return () => {
      disposed = true;
      resize.disconnect();
      cleanup();
      km.current = null;
      dot.current = null;
      attempt.current++;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);
  useEffect(() => {
    const area = parsePin(vicinity);
    if (ready && area && !pin) {
      attempt.current++;
      setLocating(false);
      say("");
      marker.current?.remove();
      dot.current?.setMap(null);
      map.current?.setView(area, 15, { animate: false });
      if (km.current) {
        km.current.setLevel(5);
        km.current.setCenter(new kakao.maps.LatLng(...area));
      }
      return;
    }
    if (ready && km.current) {
      const p = parsePin(pin);
      dot.current?.setMap(null);
      if (p) {
        attempt.current++;
        setLocating(false);
        say("");
        const position = new kakao.maps.LatLng(...p);
        km.current.setCenter(position);
        km.current.setLevel(3);
        dot.current = new kakao.maps.Marker({ map: km.current, position });
      }
      return;
    }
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
  }, [pin, ready, vicinity]);
  return (
    <>
      <p className="note" role="status">
        {!ready
          ? "지도를 불러오는 중…"
          : km.current
            ? "카카오맵"
            : "카카오맵에 연결되지 않아 대체 지도(OpenStreetMap)를 표시해요."}
      </p>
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
              const center = km.current?.getCenter() as
                kakao.maps.LatLng | undefined;
              if (center)
                return onChange(
                  `${center.getLat().toFixed(6)},${center.getLng().toFixed(6)}`,
                );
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
