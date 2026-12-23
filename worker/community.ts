import services from "./services";
import {assist, discover} from './rallyAi';
import {classify,topicText} from './classify';
import { checkOf, police, signature } from "./police";
import actions from "./board";
import { Hono } from "hono";
import { bad, clean, rateLimited } from "./lib";
import { blank, validLink, parsePin, type Draft } from "../src/fields";
import { digest, type Env } from "./account";
import { review } from "./review";
import {makeCover} from './cover';
import { board } from "./board";
import { slots } from "../src/fields";
const api = new Hono<Env>();
api.use("*", async (c, next) => {
  if (c.req.method === "POST" && (await rateLimited(c, "community", 50, 60)))
    return bad(c, "잠시 후 다시 시도해 주세요.", 429);
  await next();
});
export async function exists(db: D1Database, id: number, active = false) {
  if (!Number.isSafeInteger(id) || id <= 100) return false;
  const condition = active ? " AND json_extract(data,'$.closed')=0" : "";
  return !!(await db
    .prepare(`SELECT id FROM public_rallies WHERE id=?${condition}`)
    .bind(id - 100)
    .first());
}
api.post('/assist',assist);
api.post('/classify',classify);
api.post('/discover',discover);
api.get('/avatar/:revision',async c=>{
  const person=c.get('person');
  if(!person)return c.notFound();
  const photo=await c.env.DB.prepare('SELECT photo FROM account_profiles WHERE person=? AND revision=?').bind(person,c.req.param('revision')).first<string>('photo');
  if(!photo)return c.notFound();
  return new Response(Uint8Array.from(atob(photo),ch=>ch.charCodeAt(0)),{headers:{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff'}});
});
api.post('/profile',async c=>{
  const b=await c.req.json().catch(()=>null);
  if(typeof b?.nickname!=='string'||b.nickname.length>20)return bad(c,'닉네임은 20자 이내로 입력해 주세요.');
  const person=c.get('person'),nick=b.nickname.trim();
  if(b.photo===undefined){
    await c.env.DB.prepare('INSERT INTO account_profiles(person,nickname) VALUES(?,?) ON CONFLICT(person) DO UPDATE SET nickname=excluded.nickname').bind(person,nick).run();
  }else{
    if(typeof b.photo!=='string'||b.photo.length>200000||(b.photo&&!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(b.photo)))return bad(c,'사진을 다시 선택해 주세요.');
    const photo=b.photo.slice(23);
    try{if(photo&&!atob(photo).endsWith('\xff\xd9'))throw Error();}catch{return bad(c,'사진을 읽지 못했어요.');}
    await c.env.DB.prepare(`INSERT INTO account_profiles(person,nickname,photo,revision) VALUES(?,?,?,?) ON CONFLICT(person) DO UPDATE SET nickname=excluded.nickname,photo=excluded.photo,revision=excluded.revision`).bind(person,nick,photo,photo?crypto.randomUUID():'').run();
  }
  return c.json({ok:true});
});
api.get('/cover/:id',async c=>{
  const image=await c.env.DB.prepare("SELECT image FROM rally_covers WHERE id=?1 AND EXISTS(SELECT 1 FROM public_rallies WHERE json_extract(data,'$.cover')=?1)").bind(c.req.param('id')).first<ArrayBuffer|number[]>('image');
  if(!image)return c.notFound();
  return new Response(Array.isArray(image)?new Uint8Array(image):image,{headers:{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff'}});
});
api.get("/", async (c) => {
  const db = c.env.DB,
    me = c.get("person");
  const [entries, parties, members, profiles] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        "SELECT r.id+100 id,r.data,r.owner=? mine,r.owner LIKE 'public:police:%' policeSchedule,t.content,t.topics,k.signature,k.checked,k.result,k.confirmed FROM public_rallies r LEFT JOIN rally_checks k ON k.event=r.id+100 LEFT JOIN rally_topics t ON t.event=r.id+100 ORDER BY r.id DESC",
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
    db.prepare('SELECT nickname,social_name AS socialName,revision FROM account_profiles WHERE person=?').bind(me),
  ]);
  return c.json({
    login: c.get("login"),
    accountProfile: profiles.results[0],
    ...(await board(db, me, new Set(entries.results.map((r) => Number(r.id))))),
    entries: entries.results.map((x) => ({
      id: x.id,
      policeSchedule: !!x.policeSchedule,
      aiTopics: x.content && x.content===topicText(JSON.parse(String(x.data))) ? JSON.parse(String(x.topics)) : undefined,
      mine: !!x.mine,
      check: checkOf(x, JSON.parse(String(x.data))),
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
api.post("/police/:id", police);
api.post("/save", async (c) => {
  const b = await c.req.json().catch(() => null);
  if (!b?.data) return bad(c, "집회 내용을 확인해 주세요.");
  const d = { ...blank };
  for (const k of Object.keys(d) as (keyof Draft)[]) {
    if (k === "closed") d.closed = b.data.closed === true;
    else d[k] = clean(b.data[k], 1000);
  }
  if (d.mode === "대중집회") d.mode = "일반 집회";
  if (d.agenda.split("\n").some((line) => line && !line.trim()))
    d.agenda = d.agenda
      .split("\n")
      .filter((line) => line.trim())
      .join("\n");
  if (d.mode !== "일반 집회") d.expected = "";
  else if (!/^\d{1,8}$/.test(d.expected) || !Number(d.expected))
    return bad(c, "예상 인원을 1명 이상 입력해 주세요.");
  if (
    !["개인", "단체"].includes(d.kind) ||
    !d.cat ||
    d.cat.length > 24 ||
    !d.title ||
    !d.host ||
    !d.place ||
    (d.pin && !parsePin(d.pin)) ||
    (d.songUrl && !validLink(d.songUrl)) ||
    !d.goal ||
    !date(d.start) ||
    !date(d.end) ||
    d.start >= d.end ||
    !!d.call !== !!d.response
  )
    return bad(c, "집회 정보와 시작·종료 시간을 확인해 주세요.");
  const db = c.env.DB,
    owner = c.get("person"),
    stored = { ...d, initialGoal: Number(d.expected) || 0 };
  if (!["대중집회", "개인 집회", "1인 시위", "일반 집회"].includes(d.mode))
    return bad(c, "집회 유형을 선택해 주세요.");
  if (
    ["개인 집회", "1인 시위"].includes(d.mode) &&
    (!["15", "30", "60", "120"].includes(d.interval) || !slots(d).length)
  )
    return bad(c, "시간 구간이 500개 이하가 되도록 조정해 주세요.");
  if (d.agenda.split(/\n+/).length > 50)
    return bad(c, "발표 순번은 50개까지 열 수 있어요.");
  if (d.support && !["off", "test"].includes(d.support))
    return bad(c, "실제 후원은 본인인증과 지급 계약 완료 후 사용할 수 있어요.");
  if (
    d.claim &&
    !(await db
      .prepare(
        `SELECT id FROM initiatives WHERE kind='claim' AND id=? AND (owner=? OR EXISTS(SELECT 1 FROM rallies WHERE id=? AND owner=? AND json_extract(data,'$.claim')=?))`,
      )
      .bind(d.claim, owner, Number(b.id || 0) - 100, owner, d.claim)
      .first())
  )
    return bad(c, "연결할 기존 발표를 확인해 주세요.");
  let previous='';
  if (b.id!=null) {
    if (!Number.isSafeInteger(b.id) || b.id <= 100) return bad(c,'잘못된 집회 번호예요.');
    const before = await db
      .prepare("SELECT data FROM rallies WHERE id=? AND owner=?")
      .bind(b.id - 100, owner)
      .first<string>("data");
    if (!before) return bad(c, "주최자만 수정할 수 있어요.");
    const old = { ...blank, ...JSON.parse(before) };
    previous=old.cover||'';
    if (d.mode === "일반 집회" && ["일반 집회", "대중집회"].includes(old.mode))
      stored.initialGoal =
        Number(old.initialGoal) || Number(old.expected) || stored.initialGoal;
    if (old.mode === "대중집회") old.mode = "일반 집회";
    if (
      ["mode", "interval", "start", "end"].some(
        (k) => old[k] !== d[k as keyof Draft],
      ) &&
      (await db
        .prepare("SELECT 1 FROM attendance WHERE event=?")
        .bind(b.id)
        .first())
    )
      return bad(c, "이미 참여자가 있어 유형과 시간은 바꿀 수 없어요.");
    if (
      old.agenda !== d.agenda &&
      (await db
        .prepare(
          "SELECT 1 FROM stages WHERE event=?1 UNION ALL SELECT 1 FROM programs p,json_each(p.slots) j WHERE p.event=?1 AND (json_extract(j.value,'$.state')<>'wait' OR json_extract(j.value,'$.person')<>'')",
        )
        .bind(b.id)
        .first())
    )
      return bad(
        c,
        "신청이 있는 시간표는 고정돼요. 주장발표 탭에서 순서를 조정해 주세요.",
      );
  }
  const blocked = await review(c, d);
  if (blocked) return blocked;
  const cover=await makeCover(c,d,b.cover,previous);
  if(cover instanceof Response)return cover;
  const text=JSON.stringify({...stored,cover:cover.id});
  if (b.id != null) {
    if (!Number.isSafeInteger(b.id) || b.id <= 100)
      return bad(c, "잘못된 집회 번호예요.");
    const [result] = await db.batch([
      db
        .prepare(
          `UPDATE rallies SET data=?1 WHERE id=?2 AND owner=?3 AND (coalesce(json_extract(data,'$.agenda'),'')=json_extract(?1,'$.agenda') OR NOT EXISTS(SELECT 1 FROM programs p,json_each(p.slots) j WHERE p.event=?2+100 AND (json_extract(j.value,'$.state')<>'wait' OR json_extract(j.value,'$.person')<>'')))`,
        )
        .bind(text, Number(b.id) - 100, owner),
      db
        .prepare(
          `DELETE FROM programs WHERE event=? AND NOT EXISTS(SELECT 1 FROM json_each(programs.slots) j WHERE json_extract(j.value,'$.state')<>'wait' OR json_extract(j.value,'$.person')<>'')`,
        )
        .bind(b.id),
      db
        .prepare(
          "DELETE FROM rally_checks WHERE event=? AND signature<>? AND EXISTS(SELECT 1 FROM rallies WHERE id=? AND data=?)",
        )
        .bind(b.id, signature(d), b.id - 100, text),
      ...cover.queries,
    ]);
    if (!result.meta.changes) return bad(c, "주최자만 수정할 수 있어요.", 403);
    return c.json({ id: b.id });
  }
  const [result] = await db.batch([db
    .prepare("INSERT INTO rallies(owner,data) VALUES (?,?)")
    .bind(owner, text),...cover.queries]);
  return c.json({ id: result.meta.last_row_id + 100 });
});
api.post("/party", async (c) => {
  const b = await c.req.json().catch(() => ({})),
    db = c.env.DB,
    me = c.get("person"),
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
    const blocked = await review(c, { nick, name, place });
    if (blocked) return blocked;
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
    const blocked = await review(c, nick);
    if (blocked) return blocked;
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
api.post("/link", async (c) => {
  const token = c.req
    .header("Authorization")
    ?.match(/^Bearer ([a-f0-9-]{36})$/)?.[1];
  if (!token) return bad(c, "기존 브라우저 기록을 확인해 주세요.");
  const old = await digest(token),
    me = c.get("person"),
    db = c.env.DB,
    b = await c.req.json();
  const batch = [
    db.prepare("UPDATE rallies SET owner=? WHERE owner=?").bind(me, old),
    db.prepare("UPDATE parties SET leader=? WHERE leader=?").bind(me, old),
    db
      .prepare("UPDATE OR IGNORE members SET person=? WHERE person=?")
      .bind(me, old),
  ];
  for (const [id, t] of Object.entries(b.tickets || {}).slice(0, 40))
    if (typeof t === "string" && /^[a-f0-9-]{36}$/.test(t))
      batch.push(
        db
          .prepare(
            "UPDATE OR REPLACE attendance SET ticket=? WHERE event=? AND ticket=?",
          )
          .bind(me, Number(id), t),
      );
  for (const id of (b.saved || []).slice(0, 40))
    if (Number.isInteger(id))
      batch.push(
        db
          .prepare(
            "INSERT OR IGNORE INTO bookmarks SELECT ?,id+100 FROM rallies WHERE id=?",
          )
          .bind(me, id - 100),
      );
  await db.batch(batch);
  return c.json({ ok: true });
});
api.route("/", services);
api.route("/", actions);
export default api;
