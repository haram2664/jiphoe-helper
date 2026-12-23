import { Hono } from "hono";
import { syncStatus,syncAdmin } from './policeSync';
import { signature, checkOf } from "./police";
import type { Env } from "./account";
import { bad, bearerToken, rateLimited, sameToken } from "./lib";

const admin = new Hono<Env>();
admin.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  const secret = c.env.ADMIN_TOKEN;
  if (!secret) return bad(c, "전체 관리자 비밀번호가 설정되지 않았어요.", 403);
  if (await rateLimited(c, "admin-access", 30, 60))
    return bad(c, "잠시 후 다시 시도해 주세요.", 429);
  if (!sameToken(bearerToken(c.req.header("Authorization")), secret))
    return c.json({ error: "관리자 비밀번호를 확인해 주세요." }, 401);
  await next();
});
async function registeredCount(secret: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
  const token = await crypto.subtle.sign('HMAC', key, enc.encode('candlecollect:count:v1'));
  const response = await fetch('https://bjxmxnpcztmeujdgybrt.supabase.co/functions/v1/candle-count', {
    method:'POST', redirect:'manual', signal:AbortSignal.timeout(5000),
    headers:{'x-count-key':btoa(String.fromCharCode(...new Uint8Array(token)))},
  });
  if (!response.ok) return null;
  const {count} = await response.json<{count:number}>();
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
}
admin.get('/sync',syncStatus);
admin.put('/sync',syncAdmin);
admin.get("/", async (c) => {
  const db = c.env.DB;
  const [accounts, [events, flags, social]] = await Promise.all([
    registeredCount(c.env.ADMIN_TOKEN!).catch(() => null),
    db.batch<Record<string, unknown>>([
    db.prepare(
      `SELECT r.id+100 id,r.data,k.*,m.target IS NOT NULL hidden FROM rallies r LEFT JOIN moderation m ON m.kind='hide' AND m.target=r.id+100 LEFT JOIN rally_checks k ON k.event=r.id+100 ORDER BY r.id DESC`,
    ),
    db.prepare(
      `SELECT f.*,m.target IS NOT NULL done FROM flags f LEFT JOIN moderation m ON m.kind='resolve' AND m.target=f.id ORDER BY done,f.id DESC`,
    ),
    db.prepare("SELECT COUNT(DISTINCT person) AS total FROM social_links WHERE person LIKE 'social:%'"),
    ]),
  ]);
  return c.json({
    memberCount: accounts === null ? null : accounts + Number(social.results[0].total),
    events: events.results.map((row) => {
      const d = JSON.parse(String(row.data));
      return {
        id: row.id,
        hidden: row.hidden,
        title: d.title,
        host: d.host,
        goal: d.goal,
        place: d.place,
        start: d.start,
        end: d.end,
        expected: d.expected,
        check: checkOf(row, d),
        signature: signature(d),
      };
    }),
    flags: flags.results,
  });
});
admin.put("/", async (c) => {
  const b = await c.req.json().catch(() => null);
  if (
    !b ||
    !["hide", "resolve", "receipt", "delete"].includes(b.kind) ||
    !Number.isSafeInteger(b.id) ||
    typeof b.on !== "boolean"
  )
    return bad(c, "관리 대상을 확인해 주세요.");
  const db = c.env.DB;
  if (b.kind === 'delete') {
    if (!b.on || b.id <= 100) return bad(c,'삭제할 집회를 확인해 주세요.');
    const raw = await db.prepare('SELECT data FROM rallies WHERE id=?-100').bind(b.id).first<string>('data');
    if (!raw) return bad(c,'이미 삭제된 집회예요.',404);
    const rally = JSON.parse(raw);
    if (signature(rally) !== b.signature) return bad(c,'집회 정보가 바뀌었어요. 새로고침 후 다시 확인해 주세요.',409);
    const absent = 'NOT EXISTS (SELECT 1 FROM rallies WHERE id=?1-100)';
    const [removed] = await db.batch([
      db.prepare('DELETE FROM rallies WHERE id=?-100 AND data=?').bind(b.id,raw),
      ...['attendance','bookmarks','shifts','reports','ballots','slogans','stages','programs','rally_checks','rally_topics','parties'].map(table=>
        db.prepare(`DELETE FROM ${table} WHERE event=?1 AND ${absent}`).bind(b.id)),
      db.prepare(`DELETE FROM moderation WHERE kind='hide' AND target=?1 AND ${absent}`).bind(b.id),
      db.prepare(`DELETE FROM rally_covers WHERE id=?2 AND ${absent} AND NOT EXISTS(SELECT 1 FROM rallies WHERE json_extract(data,'$.cover')=?2)`).bind(b.id,rally.cover||null),
    ]);
    if (!removed.meta.changes) return bad(c,'집회 정보가 바뀌었어요. 다시 확인해 주세요.',409);
    return c.json({ok:true});
  }
  if (b.kind === "receipt") {
    const raw = await db
      .prepare("SELECT data FROM rallies WHERE id=?")
      .bind(b.id - 100)
      .first<string>("data");
    if (!raw || signature(JSON.parse(raw)) !== b.signature)
      return bad(c, "변경된 집회 정보를 다시 확인해 주세요.", 409);
    const update = await db
      .prepare(
        `INSERT INTO rally_checks(event,signature,confirmed) SELECT ?1,?2,?3 WHERE EXISTS(SELECT 1 FROM rallies WHERE id=?1-100 AND data=?4) ON CONFLICT(event) DO UPDATE SET signature=excluded.signature,confirmed=excluded.confirmed,result=CASE WHEN signature=excluded.signature THEN result END,checked=CASE WHEN signature=excluded.signature THEN checked END`,
      )
      .bind(b.id, b.signature, b.on ? Date.now() : null, raw)
      .run();
    if (!update.meta.changes)
      return bad(c, "집회 정보를 다시 확인해 주세요.", 409);
    return c.json({ ok: true });
  }
  const target = await db
    .prepare(
      b.kind === "hide"
        ? "SELECT id FROM rallies WHERE id=?-100"
        : "SELECT id FROM flags WHERE id=?",
    )
    .bind(b.id)
    .first();
  if (!target) return bad(c, "대상을 찾을 수 없어요.", 404);
  if (b.on)
    await db
      .prepare("INSERT OR IGNORE INTO moderation VALUES(?,?,?)")
      .bind(b.kind, b.id, Date.now())
      .run();
  else
    await db
      .prepare("DELETE FROM moderation WHERE kind=? AND target=?")
      .bind(b.kind, b.id)
      .run();
  return c.json({ ok: true });
});
export default admin;
