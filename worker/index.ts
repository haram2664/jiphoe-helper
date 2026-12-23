import auth, { identity, type Env } from "./account";
import social from './social';
import admin from "./admin";
import { scheduledSync } from './policeSync';
import { review } from "./review";
import {masked} from '../src/rallyAi';
import { kst, type Draft } from "../src/fields";
import { places } from "./places";
import community, { exists } from "./community";
import {shiftConflict, overlapMessage} from './schedule';
// /api 는 여기서, 나머지 화면은 정적 파일(ASSETS)이 처리한다.
import { Hono } from "hono";
import { bad, clean, describeError, rateLimited } from "./lib";
const app = new Hono<Env>().basePath("/api");

app.use("*", async (c, next) => {
  if (
    c.req.method === "POST" &&
    !c.req.header("content-type")?.startsWith("application/json")
  )
    return bad(c, "잘못된 요청이에요.");
  await identity(c);
  if (
    c.req.method === "POST" &&
    !c.req.path.startsWith("/api/account/") &&
    c.req.path !== '/api/community/discover' &&
    !c.req.path.startsWith('/api/police-sync/') &&
    !c.get("person")
  )
    return c.json({ error: "로그인 후 이용해 주세요." }, 401);
  await next();
  c.header("cache-control", "no-store");
  c.header("x-robots-tag", "noindex");
});

app.get("/health", (c) => c.json({ ok: true }));
app.post('/police-sync/:region',scheduledSync);

app.route('/account/social',social);
app.route("/account", auth);
app.route("/admin", admin);
app.route("/community", community);
app.get("/places", places);
app.get("/maps", (c) => c.json({ key: c.env.KAKAO_JS_KEY || "" }));

app.get("/attendance", async (c) =>
  c.json(
    (
      await c.env.DB.prepare(
        "SELECT event,count(*) AS total FROM attendance WHERE event>100 GROUP BY event",
      ).all()
    ).results,
  ),
);
app.post("/attendance/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const ticket = c.get("person");
  const { join } = await c.req.json().catch(() => ({}));
  if (
    !Number.isInteger(id) ||
    id < 0 ||
    !(await exists(c.env.DB, id, join === true)) ||
    typeof join !== "boolean"
  )
    return bad(c, "신청 정보를 확인해 주세요");
  if (await rateLimited(c, "join", 60, 60))
    return bad(c, "잠시 후 다시 시도해 주세요", 429);
  const row = await c.env.DB.prepare("SELECT data FROM rallies WHERE id=?")
    .bind(id - 100)
    .first<string>("data");
  const d: Draft = JSON.parse(row!);
  if (join && (d.end <= kst() || ["개인 집회", "1인 시위"].includes(d.mode)))
    return bad(c, "일정을 확인하고 시간표에서 신청해 주세요.");
  const db = c.env.DB;
  if (join) {
    const result = await db
      .prepare(`INSERT OR IGNORE INTO attendance SELECT ?1,?2 WHERE NOT EXISTS(${shiftConflict})`)
      .bind(id, ticket, d.start, d.end)
      .run();
    if (!result.meta.changes && !await db.prepare('SELECT 1 FROM attendance WHERE event=? AND ticket=?').bind(id,ticket).first())
      return bad(c, overlapMessage, 409);
  } else {
    const pending = `SELECT 1 FROM programs p,json_each(p.slots) j WHERE p.event=?1 AND json_extract(j.value,'$.person')=?2 AND json_extract(j.value,'$.state')!='done'`;
    const [check] = await db.batch([
      db.prepare(pending).bind(id, ticket),
      db
        .prepare(
          `DELETE FROM shifts WHERE event=?1 AND person=?2 AND NOT EXISTS(${pending})`,
        )
        .bind(id, ticket),
      db
        .prepare(
          `DELETE FROM attendance WHERE event=?1 AND ticket=?2 AND NOT EXISTS(${pending})`,
        )
        .bind(id, ticket),
    ]);
    if (check.results.length)
      return bad(c, "주장발표 탭에서 발표 신청을 먼저 취소해 주세요.");
  }
  return c.json({ ok: true });
});
app.get("/reports/:id", async (c) =>
  c.json(
    (
      await c.env.DB.prepare(
        "SELECT id,message,created FROM reports WHERE event>100 AND event=? AND event IN (SELECT id+100 FROM public_rallies) ORDER BY id DESC LIMIT 100",
      )
        .bind(c.req.param("id"))
      .all<{id:number;message:string;created:number}>()
    ).results.map(row=>({...row,message:masked(row.message)})),
  ),
);
app.post("/reports/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const message = masked(clean((await c.req.json().catch(() => ({}))).message, 300));
  if (
    !Number.isInteger(id) ||
    id < 0 ||
    !(await exists(c.env.DB, id)) ||
    !message
  )
    return bad(c, "제보 내용을 확인해 주세요");
  if (await rateLimited(c, "report", 10, 60))
    return bad(c, "잠시 후 다시 시도해 주세요", 429);
  const blocked = await review(c, message);
  if (blocked) return blocked;
  const result = await c.env.DB.prepare(
    "INSERT INTO reports(event,message,created) VALUES(?,?,?)",
  )
    .bind(id, message, Date.now())
    .run();
  return c.json({ id: result.meta.last_row_id }, 201);
});

app.notFound((c) => c.json({ error: "not found" }, 404));
app.onError((err, c) => {
  console.error(
    `[api] ${c.req.method} ${c.req.path} 500\n${describeError(err)}`,
  );
  return c.json({ error: "잠시 뒤 다시 시도해 주세요" }, 500);
});

export default app;
