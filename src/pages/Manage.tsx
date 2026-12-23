import { goalOf } from "./RallyIcons";
import {Cover,CoverPicker,resizeCover} from './Cover';
import { scoped } from "./community";
import { KoreanDate } from "./KoreanDate";
import {DraftAssist} from './RallyAi';
import { useEffect, useLayoutEffect, useState } from "react";
import { readTab, writeTab, useTabField } from "./workspace";
import { PlaceField } from "./PlaceField";
import {
  blank,
  validLink,
  local,
  profile,
  request,
  topicChoices,
  formatDate,
  type Community,
  type Draft,
} from "./community";
import type { Rally } from "./events";
import { Filing } from "./Filing";
export { Filing };
type Props = {
  open: (n: number, event?: number) => void;
  e?: Rally;
  load: () => Promise<void>;
};
const err = (x: unknown) =>
  x instanceof Error ? x.message : "다시 시도해 주세요.";
export function Editor({
  e,
  open,
  load,
  participantCount,
  posts,
}: Props & { participantCount: number; posts: Community["posts"] }) {
  const key = scoped("rallyDraft" + (e?.id ?? "new"));
  const workKey = "work:" + key;
  const [cover,chooseCover]=useTabField<string>(key+'-image',local<string>(key+'-image','keep'));
  const source=cover==='keep'?e?.cover||'':cover;
  const [reading,readImage]=useState(false);
  const [imageError,imageFail]=useState('');
  async function changeCover(file?:File){
    readImage(true);imageFail('');
    try{chooseCover(file?await resizeCover(file):'');S(false);E('');}
    catch(err){imageFail((err as Error).message)}finally{readImage(false)}
  }
  const [draft] = useState(() =>
    readTab<{ data: Draft; rep: string } | null>(workKey, null),
  );
  const [d, set] = useState<Draft>(() => {
      const initial =
        draft?.data ??
        local<Draft>(
          key,
          e?.custom ?? { ...blank, cat:'', host: profile().nick, mode: "개인 집회" },
        );
      if (e) return initial;
      return {
        ...initial,
        mode:
          initial.mode === "1인 시위"
            ? "1인 시위"
            : initial.kind === "단체"
              ? "일반 집회"
              : "개인 집회",
        kind: initial.mode === "1인 시위" ? "개인" : initial.kind,
      };
    }),
    [rep, R] = useState(
      () =>
        draft?.rep ??
        (localStorage.getItem(scoped("rep" + (e?.id ?? "new"))) || ""),
    ),
    [busy, D] = useState(false),
    [error, E] = useState(""),
    [preview, P] = useTabField(key + "preview", false),
    [filing, showFiling] = useTabField(key + "filing", false),
    [saved, S] = useState(false);
  const [manualCategory, setManualCategory] = useTabField(key + 'manualCategory', false);
  const [auto,setAuto]=useTabField(key+'autoTopic',!e&&!d.cat&&!manualCategory);
  const [classifying,setClassifying]=useState(false);
  const [categoryNote,setCategoryNote]=useState('');
  const directCategory = !auto && (manualCategory || !topicChoices.includes(d.cat));
  useEffect(()=>{
    if(!auto||!d.title.trim()||!d.goal.trim()){
      setClassifying(false);setCategoryNote('');return;
    }
    let current=true;
    setClassifying(true);setCategoryNote('AI가 분야를 고르고 있어요…');
    const timer=setTimeout(async()=>{
      try{
        const {category}=await request<{category:string}>('/classify',{title:d.title,goal:d.goal});
        if(!current)return;
        set(old=>({...old,cat:category}));S(false);
        setCategoryNote(category?`AI 추천: ${category} · 다른 분야를 직접 고를 수도 있어요.`:'주제가 명확하지 않아요. 분야를 직접 선택해 주세요.');
      }catch{if(current)setCategoryNote('AI 분류에 실패했어요. 분야를 직접 선택해 주세요.')}
      finally{if(current)setClassifying(false)}
    },1200);
    return ()=>{current=false;clearTimeout(timer)};
  },[auto,d.title,d.goal]);
  const [original] = useState({ d, rep });
  const [hosts] = useState<Record<string, string>>(() => ({
    개인: profile().nick,
    단체: "",
    [d.kind]: d.host,
  }));
  const mode = d.mode === "대중집회" ? "일반 집회" : d.mode;
  const legacy =
    !!e && (e.kind === "단체") !== ["일반 집회", "대중집회"].includes(e.mode);
  const selectedType =
    legacy && e.kind === d.kind && e.mode === d.mode ? "legacy" : mode;
  useLayoutEffect(() => {
    if (d !== original.d || rep !== original.rep)
      writeTab(workKey, { data: d, rep });
  }, [d, rep, original, workKey]);
  function update(p: Partial<Draft>) {
    if(p.cat!==undefined)setAuto(false);
    else if(auto&&((p.title!==undefined&&p.title!==d.title)||(p.goal!==undefined&&p.goal!==d.goal)))p={...p,cat:''};
    set((old) => ({ ...old, ...p }));
    S(false);
    E("");
  }
  function field(
    k: Exclude<keyof Draft, "closed">,
    label: string,
    required = false,
    type = "text",
    max = 100,
  ) {
    if (type === "datetime-local")
      return (
        <KoreanDate
          name={k}
          label={label}
          value={d[k]}
          onChange={(v) => update({ [k]: v })}
          required={required}
          time
        />
      );
    const props = {
      name: k,
      required,
      value: d[k] ?? "",
      maxLength: max,
      onChange: (ev: { target: { value: string } }) =>
        update({ [k]: ev.target.value }),
    };
    return (
      <label>
        {label}
        {required ? " *" : ""}
        {type === "area" ? (
          <textarea {...props} rows={3} />
        ) : (
          <input
            {...props}
            type={type}
            min={type === "number" ? 1 : undefined}
            max={type === "number" ? 99999999 : undefined}
          />
        )}
      </label>
    );
  }
  function store() {
    try {
      localStorage.setItem(key, JSON.stringify(d));
      localStorage.setItem(key+'-image',JSON.stringify(cover));
      localStorage.setItem(scoped("rep" + (e?.id ?? "new")), rep);
      S(true);
    } catch {
      E("저장 공간을 확인해 주세요.");
    }
  }
  async function publish() {
    D(true);
    E("");
    try {
      const { id } = await request<{ id: number }>("/save", {
        id: e?.id,
        cover,
        data: {
          ...d,
          tags: [...new Set(d.tags.split(/[\s#]+/).filter(Boolean))].join(" "),
        },
      });
      localStorage.setItem(
        scoped("rep" + id),
        d.kind === "단체" ? rep.trim() : "",
      );
      localStorage.removeItem(key);
      localStorage.removeItem(key+'-image');
      writeTab(workKey, undefined);
      if (!e) localStorage.removeItem(scoped("repnew"));
      await load();
      open(id);
    } catch (x) {
      E(err(x));
    } finally {
      D(false);
    }
  }
  if (filing)
    return (
      <>
        <div className="tools">
          <button onClick={() => showFiling(false)}>
            ‹ 미리보기로 돌아가기
          </button>
        </div>
        <Filing
          e={{ custom: d }}
          representative={d.kind === "단체" ? rep : ""}
        />
      </>
    );
  if (preview)
    return (
      <div className="editor">
        <h2>공개 전 미리보기</h2>
        <p>카드와 상세 화면에 공개할 정보를 확인해 주세요.</p>
        <div className="art">
          <Cover source={source} pending/>
          <span>{d.cat}</span>
        </div>
        <h3>{d.title}</h3>
        {d.agenda && (
          <p className="multiline">
            주장발표 순번{"\n"}
            {d.agenda}
          </p>
        )}
        {d.support === "test" && <p>테스트 후원 · 예시 수수료 3%</p>}
        <p>
          {d.kind} 주최 · {d.host} · 신고 미확인
          <br />
          {formatDate(d.start, d.end)}
          <br />
          {d.place}
          {d.expected &&
            !["개인 집회", "1인 시위"].includes(d.mode) &&
            ` · 예상 ${d.expected}명`}
          <br />
          {d.goal}
        </p>
        {[
          d.tags,
          d.schedule,
          d.items,
          d.route,
          d.call + " " + d.response,
          d.songTitle || "",
          d.songUrl || "",
          d.facilities || "",
          d.notice,
        ]
          .filter((x) => x.trim())
          .map((x, i) => (
            <p className="multiline" key={i}>
              {x}
            </p>
          ))}
        <div className="tools">
          <button
            type="button"
            onClick={(ev) => {
              showFiling(true);
              ev.currentTarget.closest("dialog")?.scrollTo(0, 0);
            }}
          >
            신고 서류 자동 작성
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button className="btn" onClick={() => P(false)}>
            다시 편집
          </button>
          <button className="btn primary" disabled={busy} onClick={publish}>
            {busy ? source?'검사 중…':'AI 이미지 생성 중…' : e ? "수정 저장" : "집회 등록"}
          </button>
        </div>
      </div>
    );
  return (
    <form
      className="editor"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (busy||reading) return;
        if(classifying)return E('분야를 분류하고 있어요. 잠시 후 다시 시도해 주세요.');
        if(!d.cat.trim())return E('분야를 선택해 주세요.');
        if (d.songUrl && !validLink(d.songUrl))
          return E("노래 링크는 https://로 시작하는 주소를 입력해 주세요.");
        if (d.end <= d.start)
          return E("종료 시간은 시작 시간보다 늦어야 해요.");
        if (
          [
            d.title,
            d.host,
            d.place,
            d.goal,
            ...(d.kind === "단체" ? [rep] : []),
          ].some((x) => !x.trim())
        )
          return E("필수 항목을 입력해 주세요.");
        const submitter = (ev.nativeEvent as SubmitEvent).submitter;
        if (submitter?.getAttribute('value') === 'publish') {
          void publish();
          return;
        }
        P(true);
        ev.currentTarget.closest("dialog")?.scrollTo(0, 0);
      }}
    >
      <h2>{e ? "집회 수정 · 모집 관리" : "집회 만들기"}</h2>
      <p className="note">
        작성 중인 내용은 이 탭에 자동 저장돼요. 대표자 이름 외에는 모두
        공개돼요. * 표시는 필수예요.
      </p>
      {!e&&<DraftAssist draft={d} update={update}/>}
      {e && (
        <label>
          모집 상태
          <select
            value={d.closed ? "마감" : "모집 중"}
            onChange={(x) => update({ closed: x.target.value === "마감" })}
          >
            <option>모집 중</option>
            <option>마감</option>
          </select>
        </label>
      )}
      <label>
        집회 유형
        <select
          name="rallyType"
          value={selectedType}
          disabled={participantCount > 0}
          onChange={(x) => {
            const previous = x.target.value === "legacy" && e;
            const next = previous ? previous.mode : x.target.value;
            const kind = previous
              ? previous.kind
              : next === "일반 집회"
                ? "단체"
                : "개인";
            hosts[d.kind] = d.host;
            update({
              mode: next,
              kind,
              host: hosts[kind],
              expected: next === original.d.mode ? original.d.expected : "",
            });
          }}
        >
          <option>개인 집회</option>
          <option value="일반 집회">단체 집회</option>
          <option>1인 시위</option>
          {legacy && (
            <option value="legacy">
              기존 {e.kind} 주최 ·{" "}
              {e.mode === "1인 시위"
                ? "1인 교대"
                : e.mode === "개인 집회"
                  ? "시간대별 참여"
                  : "전체 일정 참여"}
            </option>
          )}
        </select>
      </label>
      {participantCount > 0 && (
        <p className="note">참여자가 있어 유형은 바꿀 수 없어요.</p>
      )}
      {posts.some((p) => p.mine || String(p.id) === d.claim) && (
        <label>
          기존 주장 가져오기
          <select
            value={d.claim}
            onChange={(ev) => update({ claim: ev.target.value })}
          >
            <option value="">연결 안 함</option>
            {posts
              .filter((p) => p.mine || String(p.id) === d.claim)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
          </select>
        </label>
      )}
      <label>
        집회 후원
        <select
          value={d.support || "off"}
          onChange={(ev) => update({ support: ev.target.value })}
        >
          <option value="off">받지 않음</option>
          <option value="test">테스트 후원 열기</option>
          <option disabled>실제 후원 · PASS 인증과 지급 계약 필요</option>
        </select>
      </label>
      {d.support === "test" && (
        <p className="note">
          실제 출금이나 정산 없이 예시 수수료 3%를 적용해요.
        </p>
      )}
      {["개인 집회", "1인 시위"].includes(d.mode) ? (
        <label>
          {d.mode === "1인 시위"
            ? "교대 간격 · 한 구간에 한 명"
            : "참여 시간 간격"}
          <select
            value={d.interval}
            onChange={(x) => update({ interval: x.target.value })}
          >
            {[15, 30, 60, 120].map((n) => (
              <option key={n} value={n}>
                {n}분
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {field("title", "집회명", true, "text", 60)}
      <div className="pair">
        <div>
        <label>
          분야
          <select
            aria-label="분야"
            value={auto?'auto':directCategory ? '직접입력' : d.cat}
            onChange={(x) => {
              if(x.target.value==='auto'){setAuto(true);setManualCategory(false);set(old=>({...old,cat:''}));S(false);return}
              const manual = x.target.value === '직접입력';
              setManualCategory(manual);
              update({cat: manual ? '' : x.target.value});
            }}
          >
            <option value="auto">{auto&&d.cat?`AI 자동 · ${d.cat}`:'AI 자동 분류'}</option>
            {[...topicChoices,'직접입력'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {auto&&<p role="status" className="note">{categoryNote||'집회명과 개최 목적을 입력하면 AI가 분야를 골라요.'}</p>}
        {directCategory && <label>분야 직접입력 *
          <input name="cat" required maxLength={24} autoFocus={manualCategory}
            placeholder="예: 지역사회" value={d.cat}
            onChange={(x)=>{setManualCategory(true);update({cat:x.target.value})}} />
        </label>}
        </div>
        {field(
          "host",
          d.kind === "개인" ? "공개 주최자명" : "단체명",
          true,
          "text",
          50,
        )}
      </div>
      {d.kind === "단체" && (
        <label>
          대표자 이름 * · 신고서용, 이 브라우저에만 저장
          <input
            required
            value={rep}
            maxLength={35}
            onChange={(x) => {
              R(x.target.value);
              S(false);
            }}
          />
        </label>
      )}
      <div className="pair">
        {field("start", "시작", true, "datetime-local")}
        {field("end", "종료", true, "datetime-local")}
      </div>
      <PlaceField
        place={d.place}
        pin={d.pin}
        change={(place, pin) => update({ place, pin })}
      />
      {!["개인 집회", "1인 시위"].includes(d.mode) && (
        <>
          {field("expected", "예상 인원(명)", true, "number")}
          <p className="note">
            {e && goalOf(e)
              ? `참여 목표는 최초 ${goalOf(e).toLocaleString()}명으로 유지돼요.`
              : "처음 등록한 예상 인원이 참여 목표가 돼요."}
          </p>
        </>
      )}
      {field("goal", "개최 목적", true, "area", 240)}
      <CoverPicker source={source} change={changeCover} disabled={busy||reading} restore={e?.cover&&cover!=='keep'?()=>{chooseCover('keep');S(false);imageFail('')}:undefined}/>
      {imageError&&<p role="alert">{imageError}</p>}
      {field("tags", "태그 · 띄어쓰기로 구분")}
      <h3>현장 안내</h3>
      {field("route", "행진 경로", false, "area", 350)}
      {field("schedule", "타임테이블", false, "area", 700)}
      <section>
        <h3>주장발표 모집 (선택)</h3>
        <label>
          발표 시간표
          <textarea
            name="agenda"
            autoComplete="off"
            rows={3}
            value={d.agenda}
            maxLength={1000}
            placeholder={"14:00 개회 발언\n14:10 자유 발언…"}
            onChange={(ev) => update({ agenda: ev.target.value })}
          />
        </label>
        <p className="note">
          한 줄에 한 명씩, 최대 50명까지 신청을 받아요. 비워 두면 발표를
          모집하지 않아요.
        </p>
      </section>
      {field("items", "준비물", false, "area", 160)}
      <p className="note">
        주최자 구호는 선택 사항이에요. 참여자가 투표로 뽑는 대표 구호와 별도로
        표시돼요.
      </p>
      <div className="pair">
        {field("call", "선창", !!d.response, "text", 30)}
        {field("response", "후창", !!d.call, "text", 30)}
      </div>
      {field("songTitle", "노래 제목", false, "text", 100)}
      {field("songUrl", "노래 링크 (선택)", false, "url", 800)}
      {field("facilities", "편의시설과 교통 안내", false, "area", 700)}
      {field("notice", "고정 공지", false, "area", 600)}
      <p className="note">
        임시 글은 이 브라우저에만 남아요. 공개 내용은 게시 전 AI로 검사해요.
        미리보기에서 신고 서류를 자동으로 작성할 수 있어요.
      </p>
      {error && <p role="alert">{error}</p>}
      {busy&&!source&&<p role="status">AI가 대표 이미지를 만들고 있어요. 등록이 끝날 때까지 기다려 주세요.</p>}
      <div className="actions rally-submit">
        <button className="btn" type="button" disabled={busy||reading} onClick={store}>
          {saved ? "임시 저장됨" : "임시 저장"}
        </button>
        <button className="btn" type="submit" value="preview" disabled={busy||reading||classifying}>미리보기</button>
        <button className="btn primary" type="submit" value="publish" disabled={busy||reading||classifying}>
          {busy ? source?'검사 중…':'생성 중…' : e ? "수정 저장" : "집회 등록"}
        </button>
      </div>
    </form>
  );
}
export function Parties({
  e,
  all,
  data,
  load,
  open,
}: Props & { all: Rally[]; data: Community }) {
  const [event, set] = useTabField(
      "partyEvent",
      e?.custom?.closed ? -1 : (e?.id ?? -1),
    ),
    [tab, T] = useTabField("partyTab", 0),
    [code, C] = useState(""),
    [name, N] = useTabField("partyName", ""),
    [place, P] = useTabField("partyPlace", ""),
    [meet, M] = useTabField("partyMeet", ""),
    [capacity, A] = useTabField("partyCapacity", "5"),
    [busy, D] = useState(false),
    [error, E] = useState(""),
    [confirm, F] = useState(""),
    [copied, K] = useState("");
  const nick = profile().nick;
  const list = data.parties.filter((p) => !e || p.event === e.id);
  const available = all.filter((x) => !x.closed && (!e || x.id === e.id));
  async function act(action: string, id?: number, member?: number) {
    D(true);
    E("");
    try {
      await request("/party", {
        action,
        id,
        member,
        nick,
        code,
        name,
        place,
        meet,
        event,
        capacity,
      });
      await load();
      F("");
      if (action === "create") {
        N("");
        P("");
        M("");
        A("5");
      }
      C("");
      T(0);
      if (action === "join" && e) open(24);
    } catch (x) {
      E(err(x));
    } finally {
      D(false);
    }
  }
  return (
    <div className="editor">
      <h2>{e ? "함께 갈 파티" : "내 파티"}</h2>
      {e && <p>{e.title}</p>}
      <div className="choices">
        {["파티 목록", "파티 만들기", "코드로 가입"].map((x, i) => (
          <button
            key={x}
            aria-pressed={i === tab}
            onClick={() => {
              T(i);
              E("");
              F("");
            }}
          >
            {x}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        <>
          {!list.length && (
            <p>
              참여 중인 파티가 없어요. 새 파티를 만들거나 초대 코드를 입력해
              주세요.
            </p>
          )}
          {list.map((p) => (
            <section key={p.id}>
              <h3>
                {p.name} · {p.members.length}/{p.capacity}명
              </h3>
              <button className="warm" onClick={() => open(p.event)}>
                {all.find((x) => x.id === p.event)?.title} ›
              </button>
              <p>
                {p.meet.replace("T", " ")} · {p.place}
              </p>
              {p.leader && (
                <div className="block">
                  초대 코드　<strong>{p.code}</strong>
                  <div className="tools">
                    <button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(p.code);
                          K(p.code);
                        } catch {
                          E("코드를 길게 눌러 복사해 주세요.");
                        }
                      }}
                    >
                      {copied === p.code ? "복사했어요" : "초대 코드 복사"}
                    </button>
                  </div>
                </div>
              )}
              {p.members.map((m) => (
                <div className="notice" key={m.id}>
                  {m.nick}
                  {m.leader ? (
                    " · 파티장"
                  ) : p.leader ? (
                    <button
                      disabled={busy}
                      onClick={() =>
                        confirm === "m" + m.id
                          ? act("kick", p.id, m.id)
                          : F("m" + m.id)
                      }
                    >
                      {confirm === "m" + m.id
                        ? "코드 변경 후 내보내기"
                        : "내보내기"}
                    </button>
                  ) : null}
                </div>
              ))}
              <div className="tools">
                <button
                  disabled={busy}
                  onClick={() =>
                    confirm === "p" + p.id
                      ? act(p.leader ? "disband" : "leave", p.id)
                      : F("p" + p.id)
                  }
                >
                  {confirm === "p" + p.id ? "한 번 더 눌러 " : ""}
                  {p.leader ? "파티 해산" : "파티 탈퇴"}
                </button>
              </div>
            </section>
          ))}
        </>
      ) : tab === 1 && !available.length ? (
        <>
          <p>파티를 만들 수 있는 모집 중인 집회가 없어요.</p>
          <button className="btn primary" onClick={() => open(23)}>
            집회 만들기
          </button>
        </>
      ) : (
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            void act(tab === 1 ? "create" : "join");
          }}
        >
          <div className="block">
            멤버에게 표시될 닉네임 · <strong>{nick}</strong>
            <br />
            <button type="button" className="warm" onClick={() => open(22)}>
              프로필에서 변경
            </button>
          </div>
          {tab === 1 ? (
            <>
              <label>
                집회
                <select
                  required
                  value={event === -1 ? "" : event}
                  onChange={(x) => set(Number(x.target.value))}
                >
                  <option value="">집회를 선택하세요</option>
                  {available.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                파티 이름
                <input
                  required
                  value={name}
                  maxLength={60}
                  onChange={(x) => N(x.target.value)}
                />
              </label>
              <label>
                정원 (파티장 포함)
                <input
                  required
                  type="number"
                  min={2}
                  max={100}
                  value={capacity}
                  onChange={(x) => A(x.target.value)}
                />
              </label>
              <KoreanDate
                name="meet"
                label="만날 시간"
                value={meet}
                onChange={M}
                required
                time
              />
              <PlaceField
                map={false}
                label="만날 장소"
                place={place}
                change={P}
              />
            </>
          ) : (
            <label>
              초대 코드
              <input
                required
                maxLength={12}
                value={code}
                onChange={(x) => C(x.target.value.trim().toUpperCase())}
              />
            </label>
          )}
          <p className="note">
            파티 가입은 집회 참여 신청과 별개예요. 명단과 약속은 멤버만 볼 수
            있어요. 같은 계정으로 다른 기기에서도 볼 수 있어요.
          </p>
          <button className="btn primary" disabled={busy}>
            {tab === 1 ? "파티 개설" : "가입하기"}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
