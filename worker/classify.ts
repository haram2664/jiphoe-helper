import type { Context } from 'hono';
import type { Env } from './account';
import { ask } from './rallyAi';
import { bad, rateLimited } from './lib';
import { masked } from '../src/rallyAi';
import { topicChoices, type Draft } from '../src/fields';

const allowed = [...topicChoices,'행진'];
const rules = `분류 후보: ${allowed.join(', ')}. 명시된 목적, 요구사항, 행사 성격만 근거로 분류. 집결지, 언론사명, 관할 기관, 주변 시설만으로 정치·기업·스포츠 등 추정 금지. 근거가 없으면 빈 배열. 지원·반대 여부 무관.`;

export async function classify(c:Context<Env>) {
  const input=await c.req.json().catch(()=>null);
  if(typeof input?.title!=='string'||typeof input?.goal!=='string'||!input.title.trim()||!input.goal.trim()||input.goal.length>240||input.title.length>60)return bad(c,'집회명과 개최 목적을 입력해 주세요.');
  if(await rateLimited(c,'category',12,60))return bad(c,'잠시 후 다시 시도해 주세요.',429);
  try {
    const result=await ask(c,rules+' 가장 적합한 주제 한 개를 {"category":"환경"} 형식으로 출력. 행진은 주제가 아니므로 제외. 확실하지 않으면 빈 문자열.',{title:masked(input.title),goal:masked(input.goal)},AbortSignal.timeout(13000));
    return c.json({category:allowed.slice(0,-1).includes(result.category)?result.category:''});
  }catch{return c.json({error:'자동 분류를 완료하지 못했어요. 분야를 직접 선택해 주세요.'},503)}
}

export function topicText(d:Draft){return JSON.stringify([d.title,d.goal,d.notice,d.route,d.call,d.response,d.cat])}
export async function classifyArchive(c:Context<Env>){
  const db=c.env.DB;
  const {results}=await db.prepare(`SELECT r.id+100 id,r.data,t.content FROM public_rallies r LEFT JOIN rally_topics t ON t.event=r.id+100 WHERE replace(json_extract(r.data,'$.cat'),' ','')='공개일정' OR r.owner LIKE 'public:police:%' ORDER BY r.id DESC`).all<{id:number,data:string,content:string}>();
  const batch=results.map(r=>({...r,d:JSON.parse(r.data) as Draft})).filter(r=>r.content!==topicText(r.d)).slice(0,16);
  if(!batch.length)return 0;
  const answer=await ask(c,rules+' 각 번호별로 {"items":[{"id":1,"topics":["노동"]}]} 형식. 모두 응답. 공지 출처는 주제가 아니다.',batch.map(({id,d})=>({id,title:masked(d.title),goal:masked(d.goal),notice:masked(d.notice||'').slice(0,250),route:masked(d.route||'')})));
  const ops=[];
  for(const {id,d} of batch){
    const item=answer.items?.find((v:{id:number})=>v.id===id);
    if(!Array.isArray(item?.topics))continue;
    const topics=allowed.filter(t=>item.topics.includes(t));
    const safe=/목적과 주최자는 공지에 명시되지/.test(d.notice)?topics.filter(t=>t==='행진'&&/행진|→|↔/.test(d.title+d.route)):topics;
    ops.push(db.prepare('INSERT OR REPLACE INTO rally_topics(event,content,topics) VALUES(?,?,?)').bind(id,topicText(d),JSON.stringify(safe)));
  }
  if(!ops.length)throw Error('classify');
  await db.batch(ops);
  return ops.length;
}
