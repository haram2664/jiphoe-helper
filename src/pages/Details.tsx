import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, Maximize2, X, Camera, Pin } from "lucide-react";
import type { Rally } from "./events";
import { MeetingPoint } from "./MeetingPoint";
const tabs = ["기본정보", "구호/노래", "지도/편의", "실시간 소통"];
export default function Details({
  e,
  footer,
  tools,
}: {
  e: Rally;
  footer: ReactNode;
  tools: ReactNode;
}) {
  const [tab, T] = useState(0),
    area = useRef<HTMLDivElement>(null);
  return (
    <>
      <h2>{e.title}</h2>
      <div className="host">
        {e.host} · {e.kind} 주최
      </div>
      <div className="tabs">
        {tabs.map((x, i) => (
          <button
            key={x}
            aria-pressed={i === tab}
            onClick={() => {
              T(i);
              area.current?.scrollTo(0, 0);
            }}
          >
            {x}
          </button>
        ))}
      </div>
      <div ref={area} className="panel">
        {
          [
            <>
              {tools}
              <Basic e={e} />
            </>,
            <Songs e={e} />,
            <MapPanel e={e} />,
            <Feed e={e} />,
          ][tab]
        }
      </div>
      <footer>{footer}</footer>
    </>
  );
}
function Basic({ e }: { e: Rally }) {
  const d = e.custom;
  return (
    <>
      <h3>한눈에 보기</h3>
      <p>
        {e.date}
        <br />
        {e.place}
        <br />
        {e.goal}
      </p>
      <div className="block">
        신고 미확인 · 참여 예상 {d.expected}명 ·{" "}
        {d.closed ? "모집 마감" : "모집 중"}
      </div>
      {[
        ["주최 측 공지", d.notice],
        ["타임테이블", d.schedule],
        ["준비물", d.items],
        ["행진 경로", d.route],
      ].map(([title, value]) =>
        value ? (
          <div key={title}>
            <h3>{title}</h3>
            <p className="multiline">{value}</p>
          </div>
        ) : null,
      )}
    </>
  );
}
function poster(a: string, b: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 1000;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#17181d";
  ctx.fillRect(0, 0, 1600, 1000);
  ctx.font = "bold 172px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "white";
  ctx.fillText(a, 800, 425, 1480);
  ctx.fillStyle = "#ffce61";
  ctx.fillText(b, 800, 695, 1480);
  const link = document.createElement("a");
  link.href = canvas.toDataURL();
  link.download = a + ".png";
  link.click();
}
function Songs({ e }: { e: Rally }) {
  const [board, B] = useState<string[]>([]),
    dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <h3>대표 구호</h3>
      {!e.call && <p>등록된 구호가 없어요.</p>}
      {(e.call ? [[e.call, e.response]] : []).map(([a, b]) => (
        <div className="block chant" key={a}>
          <b>선창</b> {a}!　<b>후창</b> {b}!
          <div className="actions">
            <button
              className="btn primary"
              onClick={() => {
                B([a, b]);
                dialog.current?.showModal();
              }}
            >
              <Maximize2 size={16} />
              전광판 모드
            </button>
            <button className="btn" onClick={() => poster(a, b)}>
              <Download size={16} />
              피켓 저장
            </button>
          </div>
        </div>
      ))}
      <h3>함께 부를 노래</h3>
      {e.songUrl ? (
        <a
          className="warm"
          target="_blank"
          rel="noopener noreferrer nofollow"
          href={e.songUrl}
        >
          {e.songTitle || "노래 듣기"} ↗
        </a>
      ) : (
        <p>{e.songTitle || "등록된 노래가 없어요."}</p>
      )}
      <dialog className="board" ref={dialog}>
        <button
          aria-label="전광판 닫기"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        {board[0]}!<br />
        <strong>{board[1]}!</strong>
      </dialog>
    </>
  );
}
function MapPanel({ e }: { e: Rally }) {
  return (
    <>
      <h3>집결지</h3>
      <p>{e.place}</p>
      {e.custom.pin && <MeetingPoint pin={e.custom.pin} />}
      <a
        className="warm"
        target="_blank"
        rel="noreferrer"
        href={"https://map.naver.com/p/search/" + encodeURIComponent(e.place)}
      >
        지도에서 위치 검색
      </a>
      <h3>행진 경로</h3>
      <p className="multiline">{e.custom.route || "등록된 경로가 없어요."}</p>
      <h3>편의시설과 교통</h3>
      <p className="multiline">
        {e.facilities || "아직 등록된 안내가 없어요."}
      </p>
    </>
  );
}
type Report = { id: number; message: string; created: number };
function Feed({ e }: { e: Rally }) {
  const [rows, R] = useState<Report[]>([]),
    [text, T] = useState(""),
    [photo, P] = useState(""),
    [error, E] = useState(""),
    [busy, D] = useState(false);
  const url = "/api/reports/" + e.id;
  async function load() {
    try {
      const res = await fetch(url);
      if (!res.ok) throw Error();
      R(await res.json());
      E((old) => (old === "제보를 불러오지 못했어요." ? "" : old));
    } catch {
      E("제보를 불러오지 못했어요.");
    }
  }
  useEffect(() => {
    void load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [url]);
  async function send() {
    D(true);
    E("");
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      if (!res.ok) throw Error();
      const { id } = await res.json();
      if (photo)
        try {
          localStorage.setItem("photo" + e.id + "-" + id, photo);
        } catch {
          E("글을 올렸지만 이 기기에 사진을 저장할 공간이 없어요.");
        }
      T("");
      P("");
      await load();
    } catch {
      E("제보를 올리지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      D(false);
    }
  }
  async function image(file: File) {
    try {
      const bmp = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const s = Math.min(720 / Math.max(bmp.width, bmp.height), 1);
      canvas.width = bmp.width * s;
      canvas.height = bmp.height * s;
      canvas
        .getContext("2d")!
        .drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      P(canvas.toDataURL("image/jpeg", 0.77));
    } catch {
      E("사진을 열 수 없어요. 다른 사진을 선택해 주세요.");
    }
  }
  return (
    <>
      <div className="block pin">
        <strong>
          <Pin size={16} /> 주최 측 고정 공지
        </strong>
        <p className="multiline">{e.notice || "등록된 공지가 없어요."}</p>
      </div>
      <h3>익명 제보</h3>
      <textarea
        maxLength={300}
        aria-label="제보 내용"
        value={text}
        onChange={(a) => T(a.target.value)}
        placeholder="현장 소식을 알려 주세요…"
      />
      <div className="sample">
        글은 모두에게 공개되고 사진은 이 브라우저에만 저장돼요.
      </div>
      {photo && (
        <>
          <img className="photo" src={photo} alt="첨부할 사진" />
          <button onClick={() => P("")}>사진 빼기</button>
        </>
      )}
      <div className="actions">
        <label className="btn">
          <Camera size={18} />
          사진 선택
          <input
            className="sr-only"
            type="file"
            accept="image/*"
            onChange={(a) => {
              const file = a.target.files?.[0];
              if (file) void image(file);
              a.target.value = "";
            }}
          />
        </label>
        <button
          className="btn primary"
          disabled={busy || !text.trim()}
          onClick={send}
        >
          {busy ? "올리는 중…" : "제보 올리기"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {rows.map((row) => {
        const src = localStorage.getItem("photo" + e.id + "-" + row.id);
        return (
          <div className="post" key={row.id}>
            익명 {row.id} ·{" "}
            {Date.now() - row.created < 60000
              ? "방금 전"
              : new Date(row.created).toLocaleString("ko-KR")}
            <p>{row.message}</p>
            {src && (
              <img
                src={src}
                alt="이 기기에 저장된 제보 사진"
                className="photo"
              />
            )}
          </div>
        );
      })}
      {!rows.length && !error && <p>아직 등록된 제보가 없어요.</p>}
    </>
  );
}
