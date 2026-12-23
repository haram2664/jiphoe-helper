import {useEffect,useMemo,useRef,useState} from 'react';
import {ChevronRight, LocateFixed, MapPin, Search, X} from 'lucide-react';
import type {Map as LeafMap} from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {parsePin,kst,type Point} from '../fields';
import type {Rally} from './events';
import {lookup} from './maps';
import './rallyMap.css';

// 지역 표시는 집결 좌표로 저장하거나 거리 계산에 사용하지 않는다.
const areas:Record<string,Point>={서울:[37.566,126.978],고양:[37.658,126.832],남양주:[37.636,127.216],김천:[36.14,128.11],삼척:[37.45,129.165],제주:[33.49,126.53],부천:[37.5,126.77],시흥:[37.38,126.8],대구:[35.87,128.6],광주:[35.16,126.85],부산:[35.18,129.075],대전:[36.35,127.38],인천:[37.456,126.705],울산:[35.54,129.31],세종:[36.48,127.29]};
const regionalCenters:Record<string,Point>={...areas,
  수원:[37.26,127.03],김포:[37.62,126.72],파주:[37.76,126.78],군포:[37.36,126.94],성남:[37.42,127.13],안산:[37.32,126.83],의정부:[37.74,127.05],용인:[37.24,127.18],평택:[36.99,127.11],화성:[37.20,126.83],안양:[37.39,126.95],
  원주:[37.34,127.92],춘천:[37.88,127.73],강릉:[37.75,128.88],태백:[37.16,128.99],속초:[38.21,128.59],
  청주:[36.64,127.49],충주:[36.99,127.93],영동군:[36.18,127.78],천안:[36.82,127.11],아산:[36.79,127],
  전주:[35.82,127.15],군산:[35.97,126.74],익산:[35.95,126.96],영암:[34.8,126.7],순천:[34.95,127.49],목포:[34.81,126.39],여수:[34.76,127.66],서귀포:[33.25,126.56],
  안동:[36.57,128.73],성주군:[35.92,128.28],구미:[36.12,128.34],포항:[36.02,129.34],경주:[35.86,129.22],창원:[35.23,128.68],마산:[35.21,128.58],진주:[35.18,128.11],김해:[35.23,128.89],
  종로:[37.573,126.979],용산구:[37.532,126.99],송파구:[37.515,127.106],여의도:[37.525,126.925],강남구:[37.517,127.047],마포구:[37.567,126.902],
};
function region(place:string):Point|undefined{
  const word=place.trim().replace(/^(경기(?:도)?|경상북도|경상남도|경북|경남|강원(?:특별자치도|도)?|충청북도|충청남도|충북|충남|전라남도|전북특별자치도|전남|전북)\s+/,'');
  if(/^경기(?:도)?\s*광주/.test(place))return [37.43,127.26];
  if(/^충북\s*영동/.test(place))return regionalCenters.영동군;
  if(/^평창/.test(word))return [37.37,128.39];
  if(/^문경/.test(word))return [36.59,128.19];
  if(/^울릉/.test(word))return [37.48,130.90];
  if(/^(국회(?:의사당|\s)|여의나루)/.test(word))return regionalCenters.여의도;
  if(/^(광화문|안국역|신논현역|이화여대|신촌역|신촌\s*연세로|서대문구|영등포구|서초구|관악구)/.test(word))return areas.서울;
  if(/^(주엽역|대화역|일산동구|일산서구)/.test(word))return areas.고양;
  if(/^동성로/.test(word))return areas.대구;
  return Object.entries(regionalCenters).find(([name])=>word.startsWith(name))?.[1];
}
type Props={events:Rally[];open:(id:number)=>void;status:string;retry:()=>void};
type Marker={id:number;point:Point;area:boolean;title:string};
export function RallyMap({events,open,status,retry}:Props){
  const box=useRef<HTMLDivElement>(null),map=useRef<LeafMap|null>(null);
  const [leaf,setLeaf]=useState<typeof import('leaflet')>(),[failed,fail]=useState(false);
  const [q,search]=useState(''),[selected,select]=useState<number[]>([]),[resolved,save]=useState<Record<string,Point>>({});
  const [includePast,past]=useState(true),[pending,waiting]=useState(false);
  const today=kst();
  const ended=(e:Rally)=>(e.end||e.start.slice(0,10)+'T23:59')<today;
  const rows=events.filter(e=>(includePast||!ended(e))&&`${e.title} ${e.place}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a,b)=>Number(ended(a))-Number(ended(b))||a.start.localeCompare(b.start));
  const unresolved=JSON.stringify([...new Set(events.filter(e=>!parsePin(e.pin)).sort((a,b)=>Number(ended(a))-Number(ended(b))||a.place.localeCompare(b.place)).map(e=>e.place).filter(Boolean))]);
  useEffect(()=>{
    let active=true;
    import('leaflet').then(L=>{if(active)setLeaf(L)}).catch(()=>fail(true));
    return ()=>{active=false};
  },[]);
  useEffect(()=>{
    if(!leaf||!box.current)return;
    const m=leaf.map(box.current,{zoomControl:false,attributionControl:true}).setView([36.2,127.6],7);
    map.current=m;
    leaf.control.zoom({position:'topright'}).addTo(m);
    leaf.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,maxNativeZoom:13,attribution:'Tiles © <a href="https://www.arcgis.com/home/item.html?id=3b93337983e9436f8db950e38a8629af">Esri</a> — HERE, Garmin, OpenStreetMap contributors'}).on('tileerror',()=>fail(true)).on('tileload',()=>fail(false)).addTo(m);
    const observer=new ResizeObserver(()=>m.invalidateSize());observer.observe(box.current);
    return ()=>{observer.disconnect();m.remove();map.current=null};
  },[leaf]);
  useEffect(()=>{
    const queue:string[]=JSON.parse(unresolved),controller=new AbortController();
    const signal=controller.signal;
    async function find(){
      while(queue.length&&!signal.aborted){
        const place=queue.shift()!;
        const query=place.split(/↔|→|·|->|~/)[0].replace(/\([^)]*\)/g,'').replace(/역\s*\d+(?:번|出|$).*/, '역').replace(/\s+(앞|맞은편|내|입구|로비|북측 계단|인근|일대|정문|후문|계단|삼거리)(\s.*)?$/,'').trim();
        if(!query)continue;
        try{
          const matches=(await lookup(query,false,signal)).filter(r=>!r.approximate);
          const exact=matches.filter(r=>r.name.replace(/\s/g,'')===query.replace(/\s/g,''));
          const candidate=matches.length===1?matches[0]:exact.length===1?exact[0]:null;
          const point=candidate&&parsePin(candidate.pin);
          if(point&&!signal.aborted)save(old=>({...old,[place]:point}));
        }catch{/* 지역만 확인되면 지역 단위로 유지 */}
      }
    }
    waiting(!!queue.length);
    Promise.all([find(),find()]).then(()=>{if(!signal.aborted)waiting(false)});
    return ()=>controller.abort();
  },[unresolved]);
  const pointsKey=JSON.stringify(rows.flatMap(e=>{
    const exact=parsePin(e.pin)||resolved[e.place],point=exact||region(e.place);
    return point?[{id:e.id,point,area:!exact,title:e.title}]:[];
  }));
  const points=useMemo<Marker[]>(()=>JSON.parse(pointsKey),[pointsKey]);
  const touched=useRef(false);
  const [visible,setVisible]=useState(0);
  const lastLocations=useRef(new Map<number,string>());
  function fit(){
    if(!map.current||!leaf||!points.length)return;
    map.current.fitBounds(leaf.latLngBounds(points.map(p=>p.point)),{paddingTopLeft:[30,102],paddingBottomRight:[30,44],maxZoom:points.every(p=>p.area)?10:13,animate:false});
  }
  useEffect(()=>{
    const m=map.current;if(!leaf||!m)return;
    const moved=points.filter(p=>lastLocations.current.get(p.id)!==String(p.point));
    lastLocations.current=new Map(points.map(p=>[p.id,String(p.point)]));
    const selectedMoved=moved.find(p=>selected.includes(p.id));
    if(!touched.current || (!selected.length && moved.some(p=>!m.getBounds().contains(p.point))))fit();
    else if(selectedMoved&&!m.getBounds().contains(selectedMoved.point)){
      m.panTo(selectedMoved.point);
    }
    const layer=leaf.layerGroup().addTo(m);
    let groups:Marker[][]=[];
    function countVisible(){
      const size=m!.getSize();
      let total=0;
      for(const group of groups){
        const {x,y}=m!.latLngToContainerPoint(group[0].point);
        if(x>=0&&x<size.x&&y>=22&&y<size.y+22)total+=group.length;
      }
      setVisible(total);
    }
    function render(){
      layer.clearLayers();
      groups=[];
      for(const pin of points){
        const pixel=m!.latLngToLayerPoint(pin.point);
        const group=groups.find(g=>pixel.distanceTo(m!.latLngToLayerPoint(g[0].point))<36);
        if(group)group.push(pin);else groups.push([pin]);
      }
      for(const group of groups){
        const area=group.some(p=>p.area),n=group.length;
        const label=n>1?`${n}개 집회`:group[0].title||'집회';
        const icon=leaf!.divIcon({className:'cc-marker'+(area?' area':''),iconSize:[34,40],iconAnchor:[17,39],html:`<b>${n}</b>`});
        const marker=leaf!.marker(group[0].point,{icon,title:label,keyboard:true}).addTo(layer);
        marker.getElement()?.setAttribute('aria-label',label+(area?' 지역 중심':''));
        marker.on('click',()=>{touched.current=true;select(group.map(p=>p.id));
          if(n>1&&group.some(p=>String(p.point)!==String(group[0].point)))m!.fitBounds(leaf!.latLngBounds(group.map(p=>p.point)),{paddingTopLeft:[40,102],paddingBottomRight:[40,44],maxZoom:16});
          else m!.panTo(group[0].point);
        });
      }
      countVisible();
    }
    const touch=()=>{touched.current=true};
    const resize=()=>{if(!touched.current)fit();countVisible()};
    render();m.on('zoomend',render).on('moveend',countVisible).on('resize',resize).on('dragstart zoomstart',touch);
    return ()=>{m.off('zoomend',render).off('moveend',countVisible).off('resize',resize).off('dragstart zoomstart',touch);layer.remove()};
  },[leaf,points]);
  const byId=new Map(points.map(p=>[p.id,p]));
  const selectedLocations=new Set(selected.map(id=>byId.get(id)).filter(Boolean).map(p=>String(p!.point)));
  const chosen=selected.length?rows.filter(e=>selectedLocations.has(String(byId.get(e.id)?.point))):[];
  const reset=()=>{select([]);touched.current=false};
  return <section className="atlas">
    <div className="atlas-top"><h1>집회 지도</h1><label><input type="checkbox" checked={includePast} onChange={e=>{reset();past(e.target.checked)}}/> 종료된 집회 포함</label></div>
    <div className="atlas-grid">
      <div className="atlas-view">
        <div className="atlas-canvas" aria-label="집회 위치 지도" ref={box}/>
        <button className="atlas-fit" onClick={()=>{fit();reset()}}><LocateFixed size={16}/>전체 위치<span className="atlas-total">화면에 {visible} / {rows.length}건</span></button>
        {failed&&<p role="status">지도를 불러오지 못했어요. 목록에서 장소를 확인해 주세요.</p>}
      </div>
      <div className="atlas-side">
        <label className="atlas-query"><Search size={18}/><input type="search" aria-label="지도에서 집회명 또는 장소 검색" placeholder="집회명, 장소 검색…" value={q} onChange={e=>{reset();search(e.target.value)}}/></label>
        <div className="atlas-heading"><strong>{chosen.length?'선택한 위치':'전체 일정'} {(chosen.length||rows.length)}건</strong>{chosen.length>0&&<button onClick={()=>{reset();fit()}}>전체 보기<X size={15}/></button>}</div>
        <p className="atlas-legend" role="status">장소 {points.filter(p=>!p.area).length}건 · 지역 중심 {points.filter(p=>p.area).length}건 · 위치 미확인 {rows.length-points.length}건<br/>핀 숫자는 집회 수예요. 회색 핀은 지역 중심을 포함해요.{pending?' 장소 검색 중…':''}</p>
        <div className="atlas-scroll" key={selected.join(',')+':'+q}>
          {status==='error'?<button onClick={retry}>목록 다시 불러오기</button>:status==='loading'?<p>집회를 불러오는 중…</p>:!rows.length?<p role="status">표시할 집회가 없어요.</p>:null}
          {(chosen.length?chosen:rows).map(e=>{
            const pin=byId.get(e.id);
            return <div key={e.id} className="atlas-row">
              <button className="atlas-detail" onClick={()=>open(e.id)}><strong>{e.title}<ChevronRight size={17}/></strong><span>{ended(e)?'종료 · ':''}{e.end?e.date:e.date+'종료 미정'}</span></button>
              <button className="atlas-place" disabled={!pin} onClick={()=>{if(!pin)return;touched.current=true;select([e.id]);map.current?.setView(pin.point,pin.area?11:16);box.current?.scrollIntoView({block:'nearest'})}}><MapPin size={15}/>{e.place}{!pin?' · 위치 미확인':pin.area?' · 지역 중심':!e.pin?' · 인근':''}</button>
            </div>
          })}
        </div>
      </div>
    </div>
  </section>;
}
