import { Support } from "./Support";
import {ReportAssist} from './RallyAi';
import {masked} from '../rallyAi';
import { Civic, Votes, LinkTools } from "./Civic";
import { useContext } from "react";
import { request } from "./community";
import { checkLabel } from "../fields";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, Maximize2, X, Pin } from "lucide-react";
import type { Rally } from "./events";
import { MeetingPoint } from "./MeetingPoint";
import { Program } from "./Program";
import { goalOf } from "./RallyIcons";
import {Cover} from './Cover';
import { useTabField } from "./workspace";
export default function Details({
  showHistory,
  e,
  footer,
  tools,
}: {
  showHistory: boolean;
  e: Rally;
  footer: ReactNode;
  tools: ReactNode;
}) {
  const tabs = [
    "기본정보",
    "주장발표",
    "구호/노래",
    "지도/편의",
    "실시간 소통",
    ...(e.support === "test"
      ? ["후원"]
      : showHistory || e.mine
        ? ["후원 내역"]
        : []),
  ];
  const [savedTab, T] = useTabField("detailTab" + e.id, 0),
    tab = tabs[savedTab] ? savedTab : 0,
    area = useRef<HTMLDivElement>(null);
  return (
    <>
      <h2>{e.title}</h2>
      <div className="host">
        {e.host} · {e.kind} 주최
      </div>
      <div className="tabs">
        {tabs.map(
          (x, i) =>
            x && (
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
            ),
        )}
      </div>
      <div ref={area} className="panel">
        {
          [
            <>
              {tools}
              <Basic e={e} />
            </>,
            <Program e={e} />,
            <>
              <Votes e={e} />
              <Songs e={e} />
            </>,
            <MapPanel e={e} />,
            <Feed e={e} />,
            <Support e={e} />,
          ][tab]
        }
      </div>
      <footer>{footer}</footer>
    </>
  );
}
function Basic({ e }: { e: Rally }) {
  const d = e.custom;
  const { load } = useContext(Civic),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const result = e.check?.result;
  async function compare() {
    setBusy(true);
    setError("");
    try {
      await request("/police/" + e.id, {});
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {e.cover&&<div className="cover-full"><Cover source={e.cover}/></div>}
      <h3>한눈에 보기</h3>
      <p>
        {e.date}
        <br />
        {e.place}
        <br />
        {e.goal}
      </p>
      <div className="block">
        <strong>{checkLabel(e.check)}</strong> ·{" "}
        {d.expected &&
          !["개인 집회", "1인 시위"].includes(d.mode) &&
          `참여 예상 ${Number(d.expected).toLocaleString()}명 · `}
        {d.closed ? "모집 마감" : "모집 중"}
        {goalOf(e) > 0 && (
          <p>
            최초 참여 목표 {goalOf(e).toLocaleString()}명
          </p>
        )}
        {e.check?.confirmed && (
          <p>
            관리자가 경찰 신고 접수증을 확인했어요. ·{" "}
            {new Date(e.check.confirmed).toLocaleDateString("ko-KR", {
              timeZone: "Asia/Seoul",
            })}
          </p>
        )}
        {result && (
          <p role="status">
            {result.status === "match"
              ? `경찰 일정 일치 · ${result.line}`
              : result.status === "different"
                ? "공개 일정에서 일치하는 집회를 찾지 못했어요."
                : result.status === "missing"
                  ? "최근 공개 목록에 해당 날짜가 없어요."
                  : "일정 형식이나 날짜 범위 때문에 대조하지 못했어요."}
          </p>
        )}
        {e.check?.checked && (
          <p className="note">
            대조 시각{" "}
            {new Date(e.check.checked).toLocaleString("ko-KR", {
              timeZone: "Asia/Seoul",
            })}
          </p>
        )}
        {(!e.check?.confirmed || result) && (
          <p className="note">
            {e.policeSchedule ? '경찰청 공개 공지에서 가져온 일정이에요.' : '서울경찰청의 최근 주요 집회만 대조해요.'} AI 대조 결과는 신고 접수
            증명이 아니에요.
          </p>
        )}
        <div className="tools">
          {e.mine && (
            <button disabled={busy} onClick={compare}>
              {busy
                ? "경찰 일정 대조 중…"
                : result
                  ? "AI로 다시 대조"
                  : "AI로 경찰 일정 대조"}
            </button>
          )}
          <a
            href={result?.source || "https://www.smpa.go.kr/user/nd54882.do"}
            target="_blank"
            rel="noreferrer"
          >
            경찰 일정 원문
          </a>
        </div>
        {error && <p role="alert">{error}</p>}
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
  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 0, 1600, 1000);
  ctx.font = "bold 172px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "white";
  ctx.fillText(a, 800, 425, 1480);
  ctx.fillStyle = "#ffffff";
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
      {e.call && <h3>주최자 구호 · 선창과 후창</h3>}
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
    [text, T] = useTabField("report" + e.id, ""),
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
      if (!res.ok) throw Error((await res.json()).error);
      T("");
      await load();
    } catch (e) {
      E((e as Error).message);
    } finally {
      D(false);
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
      <div className="sample">제보는 모두에게 공개돼요. 실명과 연락처는 빼 주세요.</div>
      {masked(text)!==text&&<p role="status">번호·이메일을 가려서 올려요: {masked(text)}</p>}
      <div className="actions">
        <button
          className="btn primary"
          disabled={busy || !text.trim()}
          onClick={send}
        >
          {busy ? "올리는 중…" : "제보 올리기"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!!rows.length&&<ReportAssist key={`${e.id}:${rows[0].id}:${rows.length}`} e={e} count={rows.length}/>}
      {rows.map((row) => {
        return (
          <div className="post" id={'report-'+row.id} tabIndex={-1} key={row.id}>
            익명 {row.id} ·{" "}
            {Date.now() - row.created < 60000
              ? "방금 전"
              : new Date(row.created).toLocaleString("ko-KR")}
            <p>{row.message}</p>
            <LinkTools target="report" id={row.id} title="제보" />
          </div>
        );
      })}
      {!rows.length && !error && <p>아직 등록된 제보가 없어요.</p>}
    </>
  );
}
