import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  Plus,
  Bookmark,
  Search,
  Flame,
  Bell,
  LayoutGrid,
  Landmark,
  Volleyball,
  Building2,
  HardHat,
  Leaf,
  Ellipsis,
  ChevronDown,
  CalendarDays,
  MapPin,
  Megaphone,
  UsersRound,
  X,
  ChevronRight,
} from "lucide-react";
import { type Rally } from "./events";
import { LocateFixed } from "lucide-react";
import { distanceText, meters, useNearby } from "./nearby";
import Details from "./Details";
import "./rally.css";
import "./community.css";
import { Profile, Avatar } from "./Profile";
import { profile, request, formatDate, type Community } from "./community";
import { Editor, Parties, Filing } from "./Manage";
const cats = ["전체", "정치", "스포츠", "기업", "노동", "환경", "기타"],
  icons = [
    LayoutGrid,
    Landmark,
    Volleyball,
    Building2,
    HardHat,
    Leaf,
    Ellipsis,
  ],
  pages = ["집회 찾기", "참여 집회", "저장한 집회", "내 파티"];
function read(key: string): number[] {
  return (JSON.parse(localStorage.getItem(key) || "[]") as number[]).filter(
    (id) => id > 100,
  );
}
function toggle(key: string, arr: number[], id: number) {
  const next = arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id];
  localStorage.setItem(key, JSON.stringify(next));
  return next;
}
function Popup({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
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
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inside">
        <button className="close" aria-label="닫기" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}
export default function Home() {
  const [page, P] = useState(0),
    [cat, C] = useState(0),
    [q, Q] = useState(""),
    [sort, S] = useState("일정순"),
    [saved, B] = useState(() => read("saved")),
    [joined, J] = useState(() => read("joined")),
    [totals, T] = useState<Record<number, number>>({}),
    [modal, M] = useState(-1),
    [busy, D] = useState(false),
    [error, E] = useState(""),
    [seen, V] = useState(localStorage.getItem("lastActivity") || ""),
    [status, state] = useState<"loading" | "error" | "ready">("loading");
  const [data, setData] = useState<Community>({ entries: [], parties: [] }),
    [target, setTarget] = useState<number>();
  const all: Rally[] = [
    ...data.entries.map(({ id, data: d, mine }) => ({
      ...d,
      id,
      mine,
      custom: d,

      art: ["정치", "환경", "노동", "스포츠", "기업", "기타"].indexOf(d.cat),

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
  async function load() {
    const n = ++sequence.current;
    try {
      const latest = await request<Community>("");
      if (sequence.current === n) {
        setData(latest);
        state("ready");
      }
    } catch {
      if (sequence.current === n) state("error");
    }
  }
  function open(id: number, event?: number) {
    setTarget(event);
    M(id);
    E("");
  }
  async function refresh() {
    try {
      const data: { event: number; total: number }[] = await (
        await fetch("/api/attendance")
      ).json();
      T(Object.fromEntries(data.map((x) => [x.event, x.total])));
      E((previous) =>
        previous === "참여 인원을 불러오지 못했어요." ? "" : previous,
      );
    } catch {
      E("참여 인원을 불러오지 못했어요.");
    }
  }
  useEffect(() => {
    void load();
    void refresh();
    const t = setInterval(() => {
      if (document.hidden) return;
      void refresh();
      void load();
    }, 5000);
    return () => clearInterval(t);
  }, []);
  const count = (e: Rally) => totals[e.id] || 0;
  const nearby = sort === "위치순";
  const location = useNearby(nearby);
  const distances = new Map(all.map((e) => [e.id, meters(e, location.point)]));
  const distance = (e: Rally) => distances.get(e.id) ?? Infinity;
  const list = all
    .filter(
      (e) =>
        (page === 0 || (page === 1 ? joined : saved).includes(e.id)) &&
        (!cat || e.cat === cats[cat]) &&
        Object.values(e)
          .join(" ")
          .replace(/[#\s]/g, "")
          .includes(q.replace(/[#\s]/g, "")),
    )
    .sort((a, b) =>
      sort === "참여순"
        ? count(b) - count(a)
        : nearby && distance(a) !== distance(b)
          ? distance(a) - distance(b)
          : a.start.localeCompare(b.start),
    );
  const temp = (36.5 + joined.length * 0.5).toFixed(1);
  function change(i: number) {
    P(i);
    C(0);
    Q("");
    M(-1);
    window.scrollTo(0, 0);
  }
  async function join(id: number) {
    D(true);
    E("");
    try {
      const key = "ticket" + id,
        ticket = localStorage.getItem(key) || crypto.randomUUID();
      localStorage.setItem(key, ticket);
      const res = await fetch("/api/attendance/" + id, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket, join: !joined.includes(id) }),
      });
      if (!res.ok) throw Error();
      J(toggle("joined", joined, id));
      await refresh();
    } catch {
      E("처리하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      D(false);
    }
  }
  function save(id: number) {
    return (
      <button
        className={"save " + (saved.includes(id) ? "marked" : "")}
        aria-label={saved.includes(id) ? "저장 취소" : "집회 저장"}
        onClick={() => B(toggle("saved", saved, id))}
      >
        <Bookmark
          size={19}
          fill={saved.includes(id) ? "currentColor" : "none"}
        />
      </button>
    );
  }
  function action(e: Rally) {
    return (
      <button
        className={"btn primary " + (joined.includes(e.id) ? "joined" : "")}
        disabled={busy || !!(e.custom?.closed && !joined.includes(e.id))}
        onClick={() => join(e.id)}
      >
        {joined.includes(e.id)
          ? "참여 취소"
          : e.custom?.closed
            ? "모집 마감"
            : "참여하기"}
      </button>
    );
  }
  const people = (e: Rally) => (
    <span className="people">
      <UsersRound size={17} />
      <b>{count(e).toLocaleString()}명</b> 참여 중
    </span>
  );
  return (
    <div className="rally">
      <a href="#main" className="skip">
        본문 바로가기
      </a>
      <header>
        <div className="wrap bar">
          <button className="brand" onClick={() => change(0)}>
            <img src="/candle.svg" alt="" />
            집회도우미
          </button>
          <nav>
            {pages.map((v, i) => (
              <button
                key={v}
                className={page === i ? "on" : ""}
                onClick={() => (i === 3 ? open(24) : change(i))}
              >
                {v}
              </button>
            ))}
          </nav>
          <button className="temp" onClick={() => M(20)}>
            <Flame size={21} fill="#ff711e" /> {temp}°C{" "}
            <ChevronRight size={15} />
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
            <Bell size={23} />
          </button>
          <button aria-label="내 프로필" onClick={() => open(22)}>
            <Avatar photo={profile().photo} />
          </button>
        </div>
      </header>
      <main id="main" className="wrap">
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
              placeholder="집회명, 장소, 주최, 키워드 검색"
            />
          </div>
          <button className="btn primary create" onClick={() => open(23)}>
            <Plus size={18} />
            집회 만들기
          </button>
        </div>
        <div className="cats">
          {cats.map((v, i) => {
            const Icon = icons[i];
            return (
              <button key={v} aria-pressed={cat === i} onClick={() => C(i)}>
                <Icon size={17} />
                {v}
              </button>
            );
          })}
        </div>
        <div className="heading">
          <h1>
            {q ? "검색 결과" : page ? pages[page] : "전체 집회"}{" "}
            <em>{list.length}</em>
          </h1>

          <label>
            <select
              aria-label="정렬"
              value={sort}
              onChange={(e) => S(e.target.value)}
            >
              <option>일정순</option>
              <option>위치순</option>
              <option>참여순</option>
            </select>
            <ChevronDown size={16} />
          </label>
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
        <div className="cards">
          {list.map((e) => (
            <article key={e.id}>
              <div className="art">
                <button
                  aria-label={e.title + " 상세 보기"}
                  onClick={() => M(e.id)}
                >
                  <img
                    loading={e.id > 2 ? "lazy" : "eager"}
                    width="960"
                    height="400"
                    src={`/r${e.art}.webp`}
                    alt=""
                  />
                </button>
                <span>
                  {e.cat}
                  {e.mine ? " · 주최" : ""}
                </span>
                {save(e.id)}
              </div>
              <div className="copy">
                <div className="titleLine">
                  <button onClick={() => M(e.id)}>{e.title}</button>
                  <small className="no">
                    {e.closed ? "모집 마감" : "신고 미확인"}
                  </small>
                </div>
                <div className="host">{e.host}</div>
                <div className="tags">
                  {e.tags.split(" ").map((x) => (
                    <span key={x}>#{x}</span>
                  ))}
                </div>
                <div className="meta">
                  <CalendarDays />
                  {e.date}
                </div>
                <div className="meta">
                  <MapPin />
                  {nearby && location.point && (
                    <strong className="distance">
                      {distanceText(distance(e))}
                    </strong>
                  )}
                  {e.place}
                </div>
                <div className="meta">
                  <Megaphone />
                  {e.goal}
                </div>
                {people(e)}
                <div className="actions">
                  <button className="btn" onClick={() => M(e.id)}>
                    세부정보
                  </button>
                  {action(e)}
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
          (page === 0 && !cat && !q ? (
            <section className="first-rally">
              <div>
                <h2>아직 등록된 집회가 없어요</h2>
                <p>함께할 사람들에게 집회 일정과 장소를 알려주세요.</p>
                <button className="btn primary" onClick={() => open(23)}>
                  <Plus size={19} />첫 집회 만들기
                </button>
              </div>
            </section>
          ) : (
            <div className="nothing">
              {q || cat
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
      </main>
      {modal >= 0 && (
        <Popup key={modal} close={() => M(-1)}>
          {modal === 22 ? (
            <Profile
              open={open}
              change={change}
              joined={joined.length}
              saved={saved.length}
              data={data}
            />
          ) : modal === 23 ? (
            <Editor e={focus} open={open} load={load} />
          ) : modal === 24 ? (
            <Parties e={focus} all={all} data={data} load={load} open={open} />
          ) : modal === 25 && focus?.mine ? (
            <Filing e={focus} />
          ) : modal === 20 ? (
            <>
              <h2>나의 촛불 온도</h2>
              <div className="heat">
                <Flame size={56} fill="currentColor" />
                {temp}°C
              </div>
              <p>
                참여 집회 {joined.length}개 · 저장한 집회 {saved.length}개
              </p>
              <p>
                36.5°C에서 시작해 집회 한 곳에 참여할 때마다 0.5°C씩 올라가요.
                취소하면 다시 내려가요. 이 브라우저의 신청 내역을 기준으로 해요.
              </p>
              <button className="btn primary" onClick={() => change(1)}>
                참여 집회 보기
              </button>
            </>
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
            selected && (
              <Details
                tools={
                  <div className="tools">
                    <button onClick={() => open(24, selected.id)}>
                      함께 갈 파티
                    </button>
                    {selected.mine && (
                      <>
                        <button onClick={() => open(23, selected.id)}>
                          집회 수정 · 모집 관리
                        </button>
                        <button onClick={() => open(25, selected.id)}>
                          신고서 작성
                        </button>
                      </>
                    )}
                  </div>
                }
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
  );
}
