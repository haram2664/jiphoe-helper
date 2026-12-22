import { createContext, useContext, useState, type FormEvent } from "react";
import {SocialAccounts} from './SocialAccounts';
import {
  Bookmark,
  CalendarDays,
  ChevronRight,
  Flag,
  LogOut,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  Sun,
  Moon,
  UserRound,
  UsersRound,
} from "lucide-react";
import { request, kst, slots, formatDate, displayName, type Community } from "./community";

import type { Rally } from "./events";
import { useTabField } from "./workspace";
export type Hub = {
  data: Community;
  open: (n: number, id?: number) => void;
  change: (n: number) => void;
  load: () => Promise<void>;
  target?: number;
  modal: number;
};
export const Civic = createContext<Hub>(null!);
export function useAction() {
  const { load, open, data } = useContext(Civic);
  const [busy, set] = useState(false),
    [error, E] = useState("");
  async function run(b: Record<string, unknown>, done?: (id: number) => void) {
    if (!data.login) return open(30);
    if (busy) return;
    set(true);
    E("");
    try {
      const r = await request<{ id: number }>("/act", b);
      await load();
      done?.(r.id);
    } catch (e) {
      E((e as Error).message);
      await load();
    } finally {
      set(false);
    }
  }
  return {
    busy,
    run,
    feedback: error ? (
      <p role="alert">{error}</p>
    ) : busy ? (
      <p role="status">처리 중이에요…</p>
    ) : null,
  };
}
export function MenuPanel() {
  const { change, open, data } = useContext(Civic);
  const [dark,setDark]=useState(()=>document.documentElement.dataset.ground==='dark');
  function selectTheme(next:boolean){
    const theme=next?'dark':'light';
    const root=document.documentElement;
    root.dataset.ground=theme;
    root.style.removeProperty('background-color');
    setDark(next);
    try {localStorage.setItem('candlecollect-theme',theme)} catch { /* 이 탭에서만 적용 */ }
  }
  const items = [
    ["집회 찾기", Search, 0],

    ["집회 만들기", Plus, 23],
    ["내 일정", CalendarDays, 1],
    ["저장한 집회", Bookmark, 2],
    ["내 파티", UsersRound, 24],
    ["내 프로필", UserRound, 22],
    [
      data.login ? "계정 관리 · 로그아웃" : "로그인 · 회원가입",
      data.login ? LogOut : UserRound,
      30,
    ],
    ["전체 관리자", ShieldCheck, 39],
  ] as const;
  return (
    <div className="drawer">
      <h2>메뉴</h2>
      <div role="group" aria-label="화면 모드" className="mode-picker">
        <button aria-pressed={!dark} onClick={()=>selectTheme(false)}><Sun size={17}/>라이트 모드</button>
        <button aria-pressed={dark} onClick={()=>selectTheme(true)}><Moon size={17}/>다크 모드</button>
      </div>
      {items.map(([label, Icon, n]) => (
        <button key={n} onClick={() => (n < 3 ? change(n) : open(n))}>
          <Icon size={21} />
          {label}
          <ChevronRight size={17} />
        </button>
      ))}
    </div>
  );
}
export function Account() {
  const { data, load, open } = useContext(Civic),
    [register, R] = useState(false),
    [busy, B] = useState(false),
    [msg, E] = useState("");
  async function send(path: string, body: unknown) {
    B(true);
    E("");
    try {
      await request(path, body);
      if (path === "/link") {
        if (
          localStorage.personal &&
          !localStorage.getItem("personal:" + data.login)
        )
          localStorage.setItem("personal:" + data.login, localStorage.personal);
        localStorage.setItem("linked", "1");
        E("기존 기록을 계정에 연결했어요.");
      }
      await load();
      if (path.endsWith("logout")) location.reload();
      else if (path !== "/link") {
        const next = await request<Community>("");
        if (!next.login)
          throw Error("로그인 쿠키를 허용하고 다시 시도해 주세요.");
        open(-1);
      }
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void send(
      "/account/" + (register ? "register" : "login"),
      Object.fromEntries(new FormData(e.currentTarget)),
    );
  }
  const ids = JSON.parse(localStorage.getItem("joined") || "[]") as number[];
  return (
    <div className="editor">
      <h2>{data.login ? "계정 관리" : register ? "회원가입" : "로그인"}</h2>
      {!data.login && !register && <SocialAccounts loggedIn={false}/>}
      {data.login ? (
        <>
          <h3>{data.accountProfile?.socialName||data.accountProfile?.nickname ? displayName(data) : data.login} 님</h3>
          <SocialAccounts loggedIn />
          {!localStorage.linked && (
            <div className="block">
              <p>
                이 기기에서 로그인 전에 참여·저장·주최한 집회와 파티를 현재
                계정으로 가져올 수 있어요. 본인의 기록일 때만 연결해 주세요.
              </p>
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  send("/link", {
                    tickets: Object.fromEntries(
                      ids.map((i) => [i, localStorage.getItem("ticket" + i)]),
                    ),
                    saved: JSON.parse(localStorage.getItem("saved") || "[]"),
                  })
                }
              >
                기존 기록 연결
              </button>
            </div>
          )}
          <div className="actions">
            <button className="btn" onClick={() => open(22)}>
              내 프로필
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() => send("/account/logout", {})}
            >
              로그아웃
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={submit}>
          <label>
            아이디
            <input
              required
              name="login"
              spellCheck={false}
              autoComplete="username"
              placeholder="영문, 숫자, 밑줄 4~24자"
              pattern="[a-zA-Z0-9_]{4,24}"
            />
          </label>
          <label>
            비밀번호
            <input
              required
              name="password"
              type="password"
              minLength={10}
              maxLength={100}
              placeholder="10자 이상"
              autoComplete={register ? "new-password" : "current-password"}
            />
          </label>
          <p className="note">
            로그인 유지에 필요한 쿠키를 7일간 사용해요. 로그아웃하면 삭제돼요.
          </p>
          <div className="actions">
            <button
              className="btn"
              type="button"
              onClick={() => {
                E("");
                R(!register);
              }}
            >
              {register ? "로그인으로" : "회원가입"}
            </button>
            <button className="btn primary" disabled={busy}>
              {busy ? "확인 중…" : register ? "가입하고 로그인" : "로그인"}
            </button>
          </div>
        </form>
      )}
      {msg && <p role="alert">{msg}</p>}
    </div>
  );
}
export function LinkTools({
  speechKey,
  target,
  id,
  title,
}: {
  speechKey?: string;
  target: "speech" | "post" | "rally" | "slogan" | "report";
  id: number;
  title: string;
}) {
  const [msg, S] = useState(""),
    [flag, F] = useState(false),
    [reason, R] = useState(""),
    { run, busy, feedback } = useAction();
  async function share() {
    const url = location.origin + location.pathname + "?" + target + "=" + id;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        S("링크를 복사했어요.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") S(url);
    }
  }
  return (
    <div className="linkbox">
      <div className="tools">
        {target === "rally" && (
          <button onClick={share}>
            <Share2 size={15} /> 공유
          </button>
        )}
        <button aria-expanded={flag} onClick={() => F(!flag)}>
          <Flag size={14} /> 게시물 신고
        </button>
      </div>
      {flag && (
        <div className="editor">
          <label>
            운영자에게만 보이는 신고 사유
            <textarea
              name="reason"
              maxLength={500}
              value={reason}
              onChange={(e) => R(e.target.value)}
            />
          </label>
          <button
            className="btn"
            disabled={busy || !reason.trim()}
            onClick={() =>
              run(
                { kind: "flag", key: speechKey, id, target, body: reason },
                () => {
                  S("운영자에게 신고를 보냈어요.");
                  F(false);
                  R("");
                },
              )
            }
          >
            신고 보내기
          </button>
          {feedback}
        </div>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
export function Timeline({ e, stale }: { e: Rally; stale: boolean }) {
  const { data, load } = useContext(Civic),
    { run, busy, feedback } = useAction();
  const occupied = data.entries.flatMap(({id,data:d})=>{
    if(id===e.id || !data.joined.includes(id)) return [];
    const times=slots(d);
    const ranges=times.length?times.filter((_,i)=>data.times.some(t=>t.event===id&&t.mine&&t.slot===i)):[d];
    return ranges.map(s=>({...s,title:d.title}));
  });
  return (
    <div className="editor">
      <h2>참여 시간 선택</h2>
      <h3>{e.title}</h3>
      <p>
        {e.mode === "1인 시위"
          ? "한 구간에 한 명씩 교대해요."
          : "여러 구간을 선택할 수 있어요."}{" "}
        신청한 시간을 다시 누르면 취소돼요.
      </p>
      {stale ? (
        <div role="alert">
          연결이 끊겨 마지막으로 확인한 시간표를 표시하고 있어요.{" "}
          <button className="btn" onClick={() => void load()}>
            신청 상태 다시 확인
          </button>
        </div>
      ) : (
        feedback
      )}
      {slots(e).map((s, i) => {
        const r = data.times.find((x) => x.event === e.id && x.slot === i),
          full = !!r && e.mode === "1인 시위",
          closed = e.closed || s.end <= kst(),
          conflict = !r?.mine && !closed && occupied.find(o=>o.start<s.end && o.end>s.start);
        return (
          <button
            className="notice"
            key={i}
            aria-pressed={!!r?.mine}
            disabled={stale || busy || !!conflict || (!r?.mine && (full || closed))}
            onClick={() =>
              run({ kind: "shift", id: e.id, slot: i, on: !r?.mine })
            }
          >
            <span>{formatDate(s.start, s.end)}
              {conflict&&<small className="time-conflict">{conflict.title} 참여 예정</small>}
            </span>
            <strong>
              {r?.mine
                ? "신청 취소"
                : closed
                  ? "마감"
                  : conflict ? '시간 겹침' : full
                    ? "예약됨"
                    : "신청"}
            </strong>
          </button>
        );
      })}
    </div>
  );
}
export function Votes({ e }: { e: Rally }) {
  const { data } = useContext(Civic),
    [paired, pair] = useTabField("sloganPair" + e.id, true),
    [call, setCall] = useTabField("sloganCall" + e.id, ""),
    [reply, setReply] = useTabField("sloganReply" + e.id, ""),
    [body, T] = useTabField("sloganSingle" + e.id, ""),
    { run, busy, feedback } = useAction(),
    closed = e.closed || e.end <= kst(),
    allowed = data.joined.includes(e.id) && !closed;
  const candidates = data.slogans
    .filter((s) => s.event === e.id)
    .sort((a, b) => b.total - a.total);
  const top = candidates.filter(
    (s) => s.total > 0 && s.total === candidates[0].total,
  );
  return (
    <div className="editor">
      <h3>{closed ? "구호 투표 결과" : "구호 투표"}</h3>
      {top.length ? (
        <div className="block">
          <strong>
            {closed
              ? top.length === 1
                ? "대표 구호"
                : "공동 1위 · 대표 구호 미정"
              : top.length === 1
                ? "현재 1위"
                : "현재 공동 1위"}
          </strong>
          {top.map((s) => (
            <p key={s.id} className="multiline">
              {s.body} · {s.total}표
            </p>
          ))}
        </div>
      ) : (
        <p>
          {closed
            ? "득표한 후보가 없어 대표 구호가 없어요."
            : candidates.length
              ? "아직 투표한 사람이 없어요."
              : "아직 등록된 후보가 없어요."}
        </p>
      )}
      <p>
        {closed
          ? "투표가 마감됐어요."
          : allowed
            ? "모집 마감 또는 집회 종료 시 단독 1위가 대표 구호가 돼요. 한 표만 투표할 수 있고 마감 전까지 바꿀 수 있어요."
            : "참여 신청 후 구호를 제안하고 투표할 수 있어요."}
      </p>
      {candidates.map((s) => (
        <div key={s.id}>
          <button
            className="notice"
            disabled={busy || !allowed}
            aria-pressed={!!s.voted}
            onClick={() => run({ kind: "vote", id: e.id, slogan: s.id })}
          >
            <span
              className="multiline"
              style={{ textAlign: "left", overflowWrap: "anywhere" }}
            >
              {s.body}
            </span>
            <strong>
              {s.voted ? "내 선택 · " : ""}
              {s.total}표
            </strong>
          </button>
          <LinkTools target="slogan" id={s.id} title={s.body} />
        </div>
      ))}
      {allowed && (
        <>
          <h3>새 구호</h3>
          <div className="choices">
            <button
              disabled={busy}
              aria-pressed={paired}
              onClick={() => pair(true)}
            >
              선창·후창
            </button>
            <button
              disabled={busy}
              aria-pressed={!paired}
              onClick={() => pair(false)}
            >
              한 줄 구호
            </button>
          </div>
          {paired ? (
            <div className="pair">
              <label>
                선창
                <input
                  name="sloganCall"
                  autoComplete="off"
                  disabled={busy}
                  placeholder="먼저 외칠 말…"
                  value={call}
                  maxLength={35}
                  onChange={(x) => setCall(x.target.value)}
                />
              </label>
              <label>
                후창
                <input
                  name="sloganReply"
                  autoComplete="off"
                  disabled={busy}
                  placeholder="다 함께 답할 말…"
                  value={reply}
                  maxLength={35}
                  onChange={(x) => setReply(x.target.value)}
                />
              </label>
            </div>
          ) : (
            <label>
              구호 내용
              <input
                name="slogan"
                disabled={busy}
                autoComplete="off"
                maxLength={80}
                value={body}
                onChange={(x) => T(x.target.value)}
              />
            </label>
          )}
          <button
            className="btn"
            disabled={
              busy || (paired ? !call.trim() || !reply.trim() : !body.trim())
            }
            onClick={() =>
              run(
                {
                  kind: "slogan",
                  id: e.id,
                  body: paired
                    ? `선창: ${call.trim()}\n후창: ${reply.trim()}`
                    : body,
                },
                () => {
                  if (paired) {
                    setCall("");
                    setReply("");
                  } else T("");
                },
              )
            }
          >
            검사 후 후보 추가
          </button>
        </>
      )}
      {feedback}
    </div>
  );
}
