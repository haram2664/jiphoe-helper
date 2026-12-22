import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { digest, startSession, type Env } from "./account";
import { bad, rateLimited } from "./lib";

const social = new Hono<Env>();
function providers(e: Env["Bindings"]) {
  return {
    kakao: {
      id: e.KAKAO_CLIENT_ID,
      secret: e.KAKAO_CLIENT_SECRET,
      auth: "https://kauth.kakao.com/oauth/authorize",
      token: "https://kauth.kakao.com/oauth/token",
      profile: "https://kapi.kakao.com/v2/user/me",
    },
    google: {
      id: e.GOOGLE_CLIENT_ID,
      secret: e.GOOGLE_CLIENT_SECRET,
      auth: "https://accounts.google.com/o/oauth2/v2/auth",
      token: "https://oauth2.googleapis.com/token",
      profile: "https://openidconnect.googleapis.com/v1/userinfo",
    },
    naver: {
      id: e.NAVER_CLIENT_ID,
      secret: e.NAVER_CLIENT_SECRET,
      auth: "https://nid.naver.com/oauth2.0/authorize",
      token: "https://nid.naver.com/oauth2.0/token",
      profile: "https://openapi.naver.com/v1/nid/me",
    },
    x: {
      id: e.X_CLIENT_ID,
      secret: e.X_CLIENT_SECRET,
      auth: 'https://x.com/i/oauth2/authorize',
      token: 'https://api.x.com/2/oauth2/token',
      profile: 'https://api.x.com/2/users/me',
    },
    facebook: {
      id: e.FACEBOOK_CLIENT_ID,
      secret: e.FACEBOOK_CLIENT_SECRET,
      auth: 'https://www.facebook.com/v27.0/dialog/oauth',
      token: 'https://graph.facebook.com/v27.0/oauth/access_token',
      profile: 'https://graph.facebook.com/v27.0/me?fields=id,name',
    },
  };
}
function callback(name:string, requestUrl:string){
  const host=new URL(requestUrl).hostname==='bog.baze.cloud'?'bog.baze.cloud':'candlecollect.baze.cloud';
  return `https://${host}/api/account/social/${name}/callback`;
}
const cookie = {
  secure: true,
  httpOnly: true,
  sameSite: "Lax" as const,
  path: "/",
};
social.get("/", async (c) => {
  const linked = c.get("person")
    ? (
        await c.env.DB.prepare(
          "SELECT provider FROM social_links WHERE person=?",
        )
          .bind(c.get("person"))
          .all<{ provider: string }>()
      ).results
    : [];
  return c.json(
    Object.entries(providers(c.env)).map(([name, p]) => ({
      name,
      ready: !!(p.id && p.secret),
      linked: linked.some((x) => x.provider === name),
      onlyLogin:
        c.get("person").startsWith("social:") &&
        linked.length === 1 &&
        linked[0].provider === name,
    })),
  );
});
social.post("/:name/:action", async (c) => {
  const { name, action } = c.req.param(),
    person = c.get("person"),
    db = c.env.DB;
  const p = Object.entries(providers(c.env)).find(([key]) => key === name)?.[1];
  if (!p || (await rateLimited(c, "social", 15, 60)))
    return bad(c, "잠시 후 다시 시도해 주세요.");
  if (action === "unlink" && person) {
    const removed = await db
      .prepare(
        "DELETE FROM social_links WHERE person=? AND provider=? AND (person NOT LIKE 'social:%' OR EXISTS (SELECT 1 FROM social_links WHERE person=? AND provider<>?))",
      )
      .bind(person, name, person, name)
      .run();
    if (!removed.meta.changes)
      return bad(c, "다른 로그인 수단을 먼저 연결해 주세요.");
    return c.json({ ok: true });
  }
  if (action !== (person ? "link" : "login"))
    return bad(c, "로그인 상태가 바뀌었어요. 새로고침해 주세요.");
  if (!p.id || !p.secret) return bad(c, "아직 연결 준비 중이에요.");
  const browser = crypto.randomUUID()+crypto.randomUUID(),
    state = crypto.randomUUID();
  await db.batch([
    db.prepare("DELETE FROM social_states WHERE expires<=?").bind(Date.now()),
    db
      .prepare("INSERT INTO social_states VALUES(?,?,?,?,?)")
      .bind(state, await digest(browser), name, person, Date.now() + 600000),
  ]);
  setCookie(c, "__Host-cc_oauth", browser, { ...cookie, maxAge: 600 });
  const params = new URLSearchParams({
    client_id: p.id.trim(),
    redirect_uri: callback(name,c.req.url),
    response_type: "code",
    state,
  });
  if (name === "google") {
    params.set("scope", "openid profile");
    params.set("prompt", "select_account");
  }
  if (name === "kakao") params.set("prompt", "select_account");
  if (name === 'facebook') params.set('scope','public_profile');
  if (name === 'x') {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(browser));
    const challenge = btoa(String.fromCharCode(...new Uint8Array(hash))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    params.set('scope','tweet.read users.read');
    params.set('code_challenge_method','S256');
    params.set('code_challenge',challenge);
  }
  return c.json({ url: p.auth + "?" + params });
});
social.get("/:name/callback", async (c) => {
  const name = c.req.param("name"),
    p = Object.entries(providers(c.env)).find(([key]) => key === name)?.[1];
  const { code, state } = c.req.query(),
    db = c.env.DB,
    person = c.get("person"),
    browser = getCookie(c, "__Host-cc_oauth");
  c.header("Referrer-Policy", "no-referrer");
  const finish = (status: string) =>
    c.redirect("/?social=" + status + (p ? "&provider=" + name : ""));
  if (!browser) return finish("browser");
  if (!state || !p?.id || !p.secret) return finish("expired");
  const used = await db
    .prepare(
      "DELETE FROM social_states WHERE state=? AND browser=? AND provider=? AND person=? AND expires>?",
    )
    .bind(state, await digest(browser), name, person, Date.now())
    .run();
  if (!used.meta.changes) return finish("expired");
  // The state has already been consumed. Keep the login redirect to one Set-Cookie header.
  if (person || !code) deleteCookie(c, "__Host-cc_oauth", cookie);
  if (!code)
    return finish(
      c.req.query("error") === "access_denied" ? "denied" : "cancel",
    );
  let stage = "token";
  try {
    // The Worker supports manual or follow, not error. Never forward credentials on redirects.
    const headers = new Headers({'Content-Type':'application/x-www-form-urlencoded'});
    const body = new URLSearchParams({
      grant_type:'authorization_code', code, redirect_uri:callback(name,c.req.url),
    });
    if (name === 'x') {
      headers.set('Authorization','Basic '+btoa(`${p.id.trim()}:${p.secret.trim()}`));
      body.set('code_verifier',browser);
    } else {
      body.set('client_id',p.id.trim());
      body.set('client_secret',p.secret.trim());
      if(name!=='facebook')body.set('state',state);
    }
    const token = await fetch(p.token, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers, body:body.toString(),
    });
    if (token.status >= 300 && token.status < 400) return finish("token");
    const { access_token, error, error_code } = await token.json<{
      access_token?: string;
      error?: string;
      error_code?: string;
    }>();
    if (!token.ok || !access_token) {
      if (error_code === "KOE010") return finish("secret");
      if (error_code === "KOE101") return finish("client");
      if (error === "invalid_client") return finish("config");
      if (error === "invalid_grant") return finish("grant");
      if (error === "invalid_request") return finish("request");
      return finish("token");
    }
    stage = "profile";
    const profile = await fetch(p.profile, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${access_token}` },
    });
    if (!profile.ok) return finish("profile");
    const info = await profile.json<{
      sub?: string;
      id?: number|string;
      data?: { id?:string; name?:string; username?:string };
      name?: string;
      kakao_account?: {profile?:{nickname?:string}};
      properties?: {nickname?:string};
      response?: { id?: string; name?:string; nickname?:string };
    }>();
    const id =
      name === 'x' ? info.data?.id : name === "google"
        ? info.sub
        : name === "naver"
          ? info.response?.id
          : info.id;
    if (!id || !(typeof id === "string" || Number.isSafeInteger(id)))
      return finish("profile");
    stage = "failed";
    const subject = await digest(name + ":" + id);
    const display = name==='x' ? info.data?.name || info.data?.username
      : name==='google'||name==='facebook' ? info.name
      : name==='naver' ? info.response?.name||info.response?.nickname
      : info.kakao_account?.profile?.nickname||info.properties?.nickname;
    async function syncName(account:string){
      if(typeof display!=='string'||!display.trim())return;
      await db.prepare(`INSERT INTO account_profiles(person,social_name) VALUES(?,?) ON CONFLICT(person) DO UPDATE SET social_name=excluded.social_name`)
        .bind(account,display.trim().slice(0,20)).run();
    }
    if (person) {
      const saved = await db
        .prepare("INSERT OR IGNORE INTO social_links VALUES(?,?,?,?)")
        .bind(name, subject, person, c.get("login"))
        .run();
      if(saved.meta.changes)await syncName(person);
      return finish(saved.meta.changes ? "linked" : "taken");
    }
    // Only the verified provider ID identifies the account. Never merge by email.
    const uid = crypto.randomUUID();
    await db
      .prepare(
        "INSERT OR IGNORE INTO social_links(provider,subject,person,login) VALUES(?,?,?,?)",
      )
      .bind(
        name,
        subject,
        "social:" + uid,
        name + "-" + uid.replaceAll("-", "").slice(0, 16),
      )
      .run();
    const user = await db
      .prepare(
        "SELECT person,login FROM social_links WHERE provider=? AND subject=?",
      )
      .bind(name, subject)
      .first<{ person: string; login: string }>();
    if (!user) return finish("failed");
    await syncName(user.person);
    await startSession(c, user.person, user.login);
    return finish("signed");
  } catch {
    return finish(stage);
  }
});
export default social;
