import { present, editProgram, type Program } from "./program";
import { Hono } from "hono";
import type { Env } from "./account";
import { bad, clean, rateLimited } from "./lib";
import { kst, slots, type Draft } from "../src/fields";
import {anyConflict, overlapMessage} from './schedule';
import { review } from "./review";
export async function board(db: D1Database, me: string, visible: Set<number>) {
  const result = await db.batch<Record<string, unknown>>(
    [
      "SELECT event FROM attendance WHERE ticket=?",
      "SELECT event FROM bookmarks WHERE person=?",
      `SELECT i.id,owner=? mine,title,body,demand FROM initiatives i WHERE kind='claim' AND (owner=? OR EXISTS(SELECT 1 FROM public_rallies WHERE CAST(json_extract(data,'$.claim') AS INTEGER)=i.id))`,
      `SELECT s.id,s.event,body,count(b.person) total,coalesce(max(b.person=?),0) voted FROM slogans s LEFT JOIN ballots b ON b.slogan=s.id GROUP BY s.id ORDER BY s.id`,
      "SELECT event,slot,count(*) total,max(person=?) mine FROM shifts GROUP BY event,slot",
      "SELECT * FROM stages",
      "SELECT * FROM programs",
      "SELECT max(verified) verified FROM verification_requests WHERE person=?",
      "SELECT DISTINCT event FROM donations WHERE buyer=? AND status='DONE'",
      "SELECT event,count(*) total FROM attendance WHERE event>100 GROUP BY event",
    ].map((q, i) =>
      i === 5 || i === 6 || i === 9
        ? db.prepare(q)
        : db.prepare(q).bind(...(i === 2 ? [me, me] : [me])),
    ),
  );
  const [
    joined,
    saved,
    posts,
    slogans,
    times,
    stages,
    programs,
    verification,
    supported,
    attendance,
  ] = result.map((r) =>
    r.results.filter(
      (row) => !("event" in row) || visible.has(Number(row.event)),
    ),
  );
  return {
    totals: Object.fromEntries(
      attendance.map((row) => [String(row.event), row.total]),
    ),
    joined: joined.map((x) => x.event),
    saved: saved.map((x) => x.event),
    posts,
    slogans,
    times,
    stages,
    supported: supported.map((r) => r.event),
    programs: programs.map((r) => present(r as Program, me)),
    verified: verification[0]?.verified || 0,
  };
}
const api = new Hono<Env>();
api.post("/act", async (c) => {
  const db = c.env.DB,
    me = c.get("person"),
    b = await c.req.json().catch(() => ({})),
    kind = b.kind,
    id = Number(b.id || 0),
    now = kst(),
    body = clean(b.body, 2000);
  if (!Number.isSafeInteger(id) || (await rateLimited(c, "act", 45, 60)))
    return bad(c, "입력을 확인하고 잠시 후 시도해 주세요.");
  const ok = () => c.json({ ok: true });
  if (kind === "flag") {
    const source = (
      {
        rally: "SELECT data FROM rallies WHERE id=?-100",
        post: "SELECT title||char(10)||body||char(10)||demand FROM initiatives WHERE id=? AND kind='claim'",
        speech:
          "SELECT json_extract(j.value,'$.title')||char(10)||json_extract(j.value,'$.body') content FROM programs p,json_each(p.slots) j WHERE event=? AND json_extract(j.value,'$.key')=?",
        report: "SELECT message FROM reports WHERE id=?",
        slogan: "SELECT body FROM slogans WHERE id=?",
      } as Record<string, string>
    )[String(b.target)];
    if (typeof source !== "string" || !body)
      return bad(c, "신고 사유를 입력해 주세요.");
    const content = await db
      .prepare(source)
      .bind(...(b.target === "speech" ? [id, clean(b.key, 40)] : [id]))
      .first();
    if (!content) return bad(c, "대상을 찾을 수 없어요.");
    await db
      .prepare(
        "INSERT INTO flags(target,reason,content,created) VALUES(?,?,?,?)",
      )
      .bind(b.target + ":" + id, body, Object.values(content)[0], Date.now())
      .run();
    return ok();
  }
  const row = await db
    .prepare("SELECT data,owner FROM public_rallies WHERE id=?")
    .bind(id - 100)
    .first<{ data: string; owner: string }>();
  if (!row) return bad(c, "집회를 찾을 수 없어요.");
  const d: Draft = JSON.parse(row.data);
  if (kind === "save") {
    await db
      .prepare(
        b.on
          ? "INSERT OR IGNORE INTO bookmarks VALUES(?,?)"
          : "DELETE FROM bookmarks WHERE event=? AND person=?",
      )
      .bind(id, me)
      .run();
    return ok();
  }
  if (kind === "program")
    return editProgram(c, b, id, d, row.owner === me, row.data);
  if (kind === "shift") {
    const i = Number(b.slot),
      segment = slots(d)[i];
    if (!segment || !Number.isInteger(i) || typeof b.on !== "boolean")
      return bad(c, "시간을 다시 선택해 주세요.");
    if (b.on && (d.closed || segment.end <= now))
      return bad(c, "마감된 시간이에요.");
    if (
      !b.on &&
      (await db
        .prepare(
          `SELECT 1 FROM programs p,json_each(p.slots) j WHERE p.event=?1 AND json_extract(j.value,'$.person')=?2 AND json_extract(j.value,'$.state')!='done' AND (SELECT count(*) FROM shifts WHERE event=?1 AND person=?2)=1`,
        )
        .bind(id, me)
        .first())
    )
      return bad(c, "주장발표 탭에서 발표 신청을 먼저 취소해 주세요.");
    const [r] = await db.batch<Record<string, unknown>>([
      b.on
        ? db
            .prepare(`INSERT OR IGNORE INTO shifts SELECT ?1,?5,?2,?6 WHERE NOT EXISTS(${anyConflict})`)
            .bind(id, me, segment.start, segment.end, i, Number(d.mode === "1인 시위"))
        : db
            .prepare(
              `DELETE FROM shifts WHERE event=?1 AND slot=?2 AND person=?3 AND (
              EXISTS(SELECT 1 FROM shifts WHERE event=?1 AND person=?3 AND slot<>?2) OR
              NOT EXISTS(SELECT 1 FROM programs p,json_each(p.slots) j WHERE p.event=?1 AND json_extract(j.value,'$.person')=?3 AND json_extract(j.value,'$.state')!='done'))`,
            )
            .bind(id, i, me),
      db
        .prepare(
          "INSERT OR IGNORE INTO attendance SELECT event,person FROM shifts WHERE event=? AND person=?",
        )
        .bind(id, me),
      db
        .prepare(
          "DELETE FROM attendance WHERE event=? AND ticket=? AND NOT EXISTS(SELECT 1 FROM shifts WHERE event=? AND person=?)",
        )
        .bind(id, me, id, me),
    ]);
    if (!r.meta.changes) {
      const mine = await db
        .prepare("SELECT 1 FROM shifts WHERE event=? AND slot=? AND person=?")
        .bind(id, i, me)
        .first();
      if (!mine && b.on && await db.prepare(anyConflict).bind(id, me, segment.start, segment.end).first())
        return bad(c, overlapMessage, 409);
      if (!!mine !== b.on)
        return bad(c, "이미 마감됐거나 변경할 수 없는 시간이에요.", 409);
    }
    return ok();
  }
  if (d.closed || d.end <= now) return bad(c, "투표가 마감됐어요.");
  if (
    !(await db
      .prepare("SELECT 1 FROM attendance WHERE event=? AND ticket=?")
      .bind(id, me)
      .first())
  )
    return bad(c, "집회 참여 후 이용해 주세요.");
  if (kind === "slogan" && body && body.length <= 80) {
    const stop = await review(c, body);
    if (stop) return stop;
    const r = await db
      .prepare("INSERT OR IGNORE INTO slogans(event,body) VALUES(?,?)")
      .bind(id, body)
      .run();
    if (!r.meta.changes) return bad(c, "이미 있는 구호예요.");
    return ok();
  }
  if (kind === "vote") {
    const r = await db
      .prepare(
        "INSERT INTO ballots SELECT event,?,id FROM slogans WHERE event=? AND id=? ON CONFLICT(event,person) DO UPDATE SET slogan=excluded.slogan",
      )
      .bind(me, id, Number(b.slogan))
      .run();
    if (r.meta.changes) return ok();
  }
  return bad(c, "항목을 확인해 주세요.");
});
export default api;
