import type { Draft } from "../fields";
export * from "../fields";
export type Entry = { id: number; data: Draft; mine: boolean };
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
export type Community = { entries: Entry[]; parties: Party[] };
export function local<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function profile() {
  return local("personal", {
    nick: "촛불지기",
    bio: "",
    interests: [] as string[],
    photo: "",
  });
}
export async function request<T = unknown>(
  path: string,
  body?: unknown,
): Promise<T> {
  const token = localStorage.getItem("device") || crypto.randomUUID();
  localStorage.setItem("device", token);
  const res = await fetch("/api/community" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "처리하지 못했어요.");
  return data;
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
