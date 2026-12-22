import { Hono, type Context } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { bad, rateLimited, type Bindings } from "./lib";
export type Env = {
  Bindings: Bindings & Partial<Record<`${'KAKAO'|'NAVER'|'GOOGLE'|'X'|'FACEBOOK'}_CLIENT_${'ID'|'SECRET'}`,string>>;
  Variables: { person: string; login: string };
};
export async function digest(s: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  ).join("-");
}
const auth = new Hono<Env>();
export async function identity(c: Context<Env>) {
  const sid = getCookie(c, "candle_session");
  const session = sid
    ? await c.env.DB.prepare(
        "SELECT person,login FROM sessions WHERE digest=? AND expires>?",
      )
        .bind(await digest(sid), Date.now())
        .first<{ person: string; login: string }>()
    : null;
  c.set("person", session?.person || "");
  c.set("login", session?.login || "");
}
auth.post("/:mode", async (c) => {
  const mode = c.req.param("mode"),
    db = c.env.DB,
    old = getCookie(c, "candle_session");
  if (mode === "logout") {
    if (old)
      await db
        .prepare("DELETE FROM sessions WHERE digest=?")
        .bind(await digest(old))
        .run();
    deleteCookie(c, "candle_session", {
      path: "/",
      secure: true,
      sameSite: "None",
      partitioned: true,
    });
    return c.json({ ok: true });
  }
  if (
    !["register", "login"].includes(mode) ||
    (await rateLimited(c, "account", 12, 60))
  )
    return bad(c, "잠시 후 다시 시도해 주세요.", 429);
  const { login, password } = await c.req.json().catch(() => ({}));
  if (
    typeof login !== "string" ||
    !/^[a-zA-Z0-9_]{4,24}$/.test(login) ||
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 100
  )
    return bad(
      c,
      "아이디는 영문·숫자·밑줄 4~24자, 비밀번호는 10~100자로 입력해 주세요.",
    );
  const result = await fetch('https://bjxmxnpcztmeujdgybrt.supabase.co/functions/v1/candle-account', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({mode,login:login.toLowerCase(),password}),
    signal: AbortSignal.timeout(15000),
  }).catch(()=>null);
  if(!result || result.status>=500)return bad(c,'로그인 서비스에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
  if(result.status===429)return bad(c,'요청이 많아요. 잠시 후 다시 시도해 주세요.',429);
  if(!result.ok)return bad(c,mode==='register'?'가입하지 못했어요. 다른 아이디를 사용하거나 로그인해 주세요.':'아이디와 비밀번호를 확인해 주세요.');
  const user=await result.json<{id:string}>();
  if(!user?.id)return bad(c,'인증에 실패했어요.');
  await startSession(c,'u:'+user.id, login.toLowerCase());
  return c.json({ok:true});
});
export async function startSession(c:Context<Env>,person:string,login:string){
  const db=c.env.DB,old=getCookie(c,'candle_session');
  const sid = crypto.randomUUID() + crypto.randomUUID(),
    age = 604800;
  await db.batch([
    db
      .prepare("DELETE FROM sessions WHERE expires<=? OR digest=?")
      .bind(Date.now(), await digest(old || "")),
    db
      .prepare("INSERT INTO sessions VALUES(?,?,?,?)")
      .bind(
        await digest(sid),
        person,
        login,
        Date.now() + age * 1000,
      ),
  ]);
  setCookie(c, "candle_session", sid, {
    secure: true,
    httpOnly: true,
    sameSite: "None",
    partitioned: true,
    maxAge: age,
    path: "/",
  });
}
export default auth;
