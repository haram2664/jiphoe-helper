import { RallyCall, LightMark, goalOf, progress } from "./RallyIcons";
import {Cover} from './Cover';
import { checkLabel } from "../fields";
import {Changes,rememberSchedules} from './RallyAi';
import {snapshot} from '../rallyAi';
import { Result } from "./Support";
import { Civic, MenuPanel, Account, Timeline, LinkTools } from "./Civic";
import { Menu, Compass, UserRound, Sparkles, ArrowUp, LoaderCircle, ArrowUpRight } from "lucide-react";
import { kst, slots, topicChoices } from "../fields";
import { useState, useEffect, useMemo, useRef, type ReactNode } from "react";
import { hostedMatches } from './recommend';
import {
  Plus,
  Pencil,
  Map as MapIcon,
  Bookmark,
  Search,
  Bell,
  LayoutGrid,
  List,
  Landmark,
  Volleyball,
  Building2,
  HardHat,
  Leaf,
  Ellipsis,
  ChevronDown,
  CalendarDays,
  GraduationCap,
  Drama,
  MapPin,
  Megaphone,
  X,
  ChevronRight,
} from "lucide-react";
import { type Rally } from "./events";
import { scheduleTopics } from './scheduleTopics';
import { LocateFixed } from "lucide-react";
import { distanceText, meters, useNearby } from "./nearby";
import Details from "./Details";
import "./rally.css";
import "./community.css";
import "./civic.css";
import "./cc.css";
import './arrival.css';
import { RallyMap } from './RallyMap';
import { Profile, Avatar } from "./Profile";
import { profile, scoped, request, formatDate, type Community } from "./community";
import { Editor, Parties, Filing } from "./Manage";
import { Admin } from "./Admin";
import { readTab, writeTab } from "./workspace";
const cats = ["전체", ...topicChoices.slice(0,5), "직접입력", "공개일정", ...topicChoices.slice(5)],
  icons = [
    LayoutGrid,
    Landmark,
    Volleyball,
    Building2,
    HardHat,
    Leaf,
    Ellipsis,
    CalendarDays,
    GraduationCap,
    Drama,
  ],
  pages = ["집회 찾기", "내 일정", "저장한 집회", "내 파티"];
