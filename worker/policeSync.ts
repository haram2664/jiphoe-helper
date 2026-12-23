import type { Context } from 'hono';
import { digest,type Env } from './account';
import { ask } from './rallyAi';
import { classifyArchive,topicText } from './classify';
import { documentText,posts,sources,type Post } from './policeSources';
import { signature } from './police';
import { blank,kst,type Draft } from '../src/fields';
import { masked } from '../src/rallyAi';
import { bad,sameToken } from './lib';

type C=Context<Env>;
type DB=D1Database;
const regions=[...Object.keys(sources),'topics'];
const paused=async(db:DB)=>!!await db.prepare("SELECT 1 FROM police_sync WHERE region='paused'").first();
const compact=(s:string)=>s.replace(/\s+/g,'');
const keyPlace=(s:string)=>compact(s.split(/→|↔|->|⇄/)[0]).replace(/^(서울특별시|서울|경기도|경기북부|경기|강원특별자치도|강원|경북|전남|대구)/,'').replace(/^[가-힣]{1,5}(?:시|구|군)(?=.{3})/,'').replace(/\(.*?\)|[.,·\-@]|앞|인근|일대|번출구|出|지구|아파트/g,'').toLowerCase();
const short=(x:unknown)=>typeof x==='string'?x.trim().replace(/\s+/g,' '):'';
const errorMessage:Record<string,string>={network:'게시판 연결 실패',size:'첨부 용량 초과',attachment:'첨부파일 판독 불가',date:'원문 날짜 확인 필요',format:'게시판 형식 확인 필요',model:'AI 분석 실패',classify:'AI 분류 실패'};
async function review(db:DB,p:Post,reason:string,summary:string){
  const ref=await digest(JSON.stringify([p.source,reason,summary]));
  await db.prepare('INSERT OR IGNORE INTO police_review(ref,region,source,reason,summary,created) VALUES(?,?,?,?,?,?)').bind(ref,p.region,p.source,reason,masked(summary).slice(0,220),Date.now()).run();
}
async function save(db:DB,p:Post,d:Draft,topics?:string[]){
  const owner='public:police:auto:'+await digest(d.start+'|'+keyPlace(d.place));
  const details=JSON.stringify({...d,source:p.source});
  const stamp=Date.now();
  const [write]=await db.batch([
    db.prepare(`INSERT INTO rallies(owner,data) SELECT ?1,?2 WHERE NOT EXISTS(SELECT 1 FROM rallies WHERE owner=?1) AND NOT EXISTS(SELECT 1 FROM police_sync WHERE region='paused')`).bind(owner,details),
    db.prepare(`INSERT OR IGNORE INTO rally_checks(event,signature,checked,result) SELECT id+100,?,?,? FROM rallies WHERE owner=? AND data=?`).bind(signature(d),stamp,JSON.stringify({status:'match',source:p.source,line:`${d.start.replace('T',' ')}~${d.end.slice(11)} · ${d.place}`}),owner,details),
    ...(topics?[db.prepare(`INSERT OR IGNORE INTO rally_topics(event,content,topics) SELECT id+100,?,? FROM rallies WHERE owner=? AND data=?`).bind(topicText(d),JSON.stringify(topics),owner,details)]:[]),
  ]);
  return !!write.meta.changes;
}

