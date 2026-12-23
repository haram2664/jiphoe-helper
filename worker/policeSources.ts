import { extractText } from 'unpdf';
import { kst } from '../src/fields';

const seoul='https://www.smpa.go.kr/user/nd54882.do';
const gw='https://www.gwpolice.go.kr',north='https://www.ggbpolice.go.kr',gb='https://www.gbpolice.go.kr',dg='https://www.dgpolice.go.kr',jn='https://www.jnpolice.go.kr';
export const sources:Record<string,{name:string,url:string,pattern:RegExp,link:(id:string)=>string}>={
  seoul:{name:'서울',url:seoul,pattern:/goBoardView\('\/user\/nd54882\.do','View','(\d+)'\)[^>]*>\s*오늘의\s*집회\s*(\d{6})/g,link:id=>`${seoul}?View&boardNo=${id}`},
  gw:{name:'강원',url:gw+'/gw/sub02/sub02_05.jsp',pattern:/groupNo=11026&boardNo=(\d+)&amode=itemView[^>]*>\s*['’]?(\d{2}\.\s*\d{1,2}\.\s*\d{1,2})\./g,link:id=>`${gw}/gw/sub02/sub02_05.jsp?groupNo=11026&boardNo=${id}&amode=itemView`},
  north:{name:'경기북부',url:north+'/cop/bbs/selectBoardList.do?bbsId=Assembly_main',pattern:/fn_inqire_notice\('(\d+)','Assembly_main'\)[^>]*>\s*(\d{1,2}\.\s*\d{1,2})\.?\s*\(.\)\s*집회/g,link:id=>`${north}/cop/bbs/selectBoardArticle.do?bbsId=Assembly_main&nttId=${id}`},
  gb:{name:'경북',url:gb+'/bbs/List.do?bbsId=8&sid=gbpolice',pattern:/wr_id=(\d+)['"]>\s*오늘의?\s*주요\s*집회\s*\(\s*(\d{2,4}년\s*\d{1,2}월\s*\d{1,2})일/g,link:id=>`${gb}/bbs/view.do?bbsId=8&sid=gbpolice&pageNum=1&wr_id=${id}`},
  dg:{name:'대구',url:dg+'/dgpo/bbs/List.do?bbsId=d495f174',pattern:/bbsId=d495f174&num=(\d+)[^>]*>\s*<span[^>]*>\s*(\d{4})\(.\)\s*오늘의\s*집회/g,link:id=>`${dg}/dgpo/bbs/view.do?bbsId=d495f174&num=${id}`},
  jn:{name:'전남',url:jn+'/?pid=AP0306',pattern:/bbsBid=(\d+)["']>\s*(20\d\d\.\s*\d{1,2}\.\s*\d{1,2})\.\s*오늘의\s*주요집회/g,link:id=>`${jn}/?pid=AP0306&mode=view&bbsId=sub0306&bbsBid=${id}`},
};
async function download(url:string){
  const r=await fetch(url,{headers:{'User-Agent':'CandleCollect/1.0 (+https://candlecollect.baze.cloud)','Accept':'*/*','Accept-Language':'ko-KR,ko;q=0.9'},redirect:'manual',signal:AbortSignal.timeout(url.startsWith(jn)?24000:12000)}).catch(()=>{throw Error('network')});
  if(!r.ok||Number(r.headers.get('content-length'))>4000000){console.warn('police http',new URL(url).hostname,r.status);throw Error('network')}
  const bytes=new Uint8Array(await r.arrayBuffer());
  if(bytes.length>4000000)throw Error('size');
  return bytes;
}
async function html(url:string){return new TextDecoder().decode(await download(url)).replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/\s+/g,' ')}
export type Post={region:string,source:string,date:string,id:string};
export async function posts(region:string){
  const spec=sources[region],today=kst().slice(0,10);
  const dates=Array.from({length:8},(_,i)=>new Date(Date.parse(today+'T00:00Z') + 86400 * 1000 * i).toISOString().slice(0,10));
  const matches=[...(await html(spec.url)).matchAll(spec.pattern)];
  if(!matches.length)throw Error('format');
  const found:Post[]=[];
  for(const [,id,stamp] of matches){
    const key=stamp.trim().split(/\D+/).map(n=>n.padStart(2,'0')).join('');
    const date=dates.find(d=>d.replaceAll('-','').endsWith(key));
    if(date&&!found.some(p=>p.id===id))found.push({region,id,date,source:spec.link(id)});
  }
  return found.sort((a,b)=>a.date.localeCompare(b.date));
}
function normalize(s:string){return s.replace(/[～∼〜]/g,'~').replace(/(\d{1,2}:\d\d)\s*[-~]\s*(\d{1,2}:\d\d)/g,'$1~$2').replace(/[ \t]+/g,' ').trim()}
export async function documentText({region,id,source,date}:Post){
  const page=await html(source);
  if(/집회\s*(없음|없습니다)/.test(page)&&!/(\d\d:\d\d\s*[~∼～]|\.pdf)/i.test(page))return '집회 없음';
  if(region==='seoul'){
    const text=page.replace(/<[^>]*>/g,' ').replace(/&lt;-&gt;/g,'↔').replace(/-&gt;|&rarr;|->/g,'→').replace(/&lt;/g,'(').replace(/&gt;/g,')').replace(/\s+/g,' ');
    if(!text.includes(date.slice(2).replaceAll('-','')))throw Error('date');
    const start=text.search(/집회\s*일시/);
    if(start<0)throw Error('attachment');
    return normalize(text.slice(start).split(/이전글|다음글|열람하신/)[0]);
  }
  let url='';
  if(region==='gw')url=`${gw}/FileDownloadBoard?p_nm=mb&f_no=1&groupNo=11026&boardNo=${id}`;
  if(region==='gb')url=`${gb}/bbs/FileDown.do?bbsId=8&sid=gbpolice&wr_id=${id}&num=1`;
  if(region==='north'){
    const m=page.match(/fn_downFile\('(FILE_\d+)','(\d+)'\)[^<]{0,80}(?:<img[^>]*>)?[^<]{0,120}\.pdf/i);
    if(m)url=`${north}/cmm/fms/FileDown.do?atchFileId=${m[1]}&fileSn=${m[2]}`;
  }
  if(region==='dg'){
    const file=page.match(/\/bbs\/FileDown\.do\?bbsId=d495f174&num=\d+&fn=\d+&fnum=\d+/)?.[0];
    if(file)url=dg+file;
  }
  if(region==='jn'){
    const file=page.match(/\/board\/download\.do\?bbsBid=\d+&bbsFileSeqId=\d+(?=[^<]*<img[^>]*>[^<]*\.pdf)/i)?.[0];
    if(file)url=jn+file;
  }
  if(!url){console.warn('police missing file',region);throw Error('attachment')}
  const bytes=await download(url);
  if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-'){console.warn('police invalid file',region,bytes.length);throw Error('attachment')}
  const {text}=await extractText(bytes,{mergePages:true}).catch(e=>{console.warn('police pdf',region,e.name,String(e.message).slice(0,85));throw Error('attachment')});
  const [,month,day]=date.split('-');
  const datePattern=new RegExp(`(?:^|\\D)0?${+month}\\s*[.월]\\s*0?${+day}(?!\\d)`);
  const heading=page.match(/<div class="subject">(.*?)<\/div>/)?.[1]||'';
  const datedPost=region==='gb'&&datePattern.test(heading)&&heading.includes(date.slice(2,4)+'년')&&page.includes(`wr_id=${id}&num=1`)&&!/\d{1,2}\s*[.월]\s*\d{1,2}\s*[.일]/.test(text);
  if(!text||text.length>12000||(!datePattern.test(text)&&!datedPost))throw Error('date');
  return normalize(text);
}
