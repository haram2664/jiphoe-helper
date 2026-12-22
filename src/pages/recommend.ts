import type { Community, Draft } from './community';

const generic = new Set(['집회','평화','시위','모임','참여','참가','주최','요구','촉구','위한','위해','대한','함께','합니다','합니다만','반대','찬성','개최','안내','우리','시민','여러분']);
const normalize = (text:string) => text.normalize('NFKC').toLowerCase().trim();

// 단어와 두 글자 조각을 함께 비교해 조사와 띄어쓰기 차이를 줄인다.
function terms(d:Draft){
  const weights=new Map<string,number>();
  function add(term:string,weight:number){weights.set(term,Math.max(weight,weights.get(term)??0))}
  function scan(text:string,weight:number){
    for(const raw of normalize(text||'').match(/[가-힣a-z0-9]{2,}/g)??[]){
      const word=raw.length>2?raw.replace(/(?:에서|으로|에게|까지|의|을|를|은|는|이|가|에)$/,''):raw;
      if(word.length<2||generic.has(word)||/^\d+$/.test(word))continue;
      add(word,weight);
      if(/^[가-힣]+$/.test(word))for(let i=1;i<word.length;i++)add(word.slice(i-1,i+1),weight*.55);
    }
  }
  scan(d.title,3);scan(d.tags,2.5);scan(d.goal,1);
  const length=Math.hypot(...weights.values())||1;
  for(const [term,w] of weights)weights.set(term,w/length);
  return weights;
}

export function hostedMatches(entries:Community['entries']){
  const result=new Map<number,{bonus:number;reason:string}>();
  const owned=entries.filter(e=>e.mine);
  if(!owned.length)return result;
  const categories=new Map<string,number>();
  const index=new Map<string,Map<number,number>>();
  for(const e of owned){
    const cat=normalize(e.data.cat);
    categories.set(cat,(categories.get(cat)??0)+1);
    for(const [term,w] of terms(e.data)){
      const matches=index.get(term)??new Map<number,number>();
      matches.set(e.id,w);index.set(term,matches);
    }
  }
  for(const e of entries){
    if(e.mine)continue;
    const freq=categories.get(normalize(e.data.cat))??0;
    const similarity=new Map<number,number>();
    let best=0;
    for(const [term,w] of terms(e.data)){
      const matches=index.get(term);
      if(!matches)continue;
      for(const [id,value] of matches){
        const total=(similarity.get(id)??0)+w*value;
        similarity.set(id,total);best=Math.max(best,total);
      }
    }
    const related=best>=.18;
    if(freq||related)result.set(e.id,{
      bonus:(freq?26+Math.min(8,3*Math.log2(freq)):0)+(related?12+44*best:0),
      reason:related?'내가 연 집회와 비슷한 주제':'내가 주최한 분야',
    });
  }
  return result;
}
