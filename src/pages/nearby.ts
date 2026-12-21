import {useEffect,useState} from 'react'
import {parsePin,type Point} from '../fields'
import type {Rally} from './events'

// Approximate locations for the twelve example meeting points only.
const samples:Point[]=[[37.5713,126.9771],[37.5656,126.978],[37.5222,126.9237],[37.5699,126.899],[37.4986,127.028],[37.5804,127.0026],[37.5271,126.9328],[37.5552,126.9367],[37.5663,126.9779],[37.5473,127.0474],[37.5115,127.073],[37.5662,126.982]]
export function meters(rally:Rally,origin:Point|null){
 const target=rally.custom?parsePin(rally.custom.pin):samples[rally.id]
 if(!origin||!target)return Infinity
 const rad=Math.PI/180
 const a=Math.sin((target[0]-origin[0])*rad/2)**2+Math.cos(target[0]*rad)*Math.cos(origin[0]*rad)*Math.sin((target[1]-origin[1])*rad/2)**2
 return 12742000*Math.asin(Math.min(1,Math.sqrt(a)))
}
export function distanceText(d:number){return !Number.isFinite(d)?'위치 미등록':d<10?'10m 이내':d<995?`${Math.round(d/10)*10}m`:`${(d/1000).toFixed(1)}km`}

export function useNearby(active:boolean){
 const [point,set]=useState<Point|null>(null),[error,fail]=useState(''),[attempt,retry]=useState(0)
 useEffect(()=>{
  set(null);fail('');if(!active)return
  if(!navigator.geolocation||!window.isSecureContext){fail('현재 브라우저에서는 위치를 확인할 수 없어요.');return}
  let watch:number|undefined,revision=0
  function stop(){revision++;if(watch!==undefined)navigator.geolocation.clearWatch(watch);watch=undefined}
  function start(){
    stop();set(null);fail('');if(document.hidden)return
    const version=revision
    try{watch=navigator.geolocation.watchPosition(({coords})=>{
      if(version!==revision)return
      set([coords.latitude,coords.longitude]);fail('')
    },err=>{
      if(version!==revision)return
      set(null);fail(err.code===1?'사이트와 기기 설정에서 위치 접근을 허용해 주세요.':'위치를 확인할 수 없어요. 기기의 위치 서비스를 확인해 주세요.')
    },{enableHighAccuracy:true,maximumAge:0,timeout:15000})}catch{fail('브라우저에서 위치 접근을 허용해 주세요.')}
  }
  start();document.addEventListener('visibilitychange',start)
  return ()=>{stop();document.removeEventListener('visibilitychange',start)}
 },[active,attempt])
 return {point,error,retry:()=>retry(n=>n+1)}
}
