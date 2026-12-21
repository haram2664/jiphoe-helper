import type { Context } from "hono";
import type { Env } from "./account";
import { bad, clean } from "./lib";
import { kst, type Draft } from "../src/fields";
import { review } from "./review";
type Slot = {
  person: string;
  title: string;
  body: string;
  state: "wait" | "live" | "done";
  key: string;
};
export type Program = { event: number; revision: number; slots: string };
export function present(p: Program, me: string) {
  return {
    event: p.event,
    revision: p.revision,
    slots: (JSON.parse(p.slots) as Slot[]).map(({ person, ...rest }) => ({
      ...rest,
      mine: !!person && person === me,
    })),
  };
}
export async function editProgram(
  c: Context<Env>,
  b: Record<string, unknown>,
  id: number,
  d: Draft,
  host: boolean,
  original: string,
) {
  const db = c.env.DB,
    person = c.get("person"),
    lines = d.agenda?.trim().split(/\n+/).filter(Boolean) || [],
    i = Number(b.slot),
    j = Number(b.to);
  const valid = (v: number) =>
    Number.isInteger(v) && v >= 0 && v < lines.length;
  if (!valid(i)) return bad(c, "발표 순번을 확인해 주세요.");
  const row = await db
    .prepare("SELECT * FROM programs WHERE event=?")
    .bind(id)
    .first<Program>();
  const revision = row?.revision || 0;
  if (revision !== b.revision)
    return bad(
      c,
      "발표 순서가 바뀌었어요. 최신 목록에서 다시 선택해 주세요.",
      409,
    );
  const old = row
    ? null
    : await db
        .prepare("SELECT position,live FROM stages WHERE event=?")
        .bind(id)
        .first<{ position: number; live: number }>();
  const empty = (): Slot => ({
    person: "",
    title: "",
    body: "",
    state: "wait",
    key: crypto.randomUUID(),
  });
  const slots: Slot[] = row
    ? JSON.parse(row.slots)
    : lines.map((_, n) => ({
        ...empty(),
        state:
          old && n <= old.position
            ? n === old.position && old.live
              ? "live"
              : "done"
            : "wait",
      }));
  const item = slots[i];
  if (!item || item.state === "done")
    return bad(c, "끝난 발표는 변경할 수 없어요.");
  if (b.action === "book") {
    if (d.closed || d.end <= kst()) return bad(c, "발표 신청이 마감됐어요.");
    if (
      !host &&
      !(await db
        .prepare("SELECT 1 FROM attendance WHERE event=? AND ticket=?")
        .bind(id, person)
        .first())
    )
      return bad(c, "집회에 먼저 참여해 주세요.");
    if (
      item.person ||
      item.state !== "wait" ||
      slots.some((s) => s.person === person)
    )
      return bad(c, "이미 신청했거나 다른 사람이 선택한 순번이에요.");
    const title = clean(b.title, 80),
      body = clean(b.body, 2000);
    if (!title || !body) return bad(c, "제목과 내용을 입력해 주세요.");
    const blocked = await review(c, { title, body });
    if (blocked) return blocked;
    slots[i] = { ...empty(), person, title, body };
  } else if (
    b.action === "cancel" &&
    item.person === person &&
    item.state === "wait"
  )
    slots[i] = empty();
  else if (
    b.action === "move" &&
    item.person &&
    i !== j &&
    item.state === "wait" &&
    valid(j) &&
    slots[j].state === "wait" &&
    (host || (item.person === person && !slots[j].person))
  ) {
    [slots[i], slots[j]] = [slots[j], slots[i]];
  } else if (
    host &&
    b.action === "start" &&
    item.person &&
    i === slots.findIndex((s) => s.state === "wait" && s.person) &&
    item.state === "wait" &&
    !slots.some((s) => s.state === "live")
  )
    item.state = "live";
  else if (host && b.action === "finish" && item.state === "live")
    item.state = "done";
  else return bad(c, "발표 상태와 권한을 확인해 주세요.", 403);
  const res = await db
    .prepare(
      `INSERT INTO programs(event,revision,slots) SELECT ?1,?2,?3
       WHERE EXISTS(SELECT 1 FROM rallies WHERE id=?4 AND data=?5)
       AND (?7 OR EXISTS(SELECT 1 FROM attendance WHERE event=?1 AND ticket=?8))
       ON CONFLICT(event) DO UPDATE SET revision=excluded.revision,slots=excluded.slots WHERE programs.revision=?6`,
    )
    .bind(
      id,
      revision + 1,
      JSON.stringify(slots),
      id - 100,
      original,
      revision,
      Number(host || b.action !== "book"),
      person,
    )
    .run();
  if (!res.meta.changes)
    return bad(c, "다른 신청이 먼저 반영됐어요. 다시 선택해 주세요.", 409);
  return c.json({ ok: true });
}
