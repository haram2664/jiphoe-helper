import { Hono } from "hono";
import { type Bindings, bad, clean, rateLimited } from "./lib";
import {
  blank,
  validLink,
  categories,
  parsePin,
  type Draft,
} from "../src/fields";
const api = new Hono<{ Bindings: Bindings; Variables: { device: string } }>();
api.use("*", async (c, next) => {
  const token = c.req
    .header("Authorization")
    ?.match(/^Bearer ([\da-f-]{36})$/)?.[1];
  if (!token) return bad(c, "이 브라우저의 관리 정보를 확인해 주세요.", 403);
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  c.set("device", Array.from(new Uint8Array(hash)).join("-"));
  if (c.req.method === "POST" && (await rateLimited(c, "community", 50, 60)))
    return bad(c, "잠시 후 다시 시도해 주세요.", 429);
  await next();
});
export async function exists(db: D1Database, id: number, active = false) {
  if (!Number.isSafeInteger(id) || id <= 100) return false;
  const condition = active ? " AND json_extract(data,'$.closed')=0" : "";
  return !!(await db
    .prepare(`SELECT id FROM rallies WHERE id=?${condition}`)
    .bind(id - 100)
    .first());
}
api.get("/", async (c) => {
  const db = c.env.DB,
    me = c.get("device");
  const [entries, parties, members] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        "SELECT id+100 id,data,owner=? mine FROM rallies ORDER BY id DESC",
      )
      .bind(me),
    db
      .prepare(
        `SELECT p.id,event,name,place,meet,capacity,leader=? leader,CASE WHEN leader=? THEN code ELSE '' END code FROM parties p JOIN members m ON p.id=m.party WHERE m.person=? AND p.event>100 ORDER BY p.id DESC`,
      )
      .bind(me, me, me),
    db
      .prepare(
        "SELECT m.id,m.party,m.nick,m.person=p.leader leader FROM members m JOIN parties p ON p.id=m.party WHERE party IN (SELECT party FROM members WHERE person=?) ORDER BY m.id",
      )
      .bind(me),
  ]);
  return c.json({
    entries: entries.results.map((x) => ({
      id: x.id,
      mine: !!x.mine,
      data: { ...blank, ...JSON.parse(String(x.data)) },
    })),
    parties: parties.results.map((x) => ({
      ...x,
      leader: !!x.leader,
      members: members.results.filter((m) => m.party === x.id),
    })),
  });
});
function date(x: string) {
  return (
    /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x) && Number.isFinite(Date.parse(x))
  );
}
api.post("/save", async (c) => {
  const b = await c.req.json().catch(() => null);
  if (!b?.data) return bad(c, "집회 내용을 확인해 주세요.");
  const d = { ...blank };
  for (const k of Object.keys(d) as (keyof Draft)[]) {
    if (k === "closed") d.closed = b.data.closed === true;
    else d[k] = clean(b.data[k], 1000);
  }
  if (
    !["개인", "단체"].includes(d.kind) ||
    !categories.includes(d.cat) ||
    !d.title ||
    !d.host ||
    !d.place ||
    (d.pin && !parsePin(d.pin)) ||
    (d.songUrl && !validLink(d.songUrl)) ||
    (d.songTitle && !d.songUrl) ||
    !d.goal ||
    !date(d.start) ||
    !date(d.end) ||
    d.start >= d.end ||
    !/^\d{1,8}$/.test(d.expected) ||
    !Number(d.expected) ||
    !!d.call !== !!d.response
  )
    return bad(c, "집회 정보와 시작·종료 시간, 예상 인원을 확인해 주세요.");
  const db = c.env.DB,
    owner = c.get("device"),
    text = JSON.stringify(d);
  if (b.id != null) {
    if (!Number.isSafeInteger(b.id) || b.id <= 100)
      return bad(c, "잘못된 집회 번호예요.");
    const result = await db
      .prepare("UPDATE rallies SET data=? WHERE id=? AND owner=?")
      .bind(text, Number(b.id) - 100, owner)
      .run();
    if (!result.meta.changes) return bad(c, "주최자만 수정할 수 있어요.", 403);
    return c.json({ id: b.id });
  }
  const result = await db
    .prepare("INSERT INTO rallies(owner,data) VALUES (?,?)")
    .bind(owner, text)
    .run();
  return c.json({ id: result.meta.last_row_id + 100 });
});
api.post("/party", async (c) => {
  const b = await c.req.json().catch(() => ({})),
    db = c.env.DB,
    me = c.get("device"),
    nick = clean(b?.nick, 20),
    id = Number(b?.id);
  if (b?.action === "create") {
    const event = Number(b.event),
      capacity = Number(b.capacity),
      name = clean(b.name, 60),
      place = clean(b.place, 140),
      meet = clean(b.meet, 16);
    if (
      !nick ||
      !name ||
      !place ||
      !date(meet) ||
      !Number.isInteger(capacity) ||
      capacity < 2 ||
      capacity > 100 ||
      !(await exists(db, event, true))
    )
      return bad(c, "모집 중인 집회와 파티 정보를 확인해 주세요.");
    const code = crypto
      .randomUUID()
      .replaceAll("-", "")
      .slice(0, 12)
      .toUpperCase();
    await db.batch([
      db
        .prepare(
          "INSERT INTO parties(event,leader,code,name,meet,place,capacity) VALUES(?,?,?,?,?,?,?)",
        )
        .bind(event, me, code, name, meet, place, capacity),
      db
        .prepare(
          "INSERT INTO members(party,person,nick) SELECT id,?,? FROM parties WHERE code=?",
        )
        .bind(me, nick, code),
    ]);
  } else if (b?.action === "join") {
    const code = clean(b.code, 20).toUpperCase();
    const p = await db
      .prepare("SELECT id,event FROM parties WHERE code=?")
      .bind(code)
      .first<{ id: number; event: number }>();
    if (!nick || !p) return bad(c, "초대 코드와 닉네임을 확인해 주세요.");
    if (!(await exists(db, p.event, true)))
      return bad(c, "모집이 마감된 집회예요.");
    const result = await db
      .prepare(
        "INSERT OR IGNORE INTO members(party,person,nick) SELECT id,?,? FROM parties WHERE id=? AND code=? AND capacity>(SELECT COUNT(*) FROM members WHERE party=?)",
      )
      .bind(me, nick, p.id, code, p.id)
      .run();
    if (!result.meta.changes)
      return bad(c, "이미 가입했거나 정원이 찬 파티예요.", 409);
  } else if (Number.isInteger(id) && b?.action === "kick") {
    const result = await db
      .prepare(
        "DELETE FROM members WHERE party=? AND id=? AND person<>? AND EXISTS(SELECT 1 FROM parties WHERE id=? AND leader=?)",
      )
      .bind(id, Number(b.member), me, id, me)
      .run();
    if (!result.meta.changes)
      return bad(c, "파티장만 멤버를 내보낼 수 있어요.", 403);
    await db
      .prepare("UPDATE parties SET code=? WHERE id=? AND leader=?")
      .bind(
        crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase(),
        id,
        me,
      )
      .run();
  } else if (Number.isInteger(id) && b?.action === "leave") {
    await db
      .prepare(
        "DELETE FROM members WHERE party=? AND person=? AND EXISTS(SELECT 1 FROM parties WHERE id=? AND leader<>?)",
      )
      .bind(id, me, id, me)
      .run();
  } else if (Number.isInteger(id) && b?.action === "disband") {
    await db
      .prepare("DELETE FROM parties WHERE id=? AND leader=?")
      .bind(id, me)
      .run();
  } else return bad(c, "파티 정보를 확인해 주세요.");
  return c.json({ ok: true });
});
export default api;
