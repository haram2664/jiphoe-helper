export const categories = [
  "정치",
  "스포츠",
  "기업",
  "노동",
  "환경",
  "직접입력",
];
export const topicChoices = [...categories.slice(0,-1),'청년·학생','강연·문화'];
export const blank = {
  kind: "개인",
  mode: "일반 집회",
  interval: "30",
  claim: "",
  agenda: "",
  support: "off",
  cat: "정치",
  title: "",
  host: "",
  start: "",
  end: "",
  place: "",
  pin: "",
  goal: "",
  expected: "",
  route: "",
  schedule: "",
  items: "",
  call: "",
  response: "",
  songTitle: "",
  songUrl: "",
  facilities: "",
  notice: "",
  tags: "",
  closed: false,
};
export type Draft = typeof blank;
export type PoliceCheck = {
  checked?: number;
  confirmed?: number;
  result?: {
    status: "match" | "different" | "unknown" | "missing";
    source?: string;
    line?: string;
  };
};
export const checkLabel = (check?: PoliceCheck) =>
  check?.confirmed
    ? "신고완료"
    : check?.result?.status === "match"
      ? "경찰 일정 일치"
      : "신고 미확인";
export type Point = [number, number];
export function parsePin(raw?: string): Point | null {
  if (!raw || !/^-?\d{1,3}(?:\.\d+)?,\s*-?\d{1,3}(?:\.\d+)?$/.test(raw))
    return null;
  const [lat, lon] = raw.split(",").map(Number);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
}

export function validLink(url: string) {
  try {
    const link = new URL(url);
    return link.protocol === "https:" && !link.username && !link.password;
  } catch {
    return false;
  }
}
export const kst = () =>
  new Date(Date.now() + 32400000).toISOString().slice(0, 16);
export function slots(d: Draft) {
  if (!["개인 집회", "1인 시위"].includes(d.mode)) return [];
  const from = Date.parse(d.start + "Z"),
    to = Date.parse(d.end + "Z"),
    step = Number(d.interval) * 60000;
  const n = Math.ceil((to - from) / step);
  if (!Number.isFinite(n) || n < 1 || n > 500) return [];
  const fmt = (t: number) => new Date(t).toISOString().slice(0, 16);
  return Array.from({ length: n }, (_, i) => ({
    start: fmt(from + i * step),
    end: fmt(Math.min(to, from + (i + 1) * step)),
  }));
}
