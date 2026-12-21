import { Hono } from "hono";
import type { Env } from "./account";
import { bad, clean, rateLimited } from "./lib";
import { kst, type Draft } from "../src/fields";
const api = new Hono<Env>();
type Order = {
  id: string;
  buyer: string;
  event: number;
  amount: number;
  title: string;
  fee: number;
  status: string;
  receipt: string;
  paid: number;
  method: string;
};
const view = (o: Order) => ({
  id: o.id,
  event: o.event,
  title: o.title,
  amount: o.amount,
  fee: o.fee,
  paid: o.paid,
  method: o.method,
  receipt: o.receipt,
  status: o.status,
});
const amounts = [1000, 3000, 5000, 10000, 30000, 50000];
api.post("/support", async (c) => {
  const db = c.env.DB,
    me = c.get("person"),
    b = await c.req.json().catch(() => ({}));
  if (await rateLimited(c, "donations", 40, 60))
    return bad(c, "잠시 후 다시 시도해 주세요.", 429);
  if (
    !c.env.TOSS_CLIENT_KEY?.startsWith("test_gck_") ||
    !c.env.TOSS_SECRET_KEY?.startsWith("test_gsk_")
  )
    return bad(c, "테스트 후원 연결을 확인해 주세요.");
  if (b.action === "open" || b.action === "history") {
    const event = Number(b.event);
    if (!Number.isInteger(event)) return bad(c, "집회를 확인해 주세요.");
    const row = await db
      .prepare("SELECT data,owner FROM public_rallies WHERE id=?")
      .bind(event - 100)
      .first<{ data: string; owner: string }>();
    if (!row) return bad(c, "집회를 찾지 못했어요.");
    const d: Draft = JSON.parse(row.data);
    if (b.action === "history") {
      const mine = await db
        .prepare(
          "SELECT * FROM donations WHERE event=? AND buyer=? AND status='DONE' ORDER BY paid DESC LIMIT 100",
        )
        .bind(event, me)
        .all<Order>();
      const total =
        me === row.owner
          ? await db
              .prepare(
                "SELECT count(*) count,coalesce(sum(amount),0) amount,coalesce(sum(fee),0) fee FROM donations WHERE event=? AND status='DONE'",
              )
              .bind(event)
              .first()
          : null;
      return c.json({ mine: mine.results.map(view), total, amounts });
    }
    if (
      d.support !== "test" ||
      d.closed ||
      d.end <= kst() ||
      !amounts.includes(b.amount)
    )
      return bad(c, "후원 가능 여부와 금액을 확인해 주세요.");
    const id = "support_" + crypto.randomUUID(),
      fee = Math.round((b.amount * 3) / 100),
      title = d.title.slice(0, 68) + " 후원 (테스트)";
    await db
      .prepare(
        "INSERT INTO donations(id,event,buyer,title,amount,fee,status,created) VALUES(?,?,?,?,?,?,'READY',?)",
      )
      .bind(id, event, me, title, b.amount, fee, Date.now())
      .run();
    return c.json({
      orderId: id,
      orderName: title,
      amount: b.amount,
      fee,
      clientKey: c.env.TOSS_CLIENT_KEY,
    });
  }
  const id = clean(b.orderId, 70),
    o = await db
      .prepare("SELECT * FROM donations WHERE id=? AND buyer=?")
      .bind(id, me)
      .first<Order>();
  if (!o) return bad(c, "본인의 후원 내역을 확인해 주세요.", 404);
  if (b.action === "cancel") {
    await db
      .prepare(
        "UPDATE donations SET status='CANCELED' WHERE id=? AND status='READY'",
      )
      .bind(id)
      .run();
    return c.json({ ok: true });
  }
  const paymentKey = clean(b.paymentKey, 200);
  if (b.action !== "confirm" || o.amount !== Number(b.amount) || !paymentKey)
    return bad(c, "결제 요청 정보가 일치하지 않아요.");
  if (o.status === "DONE") return c.json(view(o));
  if (o.status === "CANCELED") return bad(c, "취소된 요청이에요.");
  const locked = await db
    .prepare(
      "UPDATE donations SET status='CHECKING' WHERE id=? AND status IN ('READY','CHECKING')",
    )
    .bind(id)
    .run();
  if (!locked.meta.changes) return bad(c, "후원 기록을 다시 확인해 주세요.");
  const Authorization = "Basic " + btoa(c.env.TOSS_SECRET_KEY + ":"),
    base = "https://api.tosspayments.com/v1/payments/";
  type Payment = {
    orderId: string;
    totalAmount: number;
    status: string;
    receipt?: { url: string };
    method: string;
    approvedAt: string;
  };
  const read = async (path: string, init: RequestInit) => {
    try {
      const r = await fetch(base + path, {
        ...init,
        signal: AbortSignal.timeout(10000),
      });
      return r.ok ? await r.json<Payment>() : null;
    } catch {
      return null;
    }
  };
  const payment =
    (await read("confirm", {
      method: "POST",
      headers: {
        Authorization,
        "Content-Type": "application/json",
        "Idempotency-Key": "confirm-" + id,
      },
      body: JSON.stringify({ orderId: id, paymentKey, amount: o.amount }),
    })) ?? (await read("orders/" + id, { headers: { Authorization } }));
  if (
    !payment ||
    payment.orderId !== id ||
    payment.totalAmount !== o.amount ||
    payment.status !== "DONE"
  )
    return bad(c, "승인 결과를 확인하지 못했어요. 다시 확인해 주세요.");
  const paid = Date.parse(payment.approvedAt) || Date.now(),
    receipt = payment.receipt?.url?.startsWith("https://")
      ? payment.receipt.url
      : "",
    method = payment.method || "테스트";
  await db
    .prepare(
      "UPDATE donations SET status='DONE',paid=?,receipt=?,method=? WHERE id=? AND status='CHECKING'",
    )
    .bind(paid, receipt, method, id)
    .run();
  return c.json(view({ ...o, status: "DONE", receipt, paid, method }));
});
api.post("/pass", async (c) => {
  const {
      PORTONE_SECRET: secret,
      PORTONE_STORE: storeId,
      PORTONE_CHANNEL: channelKey,
      DB: db,
    } = c.env,
    me = c.get("person"),
    b = await c.req.json().catch(() => ({}));
  if (b.action === "status")
    return c.json({ ready: !!(secret && storeId && channelKey) });
  if (!secret || !storeId || !channelKey)
    return bad(c, "PASS 본인인증 연동을 준비 중이에요.");
  if (await rateLimited(c, "verify", 12, 60))
    return bad(c, "잠시 후 다시 시도해 주세요.", 429);
  if (b.action === "start") {
    const ref = "pass-" + crypto.randomUUID();
    await db
      .prepare(
        "INSERT INTO verification_requests(ref,person,created) VALUES(?,?,?)",
      )
      .bind(ref, me, Date.now())
      .run();
    return c.json({ storeId, channelKey, identityVerificationId: ref });
  }
  const ref = clean(b.ref, 70);
  if (
    !(await db
      .prepare(
        "SELECT 1 FROM verification_requests WHERE ref=? AND person=? AND created>?",
      )
      .bind(ref, me, Date.now() - 900000)
      .first())
  )
    return bad(c, "인증 요청이 만료됐어요. 다시 시작해 주세요.");
  const r = await fetch(
    "https://api.portone.io/identity-verifications/" +
      encodeURIComponent(ref) +
      "?storeId=" +
      encodeURIComponent(storeId),
    {
      headers: { Authorization: "PortOne " + secret },
      signal: AbortSignal.timeout(9000),
    },
  );
  const result = r.ok
    ? await r.json<{
        status: string;
        channel?: { type: string; key: string };
        id: string;
        verifiedAt: string;
      }>()
    : null;
  if (
    !result ||
    result.id !== ref ||
    result.status !== "VERIFIED" ||
    result.channel?.type !== "LIVE" ||
    result.channel.key !== channelKey ||
    !Date.parse(result.verifiedAt)
  )
    return bad(c, "실제 본인인증 완료 여부를 확인하지 못했어요.");
  await db
    .prepare(
      "UPDATE verification_requests SET verified=? WHERE ref=? AND person=?",
    )
    .bind(Date.parse(result.verifiedAt), ref, me)
    .run();
  return c.json({ ok: true });
});
export default api;