async function importPost(c:C,p:Post,counts:{added:number,skipped:number}){
  const db=c.env.DB;
  const text=await documentText(p);
  const fingerprint=await digest(text);
  const prior=await db.prepare('SELECT fingerprint,total FROM police_documents WHERE source=?').bind(p.source).first<{fingerprint:string,total:number}>();
  if(prior?.fingerprint===fingerprint){
    counts.skipped+=Number(await db.prepare("SELECT count(*) FROM rallies WHERE owner LIKE 'public:police:auto:%' AND json_extract(data,'$.source')=?").bind(p.source).first('count(*)'));
    return;
  }
  const raw=masked(text);
  if(raw==='집회 없음'){
    if(prior?.total)await review(db,p,'수정 공지 확인 필요',p.date+' 집회 없음');
    await db.prepare('INSERT OR REPLACE INTO police_documents VALUES(?,?,?,0)').bind(p.source,fingerprint,Date.now()).run();return;
  }
  if(!raw||raw.length>11000)throw Error('attachment');
  const answer=await ask(c,`경찰 공지 한 날짜의 집회 표에서 각 행을 빠짐없이 추출. 현재 시각, 공사 통제, 안내문 제외. 출력 {"rows":[{"time":"09:00~12:00","place":"정문 앞","city":"","people":"30","march":false}]}. time은 원문 그대로, 종료시각 없으면 시작만. place는 집회 장소 열 전체를 원문 그대로 복사(행진 경로 포함, 줄바꿈은 공백, 관할서와 인원 제외). city는 강원의 지역 열 또는 경기북부 관할서만 복사. people은 신고 인원 숫자만. march는 명시된 행진·이동만 true. 없는 값은 빈 문자열. 장소로 목적이나 주최자를 추론하지 마라.`,{date:p.date,region:sources[p.region].name,text:raw}).catch(()=>{throw Error('model')});
  if(!Array.isArray(answer.rows)||answer.rows.length>65)throw Error('model');
  const times=[...raw.matchAll(/\b\d{1,2}:\d{2}(?:~\d{1,2}:\d{2})?/g)].filter(m=>!/^\s*현재/.test(raw.slice(m.index!+m[0].length)));
  const used=new Set<number>();
  const old=await db.prepare(`SELECT data FROM rallies WHERE substr(json_extract(data,'$.start'),1,10)=?`).bind(p.date).all<{data:string}>();
  const existing:Draft[]=old.results.map(r=>JSON.parse(r.data));
  const region=sources[p.region].name;
  for(const row of answer.rows){
    const time=compact(short(row?.time)),place=short(row?.place),city=compact(short(row?.city)),people=short(String(row?.people??'')).replaceAll(',','');
    const summary=`${p.date} ${time} ${city} ${place}`;
    const i=times.findIndex((m,j)=>!used.has(j)&&m[0]===time&&compact(raw.slice(m.index!+time.length,times[j+1]?.index)).includes(compact(place)));
    const m=times[i];
    if(!m||place.length<2||place.length>180||/[<>\[\]{}]|https?:|미정|미상|추후|취소|안내문/.test(place)||!/^([01]?\d|2[0-3]):[0-5]\d~([01]?\d|2[0-3]):[0-5]\d$/.test(time)){
      if(m)used.add(i);
      await review(db,p,'시간·장소 확인 필요',summary);continue;
    }
    used.add(i);
    const [start,end]=time.split('~').map(v=>p.date+'T'+v.padStart(5,'0'));
    if(start>=end){await review(db,p,'종료일 확인 필요',summary);continue}
    if(end<=kst())continue;
    const after=raw.slice(m.index!+time.length,times[i+1]?.index);
    const before=raw.slice(0,m.index).trim().split('\n').pop()||'';
    const immediate=compact(after).replace(/^집회장소[:：]/,'');
    const trailing=immediate.slice(compact(place).length);
    const validCity=/^[가-힣]{2,7}$/.test(city)&&(p.region==='gw'?before.endsWith(city):p.region==='north'&&trailing.replace(/^[\d,]+명?/,'').startsWith(city));
    const incomplete=(p.region==='seoul'&&!trailing.startsWith('신고인원'))||(['gw','north'].includes(p.region)&&!/^\d/.test(trailing))||(p.region==='gb'&&!/^[가-힣]{2,5}(?:[０-９]|$)/.test(trailing))||/^(?:→|↔|⇄|->|\d+번출구|정문|후문|맞은편|건너편)/.test(trailing);
    if(!immediate.startsWith(compact(place))||incomplete||((p.region==='gw'||p.region==='north')&&!validCity)||/취소|연기|변경|철회/.test(after.split('※')[0])){
      await review(db,p,'원문 대조 필요',summary);continue;
    }
    const town=validCity?city.replace(/^일산(동부|서부)$/,'고양').replace(/^남양주(북부|남부)$/,'남양주'):'';
    const location=[region==='경기북부'?'경기':region,town,place].filter(Boolean).join(' ');
    const key=keyPlace(location),base=keyPlace(place);
    const similar=existing.filter(e=>{
      const other=keyPlace(e.place);
      return [key,base].some(v=>v.length>=2&&other.length>=2&&(v.includes(other)||other.includes(v)||v.slice(0,5)===other.slice(0,5)));
    });
    if(similar.some(e=>e.start===start&&e.end===end&&compact(e.place)===compact(location))){counts.skipped++;continue}
    if(prior||similar.some(e=>!e.end||e.start===start||e.start<end&&e.end>start)){
      await review(db,p,'수정 공지 또는 기존 일정과 충돌',summary);continue;
    }
    const reported=p.region==='gb'?before.replaceAll(',','').match(/(\d+)명\s*$/)?.[1]:trailing.replaceAll(',','').match(/^(?:신고인원[:：]?)?(\d+)/)?.[1];
    const amount=/^\d{1,7}$/.test(people)&&reported===people?` · 공지 인원 ${Number(people).toLocaleString('ko-KR')}명`:'';
    const march=row.march===true&&/→|↔|->|⇄|행진/.test(place);
    const d:Draft={...blank,cat:'공개 일정',title:`${location.slice(0,55)} ${march?'행진':'집회'}`,kind:'미상',host:'주최자 미공개',start,end,place:location,route:march?place:'',goal:`${region}경찰청 공개 일정${amount}`,notice:'경찰 공개자료에서 자동으로 가져온 일정이에요. 주최 측 모집글이 아니며 일정이 바뀔 수 있어요. 원문에서 최신 정보를 확인해 주세요.',tags:`${region} 공개일정`};
    const purpose=after.match(/집회\s*(?:목적|주제|명칭)\s*[:：]\s*([^\n:：<>\[\]]{3,100}?)(?=\s+(?:신고\s*인원|관할서|집회\s*일시)|\n|$)/)?.[1];
    if(purpose)d.goal+=' · '+purpose;
    if(await save(db,p,d,purpose?undefined:march?['행진']:[])){counts.added++;existing.push(d)}else counts.skipped++;
  }
  if(!times.length&&!/집회.{0,8}(없음|없습니다)/.test(raw))throw Error('attachment');
  if(prior&&prior.total>times.length)await review(db,p,'기존 공지에서 빠진 일정 확인 필요',`${p.date} 기존 ${prior.total}건 · 변경 ${times.length}건`);
  for(const [i,t] of times.entries())if(!used.has(i))await review(db,p,'표에서 읽지 못한 항목',`${p.date} ${raw.slice(t.index,t.index!+80)}`);
  if(await paused(db))return;
  await db.prepare('INSERT OR REPLACE INTO police_documents VALUES(?,?,?,?)').bind(p.source,fingerprint,Date.now(),times.length).run();
}