function Popup({
  children,
  close,
  protect,
  restoreTop,
}: {
  children: ReactNode;
  close: () => void;
  protect: boolean;
  restoreTop: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  function dismiss(){
    const panel=ref.current;
    if(!panel || matchMedia('(prefers-reduced-motion: reduce)').matches)return close();
    if(panel.classList.contains('leaving'))return;
    panel.classList.add('leaving');
    const end=()=>{if(panel.isConnected)close()};
    Promise.allSettled(panel.getAnimations().map(a=>a.finished)).then(end);
  }
  useEffect(() => {
    ref.current?.showModal();
    if (ref.current && restoreTop) ref.current.scrollTop = restoreTop;
  }, []);
  return (
    <dialog
      ref={ref}
      lang="ko"
      onInvalidCapture={(event) => {
        const el = event.target;
        if (!(
          el instanceof HTMLInputElement ||
          el instanceof HTMLSelectElement ||
          el instanceof HTMLTextAreaElement
        ))
          return;
        if (el.classList.contains("date-guard")) return;
        const v = el.validity;
        el.setCustomValidity(
          v.valueMissing
            ? "필수 항목을 입력하거나 선택해 주세요."
            : v.typeMismatch
              ? "입력 형식을 확인해 주세요."
              : v.rangeUnderflow || v.rangeOverflow
                ? "허용된 범위의 숫자를 입력해 주세요."
                : "입력한 내용을 확인해 주세요.",
        );
        setTimeout(() => el.setCustomValidity(""), 0);
      }}
      onInputCapture={(event) => {
        const el = event.target;
        if (
          el instanceof HTMLInputElement ||
          el instanceof HTMLSelectElement ||
          el instanceof HTMLTextAreaElement
        )
          el.setCustomValidity("");
      }}
      onCancel={e=>{e.preventDefault();dismiss()}}
      onClick={(e) => {
        if (!protect && e.target === ref.current) dismiss();
      }}
    >
      <div className="inside">
        <button className="close" aria-label="닫기" onClick={dismiss}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}
export default function Home() {
  const [mapView,setMapView]=useState(false);
  const [topic,setTopic]=useState('');
  const [home,setHome]=useState(true),[phrase,type]=useState(''),[finding,wait]=useState(false);
  const [hits,results]=useState<Record<number,string>|null>(null),[fallback,warn]=useState(false);
  const searchId=useRef(0);
  async function discover(text:string){
    if(!text.trim()||finding)return;
    const id=++searchId.current;
    type(text);wait(true);warn(false);
    try{
      const r=await request<{matches:Record<number,string>}>('/discover',{text:text.trim()});
      if(id!==searchId.current)return;
      results(r.matches);Q('');
    }catch{
      if(id!==searchId.current)return;
      results(null);warn(true);Q(text.trim());
    }
    wait(false);setHome(false);C(0);P(0);S('추천순');window.scrollTo(0,0);
  }
  const [page, P] = useState(0),
    [cat, C] = useState(0),
    [q, Q] = useState(""),
    [sort, S] = useState("추천순"),
    [modal, M] = useState(-1),
    [busy, D] = useState(false),
    [error, E] = useState(""),
    [seen, V] = useState(localStorage.getItem("lastActivity") || ""),
    [status, state] = useState<"loading" | "error" | "ready">("loading");
  const [data, setData] = useState<Community>({
      entries: [],
      totals: {},
      parties: [],
      login: "",
      posts: [],
      saved: [],
      joined: [],
      slogans: [],
      stages: [],
      programs: [],
      supported: [],
      verified: 0,
      times: [],
    }),
    [target, setTarget] = useState<number>();
  const { saved, joined } = data,
    initial = useRef(true),
    [custom, customize] = useState("");
  const categoryInput = useRef<HTMLInputElement>(null);
  const [layout,setLayout]=useState(()=>{
    const saved=localStorage.getItem('candlecollect-layout');
    return saved==='list'||saved==='grid'?saved:matchMedia('(max-width:740px)').matches?'list':'grid';
  });
  function switchLayout(next:'list'|'grid'){
    setLayout(next);
    try{localStorage.setItem('candlecollect-layout',next)}catch{/* 현재 탭에만 적용 */}
  }
  const all: Rally[] = [
    ...data.entries.map(({ id, data: d, mine, check, policeSchedule, aiTopics }) => ({
      check,
      ...d,
      policeSchedule,
      publicTopics: scheduleTopics(d, policeSchedule, aiTopics),
      mode: d.mode === "대중집회" ? "일반 집회" : d.mode,
      id,
      mine,
      custom: d,

      art: ["정치", "환경", "노동", "스포츠", "기업"].includes(d.cat)
        ? ["정치", "환경", "노동", "스포츠", "기업"].indexOf(d.cat)
        : 5,

      date: formatDate(d.start, d.end),
      tags: d.tags || d.kind + "주최",
    })),
  ];
  const selected = all.find((e) => e.id === modal),
    focus = all.find((e) => e.id === target);
  const activity = all.filter((e) => e.mine || joined.includes(e.id));
  const signature = JSON.stringify(
    activity.map((e) => [e.id, e.notice, e.closed, e.start, e.place, e.mine]),
  );
  const sequence = useRef(0);
  const reading = useRef(false);
  const restoreTop = useRef(0);
  const editing = [22, 23, 24, 25, 30, 38, 39].includes(modal);
  const pause = useRef(false);
  pause.current = editing && modal!==22 && !(modal===30 && data.login);
  useEffect(() => {
    if (status !== "ready") return;
    restoreTop.current = 0;
    const save = () =>
      writeTab("rallyScreen", {
        login: data.login,
        page,
        cat,
        browse: !home && hits===null && !fallback,
        mapView,
        sort,
        custom,
        modal,
        target,
        top: document.querySelector("dialog[open]")?.scrollTop || 0,
      });
    save();
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [status, data.login, page, cat, home,mapView,hits,fallback,sort, custom, modal, target]);
  async function load(background = false) {
    if (background && reading.current) return;
    reading.current = true;
    const n = ++sequence.current;
    try {
      const latest = await request<Community>("");
      if (sequence.current === n && !(background && pause.current)) {
        const previous = sessionStorage.getItem("account");
        if (previous && previous !== latest.login) {
          M(-1);
          P(0);
        }
        sessionStorage.setItem("account", latest.login);
        sessionStorage.setItem(scoped('nickname'), latest.accountProfile?.nickname||'');
        if(latest.login)rememberSchedules(latest.entries,latest.joined);
        setData(latest);
        if (initial.current) {
          initial.current = false;
          const q = new URLSearchParams(window.location.search),
            r = Number(q.get("rally")),
            post = Number(q.get("post"));
          if (q.has('social')) M(latest.login ? 22 : 30);
          else if (q.has("support") || q.has("pass")) M(38);
          else if (latest.entries.some((e) => e.id === r)) M(r);
          else if (post) E("더 이상 제공하지 않는 링크예요.");
          else if (r) E("해당 집회를 찾을 수 없어요.");
          else {
            const last = readTab<{
              login: string;
              page: number;
              cat: number;
              browse?: boolean;
              mapView?: boolean;
              sort: string;
              custom: string;
              modal: number;
              target?: number;
              top: number;
            } | null>("rallyScreen", null);
            if (last && last.login === latest.login) {
              P(last.page);
              C(last.cat);
              if(last.browse){setHome(false);setMapView(!!last.mapView)}
              S(last.sort);
              customize(last.custom);
              const focus = latest.entries.find((e) => e.id === last.target);
              const valid =
                latest.entries.some((e) => e.id === last.modal) ||
                (latest.login &&
                  (last.modal === 22 ||
                    (last.modal === 23 && (!last.target || focus?.mine)) ||
                    (last.modal === 24 && (!last.target || focus)) ||
                    (last.modal === 25 && focus?.mine) ||
                    (last.modal === 37 && focus)));
              if (valid) {
                restoreTop.current = last.top;
                setTarget(last.target);
                M(last.modal);
              }
            }
          }
        }
        state("ready");
      }
    } catch {
      if (sequence.current === n) state("error");
    } finally {
      if (sequence.current === n) reading.current = false;
    }
  }
  function open(id: number, event?: number) {
    if (!data.login && [22, 23, 24, 25, 33, 34, 36, 37].includes(id)) id = 30;
    if (id !== 38 && new URLSearchParams(window.location.search).has("rally"))
      history.replaceState(history.state, "", window.location.pathname);
    setTarget(event);
    M(id);
    E("");
  }
  useEffect(() => {
    void load(true);
    const update = () => {
      if (!document.hidden && !pause.current) void load(true);
    };
    window.addEventListener("online", update);
    document.addEventListener("visibilitychange", update);
    const t = setInterval(() => {
      if (document.hidden || pause.current) return;
      void load(true);
    }, 5000);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const count = (e: Rally) => data.totals[e.id] || 0;
  const nearby = !home && !mapView && sort === "위치순";
  const location = useNearby(nearby);
  const distances = new Map(all.map((e) => [e.id, meters(e, location.point)]));
  const distance = (e: Rally) => distances.get(e.id) ?? Infinity;
  const suggested = useMemo(() => data.login && sort === '추천순' && page === 0
    ? hostedMatches(data.entries) : undefined,[data.login,data.entries,sort,page]);
  const now=kst();
  const interests = data.login ? profile().interests : [],
    active = (e: Rally) => !e.closed && e.end > now,
    matches = (e: Rally) => interests.includes(e.cat);
  const score = (e: Rally) =>
    (active(e) ? 150 : 0) +
    (suggested?.get(e.id)?.bonus ?? 0) +
    (matches(e) ? 15 : 0) +
    Math.min(18, 2.5 * Math.log2(count(e) + 1)) +
    7 /
      (1 + Math.max(0, Date.parse(e.start + "+09:00") - Date.now()) / 86400000);
  const publicTopics = [...new Set(all.flatMap(e=>e.publicTopics || []))].sort((a,b)=>a.localeCompare(b,'ko'));
  const list = home ? [] : all
    .filter(
      (e) =>
        (!hits||!!hits[e.id]) && (page === 0 || (page === 1 ? joined : saved).includes(e.id)) &&
        (!cat ||
          (cat === 7 ? !!e.publicTopics?.length && (!topic || e.publicTopics.includes(topic)) : e.publicTopics?.length ? cat !== 6 && e.publicTopics.includes(cats[cat]) : (cat === 6
            ? !custom.trim()
              ? !topicChoices.includes(e.cat)
              : e.cat.toLowerCase().replace(/\s/g,'').includes(custom.toLowerCase().replace(/\s/g,''))
            : e.cat === cats[cat]))) &&
        Object.values(e)
          .join(" ")
          .replace(/[#\s]/g, "")
          .includes(q.replace(/[#\s]/g, "")),
    )
    .sort((a, b) =>
      sort === "추천순"
        ? score(b) - score(a) ||
          a.start.localeCompare(b.start)
        : sort === "참여순"
          ? count(b) - count(a)
          : nearby && distance(a) !== distance(b)
            ? distance(a) - distance(b)
            : a.start.localeCompare(b.start),
    );
  function change(i: number) {
    if (i && !data.login) return open(30);
    setMapView(false);
    searchId.current++;wait(false);setHome(false);results(null);warn(false);
    P(i);
    C(0);
    Q("");
    M(-1);
    window.scrollTo(0, 0);
  }
  async function join(id: number) {
    if (!data.login) return open(30);
    D(true);
    E("");
    try {
      await request("/attendance/" + id, { join: !joined.includes(id) });
      await load();
    } catch (err) {
      E(
        (err as Error).message ||
          "처리하지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
    } finally {
      D(false);
    }
  }
  function save(id: number) {
    return (
      <button
        className={"save " + (saved.includes(id) ? "marked" : "")}
        aria-label={saved.includes(id) ? "저장 취소" : "집회 저장"}
        onClick={() => {
          if (!data.login) return open(30);
          void request("/act", { kind: "save", id, on: !saved.includes(id) })
            .then(() => load())
            .catch((e) => E(e.message));
        }}
      >
        <Bookmark
          size={19}
          fill={saved.includes(id) ? "currentColor" : "none"}
        />
      </button>
    );
  }
  function action(e: Rally) {
    if (["개인 집회", "1인 시위"].includes(e.mode))
      return (
        <button className="btn primary" onClick={() => open(37, e.id)}>
          {joined.includes(e.id) ? "시간 변경" : "시간 선택"}
        </button>
      );
    return (
      <button
        className={"btn primary " + (joined.includes(e.id) ? "joined" : "")}
        disabled={busy || (!active(e) && !joined.includes(e.id))}
        onClick={() => join(e.id)}
      >
        {joined.includes(e.id)
          ? "참여 취소"
          : !active(e)
            ? "모집 마감"
            : "참여하기"}
      </button>
    );
  }
  const people = (e: Rally) => (
    <span className="people">
      <LightMark size={18} />
      <b>{count(e).toLocaleString()}명</b> 참여
      {goalOf(e) > 0 && (
        <span>
          · 목표 {goalOf(e).toLocaleString()}명 ·{" "}
          {progress(count(e), goalOf(e))}%
        </span>
      )}
    </span>
  );
  return (
    <Civic.Provider value={{ data, open, change, load, target, modal }}>
      <div className={'rally edition '+(home?'welcome':'browse')}>
        <a href="#main" className="skip">
          본문 바로가기
        </a>
        <header>
          <div className="wrap bar">
            <button
              className="brand"
              aria-label="candlecollect 홈"
              onClick={() => {change(0);setHome(true);type('')}}
            >
              <img width="56" height="36" src="/cc.png" alt="candlecollect" />
            </button>
            <button className="explore" aria-pressed={!home&&!mapView&&!page} onClick={()=>change(0)}><Compass size={18}/>둘러보기</button>
            <button className="publish" disabled={status==='loading'} onClick={()=>open(23)}><Plus size={17}/>집회 만들기</button>
            <button className="geo-tab" aria-pressed={mapView} onClick={()=>{change(0);setMapView(true)}}><MapIcon size={18}/>지도</button>
            <button
              className="hamb"
              aria-label="메뉴 열기"
              aria-expanded={modal === 29}
              onClick={() => open(29)}
            >
              <Menu size={18} /><span>메뉴</span>
            </button>
            <button
              className={
                "bell " + (activity.length && seen !== signature ? "dot" : "")
              }
              aria-label="알림"
              onClick={() => {
                M(21);
                V(signature);
                localStorage.setItem("lastActivity", signature);
              }}
            >
              <Bell size={19} />
            </button>
            {data.login ? (
              <button aria-label="내 프로필" onClick={() => open(22)}>
                <Avatar revision={data.accountProfile?.revision} />
              </button>
            ) : (
              <button className="signin" onClick={() => open(30)}>
                <UserRound size={17}/>로그인
              </button>
            )}
          </div>
        </header>
        {home?<main key="home" id="main" className="landing">
          <div className="question-box">
            <h1>어떤 집회를 찾고 있나요?</h1>
            <form className="ask" onSubmit={e=>{e.preventDefault();void discover(phrase)}}>
              <Sparkles aria-hidden size={25}/>
              <input name="query" enterKeyHint="search" aria-label="AI 집회 검색" autoComplete="off" maxLength={180} value={phrase} readOnly={finding} onChange={e=>type(e.target.value)} placeholder="AI에게 원하는 집회를 말해 보세요…"/>
              <button aria-label="AI 검색 실행" disabled={finding||!phrase.trim()}>{finding?<LoaderCircle className="turn"/>:<ArrowUp size={25}/>}</button>
            </form>
            {finding?<p role="status">AI가 공개 집회에서 조건에 맞는 일정을 찾고 있어요…</p>:<div className="ideas">{['이번 주말 집회','서울에서 열리는 집회','환경 보호 집회'].map(x=><button key={x} onClick={()=>discover(x)}>{x}<ArrowUpRight size={15}/></button>)}</div>}
            {status==='error'&&<button onClick={()=>load()}>집회 목록을 불러오지 못했어요. 다시 시도</button>}
          </div>
        </main>:mapView?<main key="map" id="main" className="wrap">
          <RallyMap events={all} open={open} status={status} retry={()=>load()}/>
        </main>:<main key={hits||fallback?'results':page} id="main" className="wrap">
          {(hits||fallback)&&<div className="search-note"><Sparkles size={18}/><span>{fallback?'AI 검색을 완료하지 못해 일반 검색 결과를 보여 드려요.':`AI 검색 · ${phrase}`}</span><button onClick={()=>{change(0);setHome(true)}}>조건 수정</button><button onClick={()=>change(0)}>전체 보기</button></div>}
          <div className="searchrow">
            <div className="finder">
              <Search size={23} />
              <input
                name="q"
                autoComplete="off"
                type="search"
                aria-label="집회 검색"
                value={q}
                onChange={(e) => Q(e.target.value)}
                placeholder={hits?'결과 내 검색…':'집회명, 장소, 주최자 검색…'}
              />
            </div>
          </div>
          <div className="cats">
            {[0,7,1,2,3,4,5,8,9,6].map(i => {
              const v = cats[i];
              const Icon = icons[i];
              return (
                <button key={v} aria-pressed={cat === i} onClick={() => {
                  C(i);
                  setTopic('');
                  if(i===6) categoryInput.current?.focus();
                }}>
                  <Icon size={17} />
                  {v}
                </button>
              );
            })}
          </div>
          {cat === 7 && publicTopics.length>0 && <label className="public-topic">주제·유형
            <select value={topic} onChange={e=>setTopic(e.target.value)}>
              <option value="">전체 공개일정</option>
              {publicTopics.map(name=><option key={name} value={name}>{name}</option>)}
            </select>
          </label>}
          {cat === 6 && (
            <label className="finder category-search">
              분야 직접입력
              <input
                ref={categoryInput}
                autoFocus
                type="search"
                maxLength={24}
                value={custom}
                placeholder="예: 지역사회, 환경보호"
                onChange={(e) => customize(e.target.value)}
              />
            </label>
          )}
          <div className="heading">
            <h1>
              {q||hits ? "검색 결과" : page ? pages[page] : cat ? cats[cat] : "전체 집회"}{" "}
              <em>{list.length}</em>
            </h1>

            <label>
              <select
                aria-label="정렬"
                value={sort}
                onChange={(e) => S(e.target.value)}
              >
                <option>추천순</option>
                <option>일정순</option>
                <option>위치순</option>
                <option>참여순</option>
              </select>
              <ChevronDown size={16} />
            </label>
            <div role="group" aria-label="집회 배치" className="layout-switch">
              <button aria-label="격자 보기" title="격자 보기" aria-pressed={layout==='grid'} onClick={()=>switchLayout('grid')}><LayoutGrid size={18}/></button>
              <button aria-label="목록 보기" title="목록 보기" aria-pressed={layout==='list'} onClick={()=>switchLayout('list')}><List size={20}/></button>
            </div>
          </div>
          {nearby && (
            <div className="nearby" role="status">
              <LocateFixed size={18} />
              <div>
                {location.error ||
                  (location.point
                    ? "내 위치에서 가까운 순 · 직선거리 기준"
                    : "현재 위치를 확인하고 있어요…")}
                {location.error ? (
                  <>
                    <p>현재는 일정순으로 표시해요.</p>
                    {window.self !== window.top && (
                      <a
                        href={window.location.href}
                        target="_blank"
                        rel="noreferrer"
                      >
                        새 창에서 열기
                      </a>
                    )}
                  </>
                ) : location.point &&
                  list.some((x) => !Number.isFinite(distance(x))) ? (
                  <p>위치가 등록되지 않은 집회는 맨 아래에 표시해요.</p>
                ) : null}
              </div>
              {location.error ? (
                <button onClick={location.retry}>다시 시도</button>
              ) : (
                <button onClick={() => S("일정순")}>위치 끄기</button>
              )}
            </div>
          )}
          <div className={`cards compact layout-${layout}`}>
            {list.map((e) => (
              <article key={e.id}>
                <div className="art">
                  <button
                    aria-label={e.title + " 상세 보기"}
                    onClick={() => M(e.id)}
                  >
                    <Cover source={e.cover} loading="lazy"/>
                  </button>
                  <span>
                    {e.publicTopics?.length ? '공개일정' : e.cat}
                    {e.mine ? " · 주최" : ""}
                  </span>
                  {save(e.id)}
                </div>
                <div className="copy">
                  {!!e.publicTopics?.length && <div className="schedule-topics">{e.publicTopics.join(' · ')}</div>}
                  {hits&&<p className="match-note"><Sparkles size={15}/>{hits[e.id]}</p>}
                  <div className="titleLine">
                    <button onClick={() => M(e.id)}>{e.title}</button>
                    <small className={e.check?.confirmed ? "" : "no"}>
                      {checkLabel(e.check)}
                    </small>
                  </div>
                  <div className="byline">
                    {e.mine && <button className="owner-edit" onClick={()=>open(23,e.id)}><Pencil size={14}/>집회 편집</button>}
                    {e.closed && <strong>모집 마감</strong>}
                    <span>
                      {e.kind === "단체" && e.mode !== "1인 시위"
                        ? "단체 집회"
                        : e.mode}{" "}
                      · {e.host}
                    </span>
                    {e.custom.tags && (
                      <span className="tags">
                        {e.tags.split(" ").map((x) => (
                          <span key={x}>#{x}</span>
                        ))}
                      </span>
                    )}
                    {page === 0 &&
                      sort === "추천순" &&
                      active(e) &&
                      (suggested?.has(e.id) || matches(e)) && <small className="match-reason">{suggested?.get(e.id)?.reason ?? '관심 분야'}</small>}
                  </div>
                  {page === 1 &&
                    data.times
                      .filter((t) => t.event === e.id && t.mine)
                      .map((t) => {
                        const s = slots(e)[t.slot];
                        return (
                          s && (
                            <p className="why" key={t.slot}>
                              {formatDate(s.start, s.end)}
                            </p>
                          )
                        );
                      })}
                  <div className="meta">
                    <CalendarDays />
                    <span>{e.date}</span>
                  </div>
                  <div className="meta">
                    <MapPin />
                    {nearby && location.point && (
                      <strong className="distance">
                        {distanceText(distance(e))}
                      </strong>
                    )}
                    <span>{e.place}</span>
                  </div>
                  <div className="meta">
                    <Megaphone />
                    <span>{e.goal}</span>
                  </div>
                  {page===1&&<Changes key={JSON.stringify(snapshot(e))} e={e}/>}
                  <div className="card-foot">
                    {people(e)}
                    <div className="actions">
                      <button className="btn" onClick={() => M(e.id)}>
                        세부정보
                      </button>
                      {action(e)}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {status === "error" ? (
            <div className="nothing" role="alert">
              집회 목록을 갱신하지 못했어요.
              <button className="btn" onClick={() => void load()}>
                다시 시도
              </button>
            </div>
          ) : status === "loading" ? (
            <div className="nothing" role="status">
              집회를 불러오는 중…
            </div>
          ) : (
            !list.length &&
            (page === 0 && !cat && !q && !hits ? (
              <section className="first-rally">
                <div>
                  <h2>첫 집회를 열어보세요</h2>
                  <p>집회 일정을 알리고 발표할 사람을 모집해 보세요.</p>
                  <button className="btn primary" onClick={() => open(23)}>
                    <Plus size={19} />첫 집회 만들기
                  </button>
                </div>
                <RallyCall />
              </section>
            ) : (
              <div className="nothing" role="status">
                {q || cat || hits
                  ? "조건에 맞는 집회가 없어요."
                  : page === 1
                    ? "참여한 집회가 없어요."
                    : "저장한 집회가 없어요."}
                <button className="btn" onClick={() => change(0)}>
                  전체 집회 보기
                </button>
              </div>
            ))
          )}
        </main>}
        {modal >= 0 && (
          <Popup
            key={modal}
            protect={editing || modal > 100}
            restoreTop={restoreTop.current}
            close={() => {
              M(-1);
              if (window.location.search)
                history.replaceState(null, "", window.location.pathname);
            }}
          >
            {modal === 38 ? (
              <Result />
            ) : modal === 39 ? (
              <Admin />
            ) : modal === 29 ? (
              <MenuPanel />
            ) : modal === 30 ? (
              <Account />
            ) : modal === 37 && focus ? (
              <Timeline e={focus} stale={status === "error"} />
            ) : modal === 22 ? (
              <Profile
                load={load}
                open={open}
                change={change}
                joined={joined.length}
                saved={saved.length}
                data={data}
              />
            ) : modal === 23 && target && !focus?.mine ? (
              <p role="alert">삭제되었거나 편집할 수 없는 집회예요.</p>
            ) : modal === 23 ? (
              <Editor
                participantCount={focus ? count(focus) : 0}
                posts={data.posts}
                e={focus}
                open={open}
                load={load}
              />
            ) : modal === 24 ? (
              <Parties
                e={focus}
                all={all}
                data={data}
                load={load}
                open={open}
              />
            ) : modal === 25 && focus?.mine ? (
              <Filing e={focus} />
            ) : modal === 21 ? (
              <>
                <h2>알림</h2>
                {!activity.length && (
                  <p>참여하거나 주최한 집회의 소식이 여기에 표시돼요.</p>
                )}
                {activity.map((e) => (
                  <button className="notice" key={e.id} onClick={() => M(e.id)}>
                    <span>
                      {e.mine ? "주최" : "참여"} · {e.title}
                      <br />
                      <strong>{e.closed ? "모집 마감" : e.date}</strong>
                      {e.notice && <p className="multiline">{e.notice}</p>}
                    </span>
                    <ChevronRight />
                  </button>
                ))}
              </>
            ) : (
              !selected ? <p role="alert">더 이상 볼 수 없는 집회예요.</p> : (
                <Details
                  tools={
                    <>
                      <LinkTools
                        target="rally"
                        id={selected.id}
                        title={selected.title}
                      />

                      <div className="tools">
                        <a
                          href="https://minwon24.police.go.kr/cvlcpt/cvlcptAplyGdList.do"
                          target="_blank"
                          rel="noreferrer"
                        >
                          경찰민원24 · 집회 신고 안내 검색
                        </a>
                        <button onClick={() => open(24, selected.id)}>
                          함께 갈 파티
                        </button>
                        {selected.mine && (
                          <>
                            <button onClick={() => open(23, selected.id)}>
                              집회 편집 · 모집 관리
                            </button>
                            <button onClick={() => open(25, selected.id)}>
                              신고서 작성
                            </button>
                          </>
                        )}
                      </div>
                    </>
                  }
                  showHistory={data.supported.includes(selected.id)}
                  e={selected}
                  footer={
                    <>
                      {people(selected)}
                      {action(selected)}
                    </>
                  }
                />
              )
            )}{" "}
            {error && <p role="alert">{error}</p>}
          </Popup>
        )}
        {error && modal < 0 && (
          <button aria-live="polite" className="toast" onClick={() => E("")}>
            {error} ×
          </button>
        )}
      </div>
    </Civic.Provider>
  );
}
