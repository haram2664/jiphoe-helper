import type { Draft } from "../fields";
export * from "../fields";
export type Entry = {
  policeSchedule?: boolean;
  aiTopics?: string[];
  id: number;
  data: Draft;
  mine: boolean;
  check?: import("../fields").PoliceCheck;
};
export type Party = {
  id: number;
  event: number;
  name: string;
  meet: string;
  place: string;
  capacity: number;
  code: string;
  leader: boolean;
  members: { id: number; nick: string; leader: boolean }[];
};
export type Post = {
  id: number;
  title: string;
  body: string;
  demand: string;
  mine: number;
};
export type Community = {
  totals: Record<number, number>;
  verified: number;
  supported: number[];
  programs: {
    event: number;
    revision: number;
    slots: {
      title: string;
      body: string;
      mine: boolean;
      state: string;
      key: string;
    }[];
  }[];
  login: string;
  accountProfile?: { nickname:string; socialName:string; revision:string };
  joined: number[];
  saved: number[];
  posts: Post[];
  times: { event: number; slot: number; mine: number; total: number }[];
  slogans: {
    event: number;
    id: number;
    body: string;
    total: number;
    voted: number;
  }[];
  stages: { event: number; position: number; live: number }[];
  entries: Entry[];
  parties: Party[];
};
export function local<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function scoped(key: string) {
  return key + ":" + (sessionStorage.getItem("account") || "guest");
}
export function profile() {
  const saved=local(scoped("personal"), {
    nick: "촛불지기",
    bio: "",
    interests: [] as string[],
    photo: "",
  });
  const account=sessionStorage.getItem('account');
  return {...saved,nick:account ? sessionStorage.getItem(scoped('nickname'))||'촛불지기' : saved.nick};
}
export function displayName(data: Community){
  return data.accountProfile?.nickname || data.accountProfile?.socialName || '촛불지기';
}
export async function request<T = unknown>(
  path: string,
  body?: unknown,
): Promise<T> {
  const token = localStorage.getItem("device") || crypto.randomUUID();
  localStorage.setItem("device", token);
  const direct =
    path.startsWith("/account/") || path.startsWith("/attendance/");
  const url = (direct ? "/api" : "/api/community") + path;
  const shift =
    path === "/act" && (body as { kind?: string })?.kind === "shift";
  // 조회와 참여 상태 지정만 재시도한다. 결제나 새 글은 다시 보내지 않는다.
  const repeat = !body || shift || path.startsWith("/attendance/");
  const delays = repeat ? [0, 450, 1250] : [0];
  for (const delay of delays) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    const res = await fetch(url, {
      method: body ? "POST" : "GET",
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: repeat ? AbortSignal.timeout(8000) : undefined,
    }).catch(() => null);
    if (!res || res.status >= 500 || res.status === 408) continue;
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== "object") continue;
    if (!res.ok)
      throw Error(
        data.error || "요청을 처리하지 못했어요. 다시 시도해 주세요.",
      );
    if (!path && (!Array.isArray(data.entries) || !data.totals)) continue;
    return data;
  }
  throw Error(
    !body
      ? "연결이 불안정해요. 잠시 후 다시 시도해 주세요."
      : repeat
        ? "연결이 불안정해요. 잠시 후 신청 상태를 다시 확인해 주세요."
        : "연결이 끊겨 처리 결과를 확인하지 못했어요. 다시 시도하기 전에 내역을 확인해 주세요.",
  );
}
export function formatDate(start: string, end: string) {
  return (
    start.replace("T", " ").replaceAll("-", ".") +
    " ~ " +
    (end.startsWith(start.slice(0, 10))
      ? end.slice(11)
      : end.replace("T", " ").replaceAll("-", "."))
  );
}