async function run(c:C,region:string,scheduled=false){
  const db=c.env.DB,now=Date.now();
  if(!regions.includes(region))return bad(c,'지원하지 않는 지역이에요.');
  if(await paused(db))return c.json({message:'일시정지 중'});
  const lock=await db.prepare(`INSERT INTO police_sync(region,locked) VALUES(?1,?2) ON CONFLICT(region) DO UPDATE SET locked=?2 WHERE locked<?3 AND checked<?4`).bind(region,now,now-180000,now-(scheduled?1200000:3000)).run();
  if(!lock.meta.changes)return c.json({message:'확인 중이거나 방금 확인했어요.'});
  const counts={added:0,skipped:0};let message='확인 완료';
  try{
    if(region==='topics'){
      const n=await classifyArchive(c);
      message=n?`${n}건 분류 완료`:'새로 분류할 일정 없음';
    }else{
      const entries=await posts(region);
      if(!entries.length)message='오늘 이후 새 공지 없음';
      for(const post of entries.slice(0,8)){
        if(await paused(db)){message='일시정지';break}
        try{await importPost(c,post,counts);await db.prepare("UPDATE police_review SET done=1 WHERE source=? AND reason IN ('첨부파일 판독 불가','첨부 용량 초과','원문 날짜 확인 필요')").bind(post.source).run()}catch(e){
          const code=(e as Error).message;
          message=errorMessage[code]||'조회 실패 · 다시 시도 예정';
          if(['attachment','date','size'].includes(code))await review(db,post,message,post.date+' 원문을 확인해 주세요.');
        }
      }
    }
  }catch(e){message=errorMessage[(e as Error).message]||'조회 실패 · 다시 시도 예정'}
  await db.prepare(`UPDATE police_sync SET checked=?,locked=0,message=?,added=?,skipped=?,scheduled=CASE WHEN ? THEN ? ELSE scheduled END WHERE region=? AND locked=?`).bind(Date.now(),message,counts.added,counts.skipped,+scheduled,now,region,now).run();
  return c.json({message,...counts});
}

export async function syncStatus(c:C){
  const db=c.env.DB;
  const [status,queue]=await db.batch<Record<string,unknown>>([db.prepare('SELECT * FROM police_sync'),db.prepare('SELECT * FROM police_review WHERE done=0 ORDER BY created DESC')]);
  return c.json({paused:status.results.some(r=>r.region==='paused'),sources:regions.map(region=>({region,name:sources[region]?.name||'기존 공개일정 AI 분류',url:sources[region]?.url,...status.results.find(r=>r.region===region)})),queue:queue.results});
}
export async function syncAdmin(c:C){
  const b=await c.req.json().catch(()=>null),db=c.env.DB;
  if(typeof b?.paused==='boolean')await db.prepare(b.paused?"INSERT OR IGNORE INTO police_sync(region) VALUES('paused')":"DELETE FROM police_sync WHERE region='paused'").run();
  else if(typeof b?.done==='string')await db.prepare('UPDATE police_review SET done=1 WHERE ref=?').bind(b.done).run();
  else return run(c,b?.region);
  return syncStatus(c);
}
export async function scheduledSync(c:C){
  if(!c.env.ADMIN_TOKEN)return c.notFound();
  const enc=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',enc.encode(c.env.ADMIN_TOKEN),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const token=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('candlecollect:police-sync:v1')))));
  if(!sameToken(c.req.header('x-sync-key')||'',token))return c.notFound();
  return run(c,c.req.param('region')||'',true);
}
