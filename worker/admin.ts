import { Hono } from "hono";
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
admin.get("/", async (c) => {
  const db = c.env.DB;
  const [events, flags] = await db.batch([
    db.prepare(
      `SELECT r.id+100 id,json_extract(data,'$.title') title,json_extract(data,'$.host') host,json_extract(data,'$.goal') goal,m.target IS NOT NULL hidden FROM rallies r LEFT JOIN moderation m ON m.kind='hide' AND m.target=r.id+100 ORDER BY r.id DESC`,
    ),
    db.prepare(
      `SELECT f.*,m.target IS NOT NULL done FROM flags f LEFT JOIN moderation m ON m.kind='resolve' AND m.target=f.id ORDER BY done,f.id DESC`,
    ),
  ]);
  return c.json({ events: events.results, flags: flags.results });
});
admin.put("/", async (c) => {
  const b = await c.req.json().catch(() => null);
  if (
    !b ||
    !["hide", "resolve"].includes(b.kind) ||
    !Number.isSafeInteger(b.id) ||
    typeof b.on !== "boolean"
  )
    return bad(c, "관리 대상을 확인해 주세요.");
  const db = c.env.DB;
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
