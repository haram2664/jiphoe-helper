import { places } from "./places";
import community, { exists } from "./community";
// /api 는 여기서, 나머지 화면은 정적 파일(ASSETS)이 처리한다.
import { Hono } from "hono";
import { type Bindings, bad, clean, describeError, rateLimited } from "./lib";
const app = new Hono<{ Bindings: Bindings }>().basePath("/api");

app.use("*", async (c, next) => {
  await next();
  c.header("cache-control", "no-store");
  c.header("x-robots-tag", "noindex");
});

app.get("/health", (c) => c.json({ ok: true }));

app.route("/community", community);
app.get("/places", places);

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
  const { ticket, join } = await c.req.json().catch(() => ({}));
  if (
    !Number.isInteger(id) ||
    id < 0 ||
    !(await exists(c.env.DB, id, join === true)) ||
    typeof ticket !== "string" ||
    !/^[-a-f0-9]{36}$/.test(ticket) ||
    typeof join !== "boolean"
  )
    return bad(c, "신청 정보를 확인해 주세요");
  if (await rateLimited(c, "join", 60, 60))
    return bad(c, "잠시 후 다시 시도해 주세요", 429);
  await c.env.DB.prepare(
    join
      ? "INSERT OR IGNORE INTO attendance VALUES(?,?)"
      : "DELETE FROM attendance WHERE event=? AND ticket=?",
  )
    .bind(id, ticket)
    .run();
  return c.json({ ok: true });
});
app.get("/reports/:id", async (c) =>
  c.json(
    (
      await c.env.DB.prepare(
        "SELECT id,message,created FROM reports WHERE event>100 AND event=? ORDER BY id DESC LIMIT 100",
      )
        .bind(c.req.param("id"))
        .all()
    ).results,
  ),
);
app.post("/reports/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const message = clean((await c.req.json().catch(() => ({}))).message, 300);
  if (
    !Number.isInteger(id) ||
    id < 0 ||
    !(await exists(c.env.DB, id)) ||
    !message
  )
    return bad(c, "제보 내용을 확인해 주세요");
  if (await rateLimited(c, "report", 10, 60))
    return bad(c, "잠시 후 다시 시도해 주세요", 429);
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
