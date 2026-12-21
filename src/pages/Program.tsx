import { useContext } from "react";
import { useTabField } from "./workspace";
import { Civic, LinkTools, useAction } from "./Civic";
import type { Rally } from "./events";
import { kst } from "../fields";
export function Program({ e }: { e: Rally }) {
  const { data, open } = useContext(Civic),
    { busy, feedback, run } = useAction(),
    [choice, C] = useTabField("speechSlot" + e.id, ""),
    [title, T] = useTabField("speechTitle" + e.id, ""),
    [body, B] = useTabField("speechBody" + e.id, "");
  const linked = data.posts.find((p) => p.id === Number(e.claim)),
    program = data.programs.find((p) => p.event === e.id),
    previous = data.stages.find((s) => s.event === e.id);
  const lines = e.agenda?.trim().split(/\n+/).filter(Boolean) || [];
  const list = lines.map((label, i) => ({
    label,
    ...(program?.slots[i] || {
      key: String(i),
      title: "",
      body: "",
      mine: false,
      state:
        previous && i <= previous.position
          ? previous.live && previous.position === i
            ? "live"
            : "done"
          : "wait",
    }),
  }));
  const live = list.findIndex((s) => s.state === "live"),
    next = list.findIndex((s) => s.state === "wait" && s.title),
    mine = list.findIndex((s) => s.mine),
    closed = e.closed || e.end <= kst();
  const free = list
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => !s.title && s.state === "wait");
  const selected = free.some(({ i }) => String(i) === choice);
  const act = (action: string, slot: number, to?: number) =>
    run(
      {
        kind: "program",
        revision: program?.revision || 0,
        action,
        id: e.id,
        slot,
        to,
        ...(action === "book" ? { title, body } : {}),
      },
      () => {
        if (action !== "book") return;
        C("");
        B("");
        T("");
      },
    );
  return (
    <div className="editor program">
      {linked && (
        <details open>
          <summary>{linked.title}</summary>
          <p className="multiline">{linked.body}</p>
          <strong>{linked.demand}</strong>
          <LinkTools target="post" id={linked.id} title={linked.title} />
        </details>
      )}
      {!lines.length ? (
        <div className="block">
          <h3>주장발표</h3>
          <p>
            {closed
              ? "발표 모집이 마감됐어요."
              : e.mine
                ? "발표 시간표를 등록하면 참여자가 순번을 골라 신청할 수 있어요."
                : "주최자가 아직 발표 시간표를 등록하지 않았어요."}
          </p>
          {e.mine && !closed && (
            <button
              className="btn primary"
              onClick={() => {
                open(23, e.id);
                requestAnimationFrame(() => {
                  const field = document.querySelector<HTMLTextAreaElement>(
                    'dialog[open] textarea[name="agenda"]',
                  );
                  field?.focus({ preventScroll: true });
                  field?.scrollIntoView({ block: "center" });
                });
              }}
            >
              발표 시간표 추가
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="block" aria-live="polite">
            {live >= 0 && (
              <strong>발표 중 · {list[live].title || lines[live]}</strong>
            )}
            <p>
              {next >= 0
                ? `다음 순서 · ${next + 1}번 ${list[next].title || lines[next]}`
                : live >= 0
                  ? "다음 발표 신청자가 없어요."
                  : !free.length
                    ? "모든 발표가 끝났어요."
                    : closed
                      ? "대기 중인 발표가 없어요."
                      : `발표 신청 가능 · ${free.length}자리`}
            </p>
          </div>
          {feedback}
          {mine < 0 &&
          !closed &&
          free.length > 0 &&
          (e.mine || data.joined.includes(e.id)) ? (
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                if (selected) void act("book", +choice);
              }}
            >
              <label>
                발표 순번 선택
                <select
                  required
                  disabled={busy}
                  value={selected ? choice : ""}
                  onChange={(x) => C(x.target.value)}
                >
                  <option value="">빈 순번 선택</option>
                  {free.map(({ s, i }) => (
                    <option key={i} value={i}>
                      {i + 1}번 · {s.label}
                    </option>
                  ))}
                </select>
              </label>
              {choice && !selected && (
                <p role="alert">
                  선택한 순번이 마감됐어요. 다른 순번을 골라 주세요.
                </p>
              )}
              {selected && (
                <>
                  <label>
                    발표 제목
                    <input
                      value={title}
                      maxLength={80}
                      required
                      onChange={(x) => T(x.target.value)}
                    />
                  </label>
                  <label>
                    주장 내용
                    <textarea
                      rows={3}
                      value={body}
                      required
                      maxLength={2000}
                      onChange={(x) => B(x.target.value)}
                    />
                  </label>
                  <button disabled={busy} className="btn primary">
                    {busy ? "게시 전 검사 중…" : "발표 신청"}
                  </button>
                </>
              )}
            </form>
          ) : mine < 0 ? (
            <p>
              {closed || !free.length
                ? "발표 신청이 마감됐어요."
                : "집회에 참여하면 발표 순번을 선택할 수 있어요."}
            </p>
          ) : null}
          <h3>발표 순서</h3>
          {list.map((s, i) => (
            <section className="turn" key={s.key}>
              <strong>
                {i + 1}번 · {s.label}
              </strong>{" "}
              <small>
                {s.state === "live"
                  ? "발표 중"
                  : s.state === "done"
                    ? "완료"
                    : s.mine
                      ? "내 발표"
                      : s.title
                        ? "신청됨"
                        : "빈 순번"}
              </small>
              {s.title && (
                <details>
                  <summary>{s.title}</summary>
                  <p className="multiline">{s.body}</p>
                  <LinkTools
                    target="speech"
                    speechKey={s.key}
                    id={e.id}
                    title={s.title}
                  />
                </details>
              )}
              {s.title &&
                s.state === "wait" &&
                (e.mine || s.mine) &&
                list.some(
                  (other, j) =>
                    j !== i &&
                    other.state === "wait" &&
                    (e.mine || !other.title),
                ) && (
                  <label>
                    {e.mine ? "순서 맞바꾸기" : "순번 변경"}
                    <select
                      aria-label={`${i + 1}번 순서 변경`}
                      disabled={busy}
                      value=""
                      onChange={(x) => act("move", i, +x.target.value)}
                    >
                      <option value="">이동할 순번</option>
                      {list.map((other, j) =>
                        j !== i &&
                        other.state === "wait" &&
                        (e.mine || !other.title) ? (
                          <option key={j} value={j}>
                            {j + 1}번 · {other.label} {other.title}
                          </option>
                        ) : null,
                      )}
                    </select>
                  </label>
                )}
              <div className="tools">
                {s.mine && s.state === "wait" && (
                  <button disabled={busy} onClick={() => act("cancel", i)}>
                    발표 신청 취소
                  </button>
                )}
                {e.mine && live < 0 && i === next && (
                  <button disabled={busy} onClick={() => act("start", i)}>
                    {i + 1}번 발표 시작
                  </button>
                )}
                {e.mine && i === live && (
                  <button disabled={busy} onClick={() => act("finish", i)}>
                    발표 종료
                  </button>
                )}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
