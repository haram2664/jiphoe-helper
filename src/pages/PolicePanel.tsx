import {useRef,useState} from 'react';
import {ChevronDown,RefreshCw} from 'lucide-react';

type Sync={paused:boolean;sources:{region:string;name:string;url?:string;checked:number;scheduled:number;locked:number;added:number;skipped:number;message:string}[];queue:{ref:string;region:string;source:string;reason:string;summary:string}[]};
const stamp=(n:number)=>n?new Date(n).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'아직 확인 전';

export function PolicePanel({authorization,logout,refresh}:{authorization:()=>string;logout:()=>void;refresh:()=>Promise<unknown>}){
  const [data,set]=useState<Sync>(),[busy,wait]=useState(''),[error,tell]=useState('');
  const panel=useRef<HTMLDetailsElement>(null);
  const [result,report]=useState('');
  async function send(body?:object){
    const reply=await fetch('/api/admin/sync',{method:body?'PUT':'GET',cache:'no-store',headers:{Authorization:authorization(),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    if(reply.status===401||reply.status===403)logout();
    if(!reply.ok)throw Error();
    return await reply.json();
  }
  async function action(change?:{paused?:boolean;done?:string;scan?:boolean}){
    if(busy)return;
    wait('확인 중…');tell('');
    try{
      if(change?.scan){
        report('');
        const current:Sync=await send();set(current);
        if(current.paused){report('자동 등록을 재개한 뒤 업데이트해 주세요.');if(panel.current)panel.current.open=true;return}
        const todo=current.sources.filter(s=>s.url),total=todo.length;
        let completed=0,added=0,skipped=0,failed=0,held=0;
        async function check(region:string){
          try{
            const r=await send({region});
            added+=r.added||0;skipped+=r.skipped||0;
            if(/실패|필요|불가|초과/.test(r.message))failed++;
            else if(r.added===undefined)held++;
          }catch{failed++}
        }
        async function next(){
          while(todo.length&&panel.current){
            const source=todo.shift()!;
            wait(`집회 업데이트 중 ${completed} / ${total}`);
            await check(source.region);completed++;
          }
        }
        await Promise.all([next(),next()]);
        if(!panel.current)return;
        wait('공개일정 분야 분류 중…');await check('topics');
        if(!panel.current)return;
        const updated:Sync=await send();set(updated);await refresh();
        report(`신규 ${added}건 · 중복 ${skipped}건 · 검토 대기 ${updated.queue.length}건`+(failed?` · 확인 실패 ${failed}건`:'')+(held?` · 진행 중이거나 최근 확인한 작업 등 ${held}건 제외`:''));
      }else set(await send(change));
    }catch{tell('현황을 불러오지 못했어요. 잠시 후 다시 확인해 주세요.')}
    finally{wait('')}
  }
  const latest=Math.max(0,...(data?.sources||[]).map(v=>v.scheduled||0));
  return <>
    <button type="button" className="btn primary rally-update" disabled={!!busy} onClick={()=>action({scan:true})}><RefreshCw size={17} aria-hidden/>{busy||'집회 업데이트'}</button>
    {result&&<p className="note" role="status">{result}</p>}
    {error&&<p role="alert">{error}</p>}
    <details className="police-panel" ref={panel} onToggle={e=>{if(e.currentTarget.open)void action()}}>
    <summary>경찰청 공개일정 자동 등록 <ChevronDown size={18}/></summary>
    {data&&<>
      <p><b>{data.paused?'일시정지':latest?'자동 등록 켜짐':'예약 실행 대기'}</b> · 매시간 확인<br/>{latest?`최근 예약 확인 ${stamp(latest)}`:'게시 후 첫 예약 확인 시각이 여기에 표시돼요.'}</p>
      <div className="sync-actions">
        <button type="button" disabled={!!busy} onClick={()=>action({paused:!data.paused})}>{data.paused?'자동 등록 재개':'일시정지'}</button>
        <button type="button" disabled={!!busy} onClick={()=>action()}>현황 갱신</button>
      </div>
      <p className="note">확인된 새 일정은 바로 공개해요. 새 공지 분석과 분야 분류에 AI 크레딧을 사용해요. 기존 공개일정은 한 번에 16건씩 분류해요.</p>
      {data.sources.map(s=><div className="sync-row" key={s.region}>
        <div>{s.url?<a href={s.url} target="_blank" rel="noreferrer">{s.name}경찰청 ↗</a>:<strong>{s.name}</strong>}<small>{stamp(s.checked)}</small></div>
        <small>{s.locked>Date.now()-180000?'확인 중…':s.message||'대기 중'}{s.url&&` · 신규 ${s.added||0} · 중복 ${s.skipped||0} · 검토 ${data.queue.filter(x=>x.region===s.region).length}`}</small>
      </div>)}
      <p className="note">미연결 지역: 부산, 인천, 광주, 대전, 울산, 세종, 경기남부, 충북, 충남, 전북, 경남, 제주</p>
      <h3>검토 필요 {data.queue.length}건</h3>
      {!data.queue.length&&<p>검토할 공지가 없어요.</p>}
      {data.queue.map(item=><div className="sync-row" key={item.ref}>
        <strong>{data.sources.find(s=>s.region===item.region)?.name} · {item.reason}</strong>
        <p>{item.summary}</p>
        <div><a target="_blank" rel="noreferrer" href={item.source}>경찰청 원문 ↗</a><button type="button" disabled={!!busy} onClick={()=>action({done:item.ref})}>게시 없이 검토 완료</button></div>
      </div>)}
    </>}
    {!data&&error&&<button type="button" onClick={()=>action()}>다시 확인</button>}
  </details></>
}
