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
function region(place:string){
  const word=place.replace(/^(경기|경북|경남|강원|충북|충남|전남|전북)\s+/,'');
  return Object.entries(areas).find(([name])=>word.startsWith(name))?.[1];
}
type Props={events:Rally[];open:(id:number)=>void;status:string;retry:()=>void};
type Marker={id:number;point:Point;area:boolean};
export function RallyMap({events,open,status,retry}:Props){
  const box=useRef<HTMLDivElement>(null),map=useRef<LeafMap|null>(null);
  const [leaf,setLeaf]=useState<typeof import('leaflet')>(),[failed,fail]=useState(false);
  const [q,search]=useState(''),[selected,select]=useState<number[]>([]),[resolved,save]=useState<Record<string,Point>>({});
  const [includePast,past]=useState(false),[pending,waiting]=useState(false);
  const today=kst();
  const rows=events.filter(e=>(includePast||(e.end||e.start.slice(0,10)+'T23:59')>=today)&&`${e.title} ${e.place}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a,b)=>a.start.localeCompare(b.start));
  const unresolved=JSON.stringify([...new Set(events.filter(e=>!parsePin(e.pin)).map(e=>e.place).filter(Boolean))].sort());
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
    leaf.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,maxNativeZoom:17,attribution:'Tiles © <a href="https://www.arcgis.com/home/item.html?id=3b93337983e9436f8db950e38a8629af">Esri</a> — HERE, Garmin, OpenStreetMap contributors'}).on('tileerror',()=>fail(true)).on('tileload',()=>fail(false)).addTo(m);
    const observer=new ResizeObserver(()=>m.invalidateSize());observer.observe(box.current);
    return ()=>{observer.disconnect();m.remove();map.current=null};
  },[leaf]);
  useEffect(()=>{
    const queue:string[]=JSON.parse(unresolved),controller=new AbortController();
    const signal=controller.signal;
    async function find(){
      while(queue.length&&!signal.aborted){
        const place=queue.shift()!;
        const query=place.split(/↔|→|·|->/)[0].replace(/\([^)]*\)/g,'').replace(/\s*(앞|맞은편|내|입구|로비|북측 계단)( 등)?\s*$/,'').trim();
        try{
          const matches=(await lookup(query,false,signal)).filter(r=>!r.approximate);
          const point=matches.length===1&&parsePin(matches[0].pin);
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
    return point?[{id:e.id,point,area:!exact}]:[];
  }));
  const points=useMemo<Marker[]>(()=>JSON.parse(pointsKey),[pointsKey]);
  const touched=useRef(false);
  function fit(){
    if(!map.current||!leaf||!points.length)return;
    map.current.fitBounds(leaf.latLngBounds(points.map(p=>p.point)),{padding:[40,45],maxZoom:points.every(p=>p.area)?10:15,animate:false});
  }
  useEffect(()=>{
    const m=map.current;if(!leaf||!m)return;
    if(!touched.current)fit();
    const layer=leaf.layerGroup().addTo(m);
    function render(){
      layer.clearLayers();
      const groups:Marker[][]=[];
      for(const pin of points){
        const pixel=m!.latLngToLayerPoint(pin.point);
        const group=groups.find(g=>pixel.distanceTo(m!.latLngToLayerPoint(g[0].point))<36);
        if(group)group.push(pin);else groups.push([pin]);
      }
      for(const group of groups){
        const area=group.every(p=>p.area),n=group.length;
        const label=n>1?`${n}개 집회`:rows.find(e=>e.id===group[0].id)?.title||'집회';
        const icon=leaf!.divIcon({className:'cc-marker'+(area?' area':''),iconSize:[34,40],iconAnchor:[17,39],html:`<b>${n>1?n:'<i></i>'}</b>`});
        const marker=leaf!.marker(group[0].point,{icon,title:label,keyboard:true}).addTo(layer);
        marker.getElement()?.setAttribute('aria-label',label+(area?' 지역 중심':''));
        marker.on('click',()=>{touched.current=true;select(group.map(p=>p.id));
          if(n>1&&group.some(p=>String(p.point)!==String(group[0].point)))m!.fitBounds(leaf!.latLngBounds(group.map(p=>p.point)),{padding:[55,60],maxZoom:16});
          else m!.panTo(group[0].point);
        });
      }
    }
    const touch=()=>{touched.current=true};
    render();m.on('zoomend',render).on('dragstart zoomstart',touch);
    return ()=>{m.off('zoomend',render).off('dragstart zoomstart',touch);layer.remove()};
  },[leaf,points]);
  const chosen=rows.filter(e=>selected.includes(e.id));
  const reset=()=>{select([]);touched.current=false};
  return <section className="atlas">
    <div className="atlas-top"><h1>집회 지도</h1><label><input type="checkbox" checked={includePast} onChange={e=>{reset();past(e.target.checked)}}/> 종료된 집회 포함</label></div>
    <div className="atlas-grid">
      <div className="atlas-view">
        <div className="atlas-canvas" aria-label="집회 위치 지도" ref={box}/>
        <button className="atlas-fit" onClick={()=>{reset();fit()}}><LocateFixed size={16}/>전체 위치</button>
        {failed&&<p role="status">지도를 불러오지 못했어요. 목록에서 장소를 확인해 주세요.</p>}
      </div>
      <div className="atlas-side">
        <label className="atlas-query"><Search size={18}/><input type="search" aria-label="지도에서 집회명 또는 장소 검색" placeholder="집회명, 장소 검색…" value={q} onChange={e=>{reset();search(e.target.value)}}/></label>
        <div className="atlas-heading"><strong>{chosen.length?'선택한 위치':'전체 일정'} {(chosen.length||rows.length)}건</strong>{chosen.length>0&&<button onClick={()=>{reset();fit()}}>전체 보기<X size={15}/></button>}</div>
        <p className="atlas-legend">{pending?'장소 검색 중… · ':''}파란 핀은 장소, 회색 핀은 지역 중심이에요.</p>
        <div className="atlas-scroll" key={selected.join(',')+':'+q}>
          {status==='error'?<button onClick={retry}>목록 다시 불러오기</button>:status==='loading'?<p>집회를 불러오는 중…</p>:!rows.length?<p role="status">표시할 집회가 없어요.</p>:null}
          {(chosen.length?chosen:rows).map(e=>{
            const pin=points.find(p=>p.id===e.id);
            return <div key={e.id} className="atlas-row">
              <button className="atlas-detail" onClick={()=>open(e.id)}><strong>{e.title}<ChevronRight size={17}/></strong><span>{e.end?e.date:e.date+'종료 미정'}</span></button>
              <button className="atlas-place" disabled={!pin} onClick={()=>{if(!pin)return;touched.current=true;select([e.id]);map.current?.setView(pin.point,pin.area?11:16);box.current?.scrollIntoView({block:'nearest'})}}><MapPin size={15}/>{e.place}{!pin?' · 위치 미확인':pin.area?' · 지역 중심':!e.pin?' · 인근':''}</button>
            </div>
          })}
        </div>
      </div>
    </div>
  </section>;
}
