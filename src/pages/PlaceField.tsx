import { useEffect, useRef, useState } from "react";
import { MapPin, Search, MapPinned, ChevronDown } from "lucide-react";
import { MeetingPoint } from "./MeetingPoint";

type Result = { label: string; address: string; name: string; pin: string };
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
    [results, R] = useState<Result[]>([]),
    [status, S] = useState(""),
    [open, O] = useState(false),
    [current, C] = useState(-1),
    [retry, T] = useState(0);
  const input = useRef<HTMLInputElement>(null),
    pending = useRef(false),
    composing = useRef(false);
  const run = (q: string) => {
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
          const resp = await fetch("/api/places?q=" + encodeURIComponent(q), {
            signal: abort.signal,
          });
          const data = await resp.json();
          if (abort.signal.aborted) return;
          if (!resp.ok) throw Error(data.error);
          R(data);
          S(
            data.length
              ? ""
              : "검색 결과가 없어요. 도로명이나 건물명으로 다시 찾아보세요.",
          );
        } catch {
          if (!abort.signal.aborted)
            S(
              "주소 검색이 지연되고 있어요. 직접 입력하거나 다시 검색해 주세요.",
            );
        }
      },
      pending.current ? 0 : 450,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, retry]);
  function select(r: Result, keep = false) {
    change(keep ? place : r.label.slice(0, 100), r.pin);
    run("");
    pending.current = false;
    if (map) O(true);
  }
  useEffect(() => {
    if (pending.current && results.length) {
      select(results[0], true);
    }
  }, [results]);
  function search() {
    if (!place.trim() || place.trim().length < 2) {
      S("두 글자 이상 입력해 주세요.");
      input.current?.focus();
      return;
    }
    if (results.length) select(results[Math.max(0, current)], true);
    else {
      pending.current = true;
      run(place);
      T((n) => n + 1);
    }
  }
  return (
    <div className="place-field">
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
              pin && (!place || value.startsWith(place)) ? pin : "",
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
              if (results.length) select(results[Math.max(0, current)]);
              else search();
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
              </span>
            </button>
          ))}
          <small>주소 검색 · Photon / © OpenStreetMap</small>
        </div>
      )}
      {map && query && (
        <small className="note">
          주소 검색은 Photon을 이용해요. 집결지의 공개 주소만 입력해 주세요.
        </small>
      )}
      {status && (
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
          {pin && (
            <div className="point-ok">
              집결지 위치를 지정했어요. 지도에서 위치를 확인해 주세요.
            </div>
          )}
          {open && (
            <>
              <p className="note">
                지도를 눌러 집결지를 지정하세요. 선택한 지점은 공개돼요.
              </p>
              <MeetingPoint
                pin={pin}
                onChange={(p) => {
                  pending.current = false;
                  run("");
                  change(place, p);
                }}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
