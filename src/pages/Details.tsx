import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, Maximize2, MapPin, X, Camera, Pin } from "lucide-react";
import type { Rally } from "./events";
import { MeetingPoint } from './MeetingPoint';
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
        {e.host} · {e.custom ? e.custom.kind + " 주최" : "예시 집회"}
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
  const h = e.hour;
  const d = e.custom;
  if (d)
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
        <strong>{e.reported ? "경찰 신고 완료" : "미신고"} · 예시</strong>
        <p>#{e.tags.replaceAll(" ", " #")}</p>예상 날씨 · 맑음 3°C, 강수 확률
        10%
        <br />
        미세먼지 · 보통
      </div>
      <h3>타임테이블</h3>
      {[
        "집결 및 사전 행사",
        "개회사와 시민 자유발언",
        "함께 부르는 노래와 공연",
        e.tags.includes("행진") ? "거리 행진 및 마무리" : "참여 소감과 마무리",
      ].map((x, i) => (
        <div className="time" key={x}>
          <b>
            {
              [
                `${h}:00 ~ ${h}:30`,
                `${h}:30 ~ ${h + 1}:30`,
                `${h + 1}:30 ~ ${h + 2}:00`,
                `${h + 2}:00 ~ ${h + 3}:00`,
              ][i]
            }
          </b>
          {x}
        </div>
      ))}
      <h3>준비물과 드레스코드</h3>
      <p>
        검은색 겉옷을 입고 오세요. 보조배터리, 따뜻한 물, 돗자리
        {e.tags.includes("응원봉") ? "와 응원봉을" : "를"} 챙겨 주세요. 비가
        오면 우산 대신 우비를 권해요.
      </p>
      <p>현장 제공 · 손피켓과 핫팩을 선착순으로 나눠 드려요.</p>
      <h3>주의사항과 비상 연락망</h3>
      <p>질서유지선을 지키고 경찰과 진행요원의 안내를 따라 주세요.</p>현장 총괄
      · 010-XXXX-XXXX
      <br />
      법률 지원 · 02-XXXX-XXXX
    </>
  );
}
const songs = [
  [
    "빛이 모이면",
    "작은 불빛 하나가 길을 비춰요\n서로의 손을 잡고 나란히 걸어요\n바람이 불어도 꺼지지 않게\n우리의 빛을 모아 내일을 열어요",
  ],
  [
    "같은 걸음",
    "한 걸음 두 걸음 발을 맞춰요\n너의 목소리에 내 노래를 실어요\n멀리서 가까이 여기 모인 우리\n오늘의 이 길을 함께 걸어요",
  ],
];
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
      {e.custom && !e.call && <p>등록된 구호가 없어요.</p>}
      {[
        [e.call, e.response],
        ["우리의 목소리", "함께 외쳐요"],
      ]
        .slice(0, e.custom ? (e.call ? 1 : 0) : 2)
        .map(([a, b]) => (
          <div className="block chant" key={a}>
            <b>선창</b> {a}!　<b>후창</b> {b}! · 3회 반복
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
      <h3>{e.custom ? "예시 노래" : "함께 부를 노래"}</h3>
      {songs.map(([title, lyrics], i) => (
        <details key={title}>
          <summary>{title} · 가사와 미리듣기</summary>
          <p style={{ whiteSpace: "pre-line" }}>{lyrics}</p>
          <audio
            aria-label={title + " 예시 멜로디"}
            controls
            preload="none"
            src={`/tune${i}.wav`}
          />
        </details>
      ))}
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
const filters = ["화장실", "의무실", "보관·분실물", "대중교통"];
function MapPanel({ e }: { e: Rally }) {
  if (e.custom)
    return (
      <>
        <h3>집결지</h3>
        <p>{e.place}</p>
        {e.custom.pin&&<MeetingPoint pin={e.custom.pin}/>}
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
      </>
    );
  const [f, F] = useState(0),
    march = e.tags.includes("행진");
  return (
    <>
      <h3>집결지{march ? "와 행진 코스" : ""} · 예시 약도</h3>
      <p className="meta">
        <MapPin />
        <strong>{e.place}</strong>
      </p>
      <svg
        viewBox="0 0 420 210"
        role="img"
        aria-label={"예시 약도: " + filters[f]}
        className="map"
      >
        <rect width="420" height="210" fill="#ecebe5" />
        <path fill="#c7e6cb" d="M0 0H130V75H0ZM254 104H420V210H254Z" />
        <path
          stroke="white"
          strokeWidth="14"
          fill="none"
          d="M0 80H420M0 154H420M80 0V210M165 0V210M251 0V210M342 0V210"
        />
        {march && (
          <>
            <path
              d="M80 154H165V80H342"
              fill="none"
              stroke="#ff641c"
              strokeWidth="6"
            />
            <path
              fill="#ff641c"
              d="M120 145l14 9-14 9ZM156 122l9-14 9 14ZM241 71l14 9-14 9Z"
            />
            <circle cx="342" cy="80" r="8" fill="#282c38" />
            <text x="321" y="60">
              도착
            </text>
            <text x="146" y="60">
              광장
            </text>
          </>
        )}
        <circle
          cx="80"
          cy="154"
          r="10"
          fill="#ff641c"
          stroke="white"
          strokeWidth="3"
        />
        <text x="59" y="185">
          집결지
        </text>
        <g
          transform={`translate(${[76, 202, 243, 340][f]} ${[80, 154, 154, 154][f]})`}
        >
          <rect
            x="-52"
            y="-36"
            width="104"
            height="31"
            rx="10"
            fill="#215daf"
          />
          <circle r="6" fill="#215daf" />
          <text y="-15" textAnchor="middle" fill="white">
            {filters[f]}
          </text>
        </g>
      </svg>
      {march && <p>집결지 → 중앙 광장 → 도착지 · 약 40분</p>}
      <div className="filters">
        {filters.map((x, i) => (
          <button key={x} aria-pressed={i === f} onClick={() => F(i)}>
            {x}
          </button>
        ))}
      </div>
      <div className="block">
        {
          [
            "집결지 북쪽 사거리의 개방 화장실을 이용해 주세요.",
            "광장 남쪽 의무실 옆에 구급차가 대기해요.",
            "본부석에서 물품 보관과 분실물 접수를 도와드려요.",
            "지하철 막차 23:40 · 버스는 광장 남쪽 임시 정류장으로 우회해요.",
          ][f]
        }
      </div>
      <h3>통제 안내 · 예시</h3>
      <p>
        행사 중 광장 앞 도로의 차량 진입을 제한해요. 출구가 혼잡하면 현장 안내에
        따라 이동해 주세요.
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
          <Pin size={16} /> 주최 측 고정 공지{!e.custom && " · 예시"}
        </strong>
        <p>
          {e.custom
            ? e.custom.notice || "공지사항이 없어요."
            : "집결지 앞 계단이 혼잡해요. 통행로를 비워 주세요."}
        </p>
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
      {!e.custom &&
        [
          "계단 옆에 자리가 있어요!",
          "개방 화장실 줄이 짧아요.",
          "바람이 많이 불어요. 목도리 챙기세요.",
        ].map((m, i) => (
          <div className="post" key={m}>
            익명 {i + 1} · 예시<p>{m}</p>
          </div>
        ))}
    </>
  );
}
