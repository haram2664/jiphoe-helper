import type { Draft } from '../fields';

export function scheduleTopics(d: Draft, police = false, aiTopics?:string[]): string[] {
  if (!police && d.cat.replace(/\s/g, '') !== '공개일정') return [];
  const topics = new Set<string>();
  if(aiTopics) return aiTopics.length ? aiTopics : ['주제 미공개'];
  const text = `${d.title} ${d.goal} ${d.notice || ''} ${d.call || ''} ${d.response || ''}`;
  // 장소명(경기장·기업 본사·선관위 등)만으로 집회 목적을 추정하지 않는다.
  if (/정당|당원협의회|법안|법\s*(저지|폐지|개정|제정)|탄핵|선거개혁|선거법|정권|국정|대통령|정치개혁/.test(text) || /(?:→|행진)\s*.*당사/.test(`${d.title} ${d.route}`)) topics.add('정치');
  if (/노동조합|노조|노동자|근로자|임금|파업|해고|고용보장|산재|노동권/.test(text)) topics.add('노동');
  if (/기후위기|기후변화|환경보호|환경오염|탄소중립|생태계|녹지 보전|환경운동/.test(text)) topics.add('환경');
  if (/주주총회|소액주주|경영진|불매운동|기업 규제|기업 지배구조/.test(text)) topics.add('기업');
  if (/스포츠|축구협회|야구협회|체육회|선수 인권|구단주|서포터즈/.test(text)) topics.add('스포츠');
  if (/대학생|학생총회|총학생회|청년|학생회|청소년/.test(d.title)) topics.add('청년·학생');
  if (/강연|강좌|포럼|콘서트|추모식|추모제|문화제/.test(d.title)) topics.add('강연·문화');
  if (/행진|→|↔/.test(`${d.title} ${d.route}`)) topics.add('행진');
  if (!topics.size) topics.add('주제 미공개');
  return [...topics];
}
