import { useContext, useRef, useState } from "react";
import { ShieldCheck, Trash2, Users } from "lucide-react";
import { Civic } from "./Civic";
import { checkLabel, type PoliceCheck } from "../fields";
import { PolicePanel } from './PolicePanel';

type Dashboard = {
  memberCount: number | null;
  events: {
    id: number;
    title: string;
    host: string;
    goal: string;
    hidden: number;
    check?: PoliceCheck;
    signature: string;
    start: string;
    end: string;
    place: string;
    expected: string;
  }[];
  flags: {
    id: number;
    target: string;
    content: string;
    reason: string;
    created: number;
    done: number;
  }[];
};
type Change = {
  kind: "hide" | "resolve" | "receipt" | "delete";
  id: number;
  on: boolean;
  signature?: string;
};
const names: Record<string, string> = {
  rally: "집회",
  speech: "발표",
  slogan: "구호",
  report: "제보",
  post: "주장",
};
export function Admin() {
  const { load } = useContext(Civic);
  const key = useRef("");
  const [data, set] = useState<Dashboard | null>(null),
    [deleting,confirmDelete] = useState<number>(),
    [busy, wait] = useState(false),
    [msg, tell] = useState(""),
    [flags, tab] = useState(false),
    [q, search] = useState("");
  function logout() {
    confirmDelete(undefined);
    key.current = "";
    set(null);
    search("");
    tab(false);
    tell("");
  }
  async function access(change?: Change) {
    if (busy) return;
    wait(true);
    confirmDelete(undefined);
    tell("");
    const headers = {
      Authorization: "Bearer " + encodeURIComponent(key.current),
      "Content-Type": "application/json",
    };
    async function send(action?: Change) {
      const response = await fetch("/api/admin", {
        method: action ? "PUT" : "GET",
        headers,
        body: action ? JSON.stringify(action) : undefined,
        cache: "no-store",
      });
      if ([401, 403].includes(response.status)) logout();
      const result = await response.json();
      if (!response.ok)
        throw Error(result.error || "관리 화면을 열지 못했어요.");
      return result;
    }
    try {
      if (change) {
        await send(change);
        if (change.kind !== "resolve") await load();
      }
      set(await send());
      if (change)
        tell(
          change.kind === 'delete' ? '집회를 삭제했어요.' : change.kind === "receipt"
            ? "신고 확인 상태를 변경했어요."
            : change.kind === "hide"
              ? change.on
                ? "집회를 숨겼어요."
                : "다시 공개했어요."
              : change.on
                ? "처리 완료로 표시했어요."
                : "미처리로 되돌렸어요.",
        );
    } catch (e) {
      tell(
        e instanceof Error &&
          !(e instanceof TypeError || e instanceof SyntaxError)
          ? e.message
          : "연결을 확인하고 새로고침해 주세요.",
      );
    } finally {
      wait(false);
    }
  }
  const list = data?.events.filter((e) =>
    `${e.title} ${e.host} ${e.id}`.includes(q.trim()),
  );
  return (
    <div className="editor admin-panel">
      <h2>
        <ShieldCheck aria-hidden size={23} />
        전체 관리자
      </h2>
      {msg && <p role="status">{msg}</p>}
      {!data ? (
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            const f = ev.currentTarget;
            key.current = String(new FormData(f).get("password"));
            f.reset();
            void access();
          }}
        >
          <label>
            관리자 아이디
            <input
              name="username"
              autoComplete="username"
              readOnly
              value="admin"
            />
          </label>
          <label>
            관리자 비밀번호
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              disabled={busy}
            />
          </label>
          <button className="btn primary" disabled={busy}>
            {busy ? "확인 중…" : "관리자 로그인"}
          </button>
          <p className="note">관리자 창을 닫으면 자동으로 로그아웃돼요.</p>
        </form>
      ) : (
        <>
          <div className="admin-members" role="status">
            <Users size={19} aria-hidden />가입 회원 수
            <strong>{data.memberCount == null ? '집계 불가 · 새로고침해 주세요' : `${data.memberCount.toLocaleString('ko-KR')}명`}</strong>
          </div>
          <div className="tools">
            <button disabled={busy} onClick={() => access()}>
              새로고침
            </button>
            <button disabled={busy} onClick={logout}>
              관리자 로그아웃
            </button>
          </div>
          <PolicePanel authorization={()=>"Bearer "+encodeURIComponent(key.current)} logout={logout} refresh={()=>Promise.all([load(),access()])}/>
          <div className="choices">
            <button aria-pressed={!flags} onClick={() => tab(false)}>
              집회 {data.events.length}
            </button>
            <button aria-pressed={flags} onClick={() => tab(true)}>
              미처리 신고 {data.flags.filter((f) => !f.done).length}
            </button>
          </div>
          {flags ? (
            <>
              {!data.flags.length && <p>접수된 신고가 없어요.</p>}
              {data.flags.map((f) => {
                const [type, id] = f.target.split(":");
                return (
                  <section key={f.id}>
                    <strong>
                      {names[type] || type} #{id} ·{" "}
                      {f.done ? "처리 완료" : "미처리"}
                    </strong>
                    <p>
                      {new Date(f.created).toLocaleString("ko-KR", {
                        timeZone: "Asia/Seoul",
                      })}
                    </p>
                    <p>신고 사유: {f.reason}</p>
                    <details>
                      <summary>신고 당시 내용</summary>
                      <p className="multiline">{f.content}</p>
                    </details>
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        access({ kind: "resolve", id: f.id, on: !f.done })
                      }
                    >
                      {f.done ? "미처리로 되돌리기" : "처리 완료"}
                    </button>
                  </section>
                );
              })}
            </>
          ) : (
            <>
              <label>
                집회 검색
                <input
                  type="search"
                  value={q}
                  onChange={(ev) => search(ev.target.value)}
                  placeholder="집회명, 주최자, 번호…"
                />
              </label>
              {!list?.length && <p>표시할 집회가 없어요.</p>}
              {list?.map((e) => (
                <section key={e.id}>
                  <strong>
                    #{e.id} {e.title}
                  </strong>
                  <p>
                    {e.host} · {e.hidden ? "숨김" : "공개 중"}
                  </p>
                  <p>{e.goal}</p>
                  <p>
                    {e.start.replace("T", " ")} ~ {e.end.replace("T", " ")} ·{" "}
                    {e.place} {e.expected && `· ${e.expected}명`}
                  </p>
                  <p>
                    {checkLabel(e.check)} {e.check?.result?.line}
                  </p>
                  {e.check?.result?.source && (
                    <a
                      href={e.check.result.source}
                      target="_blank"
                      rel="noreferrer"
                    >
                      경찰 일정 원문 보기
                    </a>
                  )}
                  <div>
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            e.check?.confirmed
                              ? "신고완료 표시를 취소할까요?"
                              : "경찰 접수증 원본과 집회명, 주최자, 장소, 일시를 확인했나요? 공개 일정만으로는 확인할 수 없어요.",
                          )
                        )
                          void access({
                            kind: "receipt",
                            id: e.id,
                            on: !e.check?.confirmed,
                            signature: e.signature,
                          });
                      }}
                    >
                      {e.check?.confirmed
                        ? "신고 확인 취소"
                        : "접수증 확인 후 신고완료 표시"}
                    </button>
                  </div>
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          `‘${e.title}’ 집회를 ${e.hidden ? "다시 공개할까요?" : "목록에서 숨길까요? 참여 기록은 유지돼요."}`,
                        )
                      )
                        void access({ kind: "hide", id: e.id, on: !e.hidden });
                    }}
                  >
                    {e.hidden ? "다시 공개" : "집회 숨기기"}
                  </button>
                  {deleting===e.id ? <div className="delete-check" role="alert">
                    <strong>‘{e.title}’ 집회를 영구 삭제할까요?</strong>
                    <p>참여·저장 기록, 파티, 구호·투표, 발표와 현장 제보도 삭제되며 되돌릴 수 없어요. 후원 내역과 운영자 신고 기록은 남아요.</p>
                    <button className="btn" onClick={()=>confirmDelete(undefined)}>취소</button>
                    <button className="btn danger" disabled={busy} onClick={()=>void access({kind:'delete',id:e.id,signature:e.signature,on:true})}>영구 삭제</button>
                  </div> : <button className="btn danger" disabled={busy} onClick={()=>confirmDelete(e.id)}><Trash2 size={16}/>집회 삭제</button>}
                </section>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}
