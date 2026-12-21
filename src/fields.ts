export const categories = ["정치", "스포츠", "기업", "노동", "환경", "기타"];
export const blank = {
  kind: "개인",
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
