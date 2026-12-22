import type { Draft } from "./fields";

export const fields = {
  title: "집회명",
  start: "시작",
  end: "종료",
  place: "집결 장소",
  goal: "개최 목적",
  route: "행진 경로",
  schedule: "타임테이블",
  items: "준비물",
};
export type Extracted = Partial<Pick<Draft, keyof typeof fields>>;
export const ideaFields = {
  title: "집회명",
  goal: "개최 목적",
  cat: "분야",
  start: "시작",
  end: "종료",
  place: "집결 장소",
  schedule: "진행 순서",
  call: "선창",
  response: "후창",
  items: "준비물",
  notice: "고정 공지",
  tags: "태그",
};
export type Idea = Partial<Pick<Draft, keyof typeof ideaFields>>;
export const tracked = {
  start: "시작",
  end: "종료",
  place: "집결 장소",
  schedule: "타임테이블",
  items: "준비물",
  route: "행진 경로",
  notice: "고정 공지",
  closed: "모집 상태",
};
export type Snapshot = Record<keyof typeof tracked, string>;
export function snapshot(d: Draft): Snapshot {
  return Object.fromEntries(
    (Object.keys(tracked) as (keyof Snapshot)[]).map((k) => [
      k,
      k === "closed" ? (d.closed ? "마감" : "모집 중") : String(d[k] || ""),
    ]),
  ) as Snapshot;
}
export function masked(s: string) {
  return s
    .replace(/[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}/g, "[이메일 숨김]")
    .replace(/\d{6}[- ]?[1-8]\d{6}/g, "[번호 숨김]")
    .replace(
      /(?:\+82[ .-]?0?|0)(?:1[016789]|2|[3-6]\d|70)[.\s-]?\d{3,4}[.\s-]?\d{4}/g,
      "[연락처 숨김]",
    )
    .replace(/\d{2,6}[- ]\d{2,6}[- ]\d{5,8}|\d{10,}/g, "[번호 숨김]");
}
export type AiResult = {
  idea?: Idea;
  format?: string;
  draft?: Extracted;
  warning?: string;
  summary?: string;
  groups?: { text: string; ids: number[] }[];
};
