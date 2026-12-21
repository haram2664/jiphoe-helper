import { useEffect, useRef, useState } from "react";
import { MapPin, Search, MapPinned, ChevronDown } from "lucide-react";
import { MeetingPoint } from "./MeetingPoint";

import { lookup, previewWithoutKakao, retryKakao, type Result } from "./maps";
export function PlaceField({
  place,
  pin = "",
  change,
  label = "집결 장소",
  map = true,
}: {
  place: string;
  pin?: string;
  change: (place: string, pin: string) => void;
  label?: string;
  map?: boolean;
}) {
  const [query, Q] = useState(""),
    [nearby, setNearby] = useState(""),
    [results, R] = useState<Result[]>([]),
    [status, S] = useState(""),
    [open, O] = useState(false),
    [mapVersion, setMapVersion] = useState(0),
    [connecting, setConnecting] = useState(false),
    [showSetup, setShowSetup] = useState(false),
    [current, C] = useState(-1),
    [retry, T] = useState(0);
  const input = useRef<HTMLInputElement>(null),
    mapArea = useRef<HTMLDivElement>(null),
    pending = useRef(false),
    composing = useRef(false);
  const revision = useRef(0),
    latest = useRef(change);
  latest.current = change;
  const geo = useRef<AbortController | null>(null);
  useEffect(() => () => geo.current?.abort(), []);
  async function locate(p: string) {
    pending.current = false;
    run("");
    const n = revision.current;
    change("", p);
    if (!p) return;
    S("선택한 위치의 주소를 찾고 있어요…");
    try {
      const ctl = (geo.current = new AbortController());
      const list = await lookup(p, true, ctl.signal);
      if (n !== revision.current) return;
      const address = list[0]?.label;
      if (!address) throw Error();
      latest.current(address.slice(0, 100), p);
      S(`선택한 위치 · ${address} (${list[0].source || "주변 주소"})`);
    } catch {
      if (n === revision.current)
        S("주소를 찾지 못했어요. 핀은 유지했으니 주소를 직접 입력해 주세요.");
    }
  }
  const run = (q: string) => {
    setNearby("");
    geo.current?.abort();
    revision.current++;
    Q(q);
    R([]);
    S("");
    C(-1);
  };
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(
      async () => {
        S("주소를 찾고 있어요…");
        try {
          const data = await lookup(q, false, abort.signal);
          if (abort.signal.aborted) return;
          R(data);
          S(
            data.length
              ? ""
              : "입력한 장소와 일치하는 결과가 없어요. 시·군·구와 도로명 주소를 함께 입력해 주세요.",
          );
        } catch {
          if (!abort.signal.aborted)
            S(
              "주소 검색이 지연되고 있어요. 직접 입력하거나 다시 검색해 주세요.",
            );
        }
      },
      pending.current ? 0 : 350,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, retry]);
  function select(r: Result, keep = false) {
    const approximate = map && r.approximate;
    change(
      approximate || (keep && !r.source) ? place : r.label.slice(0, 100),
      approximate ? "" : r.pin,
    );
    run("");
    if (approximate) {
      setNearby(r.pin);
      S(
        `건물 번호를 찾지 못해 ${r.label} 부근을 표시했어요. 지도에서 정확한 지점을 눌러 주세요.`,
      );
    } else if (map) S(`검색한 위치 · ${r.label}`);
    pending.current = false;
    if (map) {
      O(true);
      requestAnimationFrame(() =>
        mapArea.current?.scrollIntoView({ block: "nearest" }),
      );
    }
  }
  function chooseResult() {
    pending.current = false;
    if (current >= 0 && results[current]) return select(results[current]);
    if (map && results.every((r) => r.approximate)) {
      const coords = results.map((r) => r.pin.split(",").map(Number));
      const [lat, lon] = coords[0];
      if (coords.every(([y, x]) => Math.hypot(y - lat, x - lon) < 0.016)) {
        const mid = [0, 1]
          .map((i) => coords.reduce((sum, p) => sum + p[i], 0) / coords.length)
          .join(",");
        return select({
          ...results[0],
          pin: mid,
          label: place.replace(/\d+(?:-\d+)?\s*$/, "").trim(),
        });
      }
    }
    if (results.length === 1 && !results[0].approximate)
      return select(results[0], true);
    S("주소를 확인하고 목록에서 집결지를 선택해 주세요.");
  }
  useEffect(() => {
    if (pending.current && results.length) chooseResult();
  }, [results]);
  function search() {
    if (!place.trim() || place.trim().length < 2) {
      S("두 글자 이상 입력해 주세요.");
      input.current?.focus();
      return;
    }
    if (results.length) chooseResult();
    else {
      pending.current = true;
      run(place);
      T((n) => n + 1);
    }
  }
  return (
    <div className="place-field" data-pinned={!!pin}>
      <label>
        {label} *
        <input
          name={map ? "place" : "meetPlace"}
          ref={input}
          required
          autoComplete="off"
          value={place}
          maxLength={100}
          placeholder="도로명, 건물명 또는 지하철역 검색"
          role="combobox"
          aria-expanded={!!results.length}
          aria-controls="place-results"
          aria-activedescendant={current >= 0 ? "place-" + current : undefined}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={(e) => {
            composing.current = false;
            run(e.currentTarget.value);
          }}
          onChange={(e) => {
            pending.current = false;
            const value = e.target.value;
            change(
              value,
              pin && (!place || value.startsWith(place + " ")) ? pin : "",
            );
            run(composing.current ? "" : value);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && (results.length || query)) {
              e.preventDefault();
              e.stopPropagation();
              run("");
            }
            if (e.key === "Enter") {
              e.preventDefault();
              search();
            }
            if (results.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              C(
                (current +
                  (e.key === "ArrowDown" ? 1 : results.length - 1) +
                  results.length) %
                  results.length,
              );
            }
          }}
        />
      </label>
      {results.length > 0 && (
        <div
          className="suggestions"
          role="listbox"
          id="place-results"
          aria-label="주소 추천"
        >
          {results.map((r, i) => (
            <button
              key={r.label}
              type="button"
              id={"place-" + i}
              role="option"
              aria-selected={current === i}
              onClick={() => select(r)}
            >
              <MapPin size={16} />
              <span>
                {r.name && <strong>{r.name}</strong>}
                {r.address || r.label}
                {r.approximate && " · 도로 주변만 보기"}
              </span>
            </button>
          ))}
          <small>
            주소 검색 · {results[0].source || "Photon / © OpenStreetMap"}
          </small>
        </div>
      )}
      {map && query && (
        <small className="note">집결지의 공개 주소만 입력해 주세요.</small>
      )}
      {map &&
        (open ||
          (query &&
            status &&
            !results.length &&
            !status.includes("찾고 있어요"))) &&
        previewWithoutKakao() && (
          <div className="note">
            <button
              type="button"
              aria-expanded={showSetup}
              onClick={() => setShowSetup(!showSetup)}
            >
              <u>미리보기 카카오맵 연결 설정</u>
            </button>
            {showSetup && (
              <>
                <p>
                  카카오 개발자센터의 앱 → 플랫폼 키 → JavaScript 키 →
                  JavaScript SDK 도메인에 아래 주소를 추가한 뒤 다시 연결해
                  주세요.
                </p>
                <input
                  aria-label="등록할 미리보기 도메인"
                  readOnly
                  value={location.origin}
                  onClick={(e) => e.currentTarget.select()}
                />
                <div className="tools">
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={async () => {
                      setConnecting(true);
                      const ok = await retryKakao();
                      setConnecting(false);
                      if (!ok) {
                        S(
                          "연결되지 않았어요. 사용하는 JavaScript 키에 위 주소가 등록됐는지 확인해 주세요.",
                        );
                        return;
                      }
                      setMapVersion((v) => v + 1);
                      setShowSetup(false);
                      O(true);
                      run("");
                      if (place.trim().length >= 2) {
                        pending.current = true;
                        run(place);
                        T((n) => n + 1);
                      }
                    }}
                  >
                    {connecting ? "연결 중…" : "카카오맵 다시 연결"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      {status && !open && (
        <p role="status" className="note">
          {status}
        </p>
      )}
      {map && (
        <>
          <div className="place-controls">
            <button type="button" onClick={search}>
              <Search size={16} />
              주소로 지도 보기
            </button>
            <button
              type="button"
              onClick={() => {
                pending.current = false;
                run("");
                O(!open);
              }}
              aria-expanded={open}
            >
              <MapPinned size={16} />
              {open ? "지도 접기" : "지도에서 선택"}
              <ChevronDown size={14} />
            </button>
          </div>
          {pin && !status && (
            <div className="point-ok">
              집결지 위치를 지정했어요. 지도에서 위치를 확인해 주세요.
            </div>
          )}
          {open && (
            <div ref={mapArea}>
              <p className="note" role="status">
                {status ||
                  "지도를 눌러 집결지를 지정하세요. 선택한 지점은 공개돼요."}
              </p>
              <MeetingPoint
                key={mapVersion}
                pin={pin}
                vicinity={nearby}
                onChange={(p) => {
                  void locate(p);
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
