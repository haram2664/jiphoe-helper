import { useState } from "react";
import { Sparkles, ChevronDown, LoaderCircle } from "lucide-react";
import {
  fields,
  ideaFields,
  type Idea,
  snapshot,
  tracked,
  type Snapshot,
  type AiResult,
  type Extracted,
} from "../rallyAi";
import { local, request, scoped, type Draft } from "./community";
import { useTabField } from "./workspace";
import type { Rally } from "./events";
import "./rallyAi.css";

function useAssist() {
  const [result, set] = useState<AiResult>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function run(body: object) {
    if (busy) return;
    wait(true);
    fail("");
    set(undefined);
    try {
      set(await request<AiResult>("/assist", body));
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return {
    result,
    run,
    busy,
    clear: () => {
      set(undefined);
      fail("");
    },
    status: (
      <>
        {busy && (
          <p role="status">
            <LoaderCircle size={16} /> AI가 내용을 정리하고 있어요…
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {result?.warning && <p className="ai-alert">{result.warning}</p>}
      </>
    ),
  };
}
function Label({ text }: { text: string }) {
  return (
    <>
      <Sparkles size={17} aria-hidden />
      {text}
    </>
  );
}
const display = (s: string) =>
  s.replace(/^(\d{4}-\d\d-\d\d)T/, "$1 ") || "없음";
export function DraftAssist({
  draft,
  update,
}: {
  draft: Draft;
  update: (p: Extracted) => void;
}) {
  const [source, choose] = useTabField<"idea" | "notice">("ai-source", "idea");
  const [expanded, expand] = useTabField("ai-expanded", true);
  return (
    <div className="ai-box ai-write">
      <button
        type="button"
        className="ai-top"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        <Label text="AI 집회 작성 도우미" />
        <ChevronDown size={17} />
      </button>
      <div hidden={!expanded}>
        <div className="ai-switch">
          <button
            type="button"
            aria-pressed={source === "idea"}
            onClick={() => choose("idea")}
          >
            주제로 초안 만들기
          </button>
          <button
            type="button"
            aria-pressed={source === "notice"}
            onClick={() => choose("notice")}
          >
            공지문에서 채우기
          </button>
        </div>
        <div hidden={source !== "idea"}>
          <IdeaAssist key={draft.mode} draft={draft} update={update} />
        </div>
        <div hidden={source !== "notice"}>
          <NoticeAssist draft={draft} update={update} />
        </div>
      </div>
    </div>
  );
}

type IdeaKey = keyof Idea;
function IdeaAssist({
  draft,
  update,
}: {
  draft: Draft;
  update: (p: Idea) => void;
}) {
  const [text, write] = useTabField("ai-idea", "");
  const [skip, exclude] = useState<IdeaKey[]>([]);
  const [applied, done] = useState(0);
  const ai = useAssist();
  const mode = draft.mode === "일반 집회" ? "단체 집회" : draft.mode;
  const idea = ai.result?.idea;
  const keys = (Object.keys(ideaFields) as IdeaKey[]).filter(
    (k) => idea?.[k] && k !== "response",
  );
  const locked = (k: IdeaKey) =>
    k !== "cat" &&
    (!!draft[k].trim() ||
      (k === "place" && !!draft.pin) ||
      (k === "call" && !!draft.response));
  const chosen = keys.filter((k) => !locked(k) && !skip.includes(k));
  function fill() {
    if (!idea || !chosen.length) return;
    const patch: Idea = {};
    for (const k of chosen) {
      patch[k] = idea[k];
      if (k === "call") patch.response = idea.response;
    }
    update(patch);
    done(chosen.length);
    ai.clear();
  }
  const missing = [
    !draft.start && "시작 시간",
    !draft.end && "종료 시간",
    !draft.place && "집결 장소",
    !draft.host && "주최자명",
    draft.kind === "단체" && !draft.expected && "예상 인원",
  ].filter(Boolean);
  return (
    <div className="ai-body">
      <label>
        어떤 집회를 열고 싶나요?
        <textarea
          rows={3}
          value={text}
          disabled={ai.busy}
          maxLength={1200}
          placeholder="예: 동네에 축구장이 새로 들어서는 걸 반대하고 싶어요."
          onChange={(e) => {
            write(e.target.value);
            ai.clear();
            done(0);
          }}
        />
      </label>
      <small>
        {mode} 기준으로 작성해요. 이유나 요구 사항을 덧붙이면 초안에 반영해요.
      </small>
      <button
        type="button"
        disabled={ai.busy || text.trim().length < 3}
        className="ai-action"
        onClick={() => {
          done(0);
          exclude(draft.cat ? ["cat"] : []);
          void ai.run({ kind: "idea", text, mode });
        }}
      >
        {ai.busy
          ? "초안 작성 중…"
          : idea || applied
            ? "초안 다시 만들기"
            : "AI 초안 만들기"}
      </button>
      {ai.status}
      {idea && (
        <>
          {ai.result?.format && (
            <p className="ai-summary">
              <b>추천 진행 방식</b>
              <br />
              {ai.result.format}
            </p>
          )}
          <small>
            양식에 넣을 항목을 골라 주세요. 적용 후에도 직접 수정할 수 있어요.
          </small>
          <div className="ai-options">
            {keys.map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  disabled={locked(k)}
                  checked={chosen.includes(k)}
                  onChange={(e) =>
                    exclude(
                      e.target.checked
                        ? skip.filter((x) => x !== k)
                        : [...skip, k],
                    )
                  }
                />
                <span>
                  <b>{k === "call" ? "선창 · 후창" : ideaFields[k]}</b>
                  {locked(k) && <small> · 기존 입력 유지</small>}
                  {k === "cat" && draft.cat && (
                    <small>
                      {" "}
                      · 현재 {draft.cat}
                      {idea.cat !== draft.cat ? " (선택 시 변경)" : ""}
                    </small>
                  )}
                  <br />
                  {display(idea[k]!)}
                  {k === "call" && (
                    <>
                      <br />
                      {idea.response}
                    </>
                  )}
                </span>
              </label>
            ))}
          </div>
          <button
            type="button"
            className="ai-action"
            disabled={!chosen.length}
            onClick={fill}
          >
            선택한 {chosen.length}개 항목 채우기
          </button>
        </>
      )}
      {!!applied && (
        <p role="status" className="ai-summary">
          {applied}개 항목을 채웠어요.{" "}
          {missing.length ? `${missing.join(" · ")}을 입력한 뒤 ` : ""}아래에서
          내용을 확인하고 미리보기를 눌러 주세요.
        </p>
      )}
    </div>
  );
}
function NoticeAssist({
  draft,
  update,
}: {
  draft: Draft;
  update: (p: Extracted) => void;
}) {
  const [text, write] = useTabField("ai-notice", ""),
    [applied, done] = useState("");
  const ai = useAssist();
  const keys = (Object.keys(fields) as (keyof Extracted)[]).filter(
    (k) => ai.result?.draft?.[k],
  );
  const available = keys.filter(
    (k) => !draft[k].trim() && !(k === "place" && draft.pin),
  );
  function fill() {
    const patch = Object.fromEntries(
      available.map((k) => [k, ai.result?.draft?.[k]]),
    );
    update(patch);
    done(
      `${available.length}개 항목을 채웠어요. 아래에서 일시와 장소를 확인한 뒤 등록해 주세요.`,
    );
    ai.clear();
    write("");
  }
  return (
    <div className="ai-body">
      <label>
        집회 공지문
        <textarea
          rows={5}
          maxLength={3500}
          value={text}
          disabled={ai.busy}
          onChange={(e) => {
            write(e.target.value);
            done("");
            ai.clear();
          }}
          placeholder="예: 2027년 5월 8일 오후 2시부터 4시까지 공원 동문에서 숲길 보존 집회를 열어요."
        />
      </label>
      <small>
        개인정보는 빼고 붙여 넣어 주세요. 이미 입력한 내용은 유지해요.
      </small>
      <button
        type="button"
        className="ai-action"
        disabled={ai.busy || text.trim().length < 8}
        onClick={() => ai.run({ kind: "draft", text })}
      >
        공지문 분석하기
      </button>
      {ai.status}
      {ai.result && (
        <>
          <dl>
            {keys.map((k) => (
              <div key={k}>
                <dt>{fields[k]}</dt>
                <dd>
                  {display(ai.result!.draft![k]!)}
                  {!available.includes(k) && <small> · 기존 입력 유지</small>}
                </dd>
              </div>
            ))}
          </dl>
          {available.length ? (
            <button className="ai-action" type="button" onClick={fill}>
              빈칸 {available.length}개 채우기
            </button>
          ) : (
            <p>추가로 채울 항목이 없어요. 공지문을 보완해 보세요.</p>
          )}
        </>
      )}
      {applied && <p role="status">{applied}</p>}
    </div>
  );
}

const baseline = (id: number) => scoped("schedule-seen:" + id);
export function ReportAssist({ e, count }: { e: Rally; count: number }) {
  const ai = useAssist();
  return (
    <section className="ai-box">
      <button
        type="button"
        className="ai-top"
        disabled={ai.busy}
        onClick={() => ai.run({ kind: "reports", id: e.id })}
      >
        <Label
          text={
            ai.result ? "현장 제보 다시 정리하기" : "AI로 현장 제보 정리하기"
          }
        />
      </button>
      <div className="ai-body">
        <small>
          최근 {Math.min(20, count)}건 기준 · 참여자 제보는 사실 확인 전이에요.
        </small>
        {ai.status}
        {ai.result?.groups?.map((g) => (
          <div key={g.ids[0]} className="ai-group">
            <p>{g.text}</p>
            <small>제보 {g.ids.length}건 · </small>
            {g.ids.map((id) => (
              <button
                type="button"
                key={id}
                aria-label={`제보 ${id} 원문 보기`}
                onClick={() => {
                  const target = document.getElementById("report-" + id);
                  target?.focus({ preventScroll: true });
                  target?.scrollIntoView({ block: "center" });
                }}
              >
                #{id}
              </button>
            ))}
          </div>
        ))}
        {ai.result && (
          <p>
            <b>주최 측 고정 공지 원문</b>
            <br />
            {e.notice || "등록된 공지가 없어요."}
          </p>
        )}
      </div>
    </section>
  );
}
function remember(id: number, s: Snapshot) {
  try {
    localStorage.setItem(baseline(id), JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}
export function rememberSchedules(
  entries: { id: number; data: Draft }[],
  joined: number[],
) {
  for (const e of entries)
    if (joined.includes(e.id) && !local(baseline(e.id), null))
      remember(e.id, snapshot(e.data));
}
export function Changes({ e }: { e: Rally }) {
  const current = snapshot(e);
  const [before, mark] = useState(() =>
    local<Snapshot>(baseline(e.id), current),
  );
  const diff = (Object.keys(tracked) as (keyof Snapshot)[]).filter(
    (k) => current[k] !== before[k],
  );
  const ai = useAssist();
  return (
    <details className="ai-box">
      <summary>
        <Label
          text={
            diff.length
              ? `변경 ${diff.length}건 · AI 요약`
              : "AI 일정·공지 비교"
          }
        />
        <ChevronDown size={16} />
      </summary>
      <div className="ai-body">
        <small>이 기기에서 마지막으로 확인한 일정 기준이에요.</small>
        {diff.length ? (
          <dl>
            {diff.map((k) => (
              <div key={k}>
                <dt>{tracked[k]}</dt>
                <dd>
                  <span className="ai-before">{display(before[k])}</span>
                  <br />→ {display(current[k])}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>기록된 변경사항이 없어요.</p>
        )}
        {e.notice && !diff.includes("notice") && (
          <p>
            <b>주최 측 공지</b>
            <br />
            {e.notice}
          </p>
        )}
        {(!!diff.length || !!e.notice) && (
          <button
            className="ai-action"
            type="button"
            disabled={ai.busy}
            onClick={() =>
              ai.run({ kind: "changes", id: e.id, previous: before })
            }
          >
            변경사항 요약하기
          </button>
        )}
        {ai.result?.summary && (
          <p className="ai-summary" role="status">
            {ai.result.summary}
          </p>
        )}
        {ai.status}
        {!!diff.length && (
          <button
            className="ai-link"
            type="button"
            disabled={ai.busy}
            onClick={() => {
              if (remember(e.id, current)) {
                mark(current);
                ai.clear();
              }
            }}
          >
            변경사항 확인 완료
          </button>
        )}
      </div>
    </details>
  );
}
