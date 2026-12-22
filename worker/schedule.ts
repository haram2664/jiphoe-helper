// 신청과 같은 SQL에서 충돌을 확인한다. 종료와 다음 시작이 같으면 허용한다.
// ?1 집회, ?2 계정, ?3 시작, ?4 종료 (한국 시각)
export const shiftConflict = `SELECT 1 FROM shifts s JOIN public_rallies r ON r.id=s.event-100
  WHERE s.person=?2 AND s.event<>?1
  AND json_extract(r.data,'$.end')>?3
  AND datetime(json_extract(r.data,'$.start'), '+'||(s.slot*json_extract(r.data,'$.interval'))||' minutes')<datetime(?4)
  AND datetime(json_extract(r.data,'$.start'), '+'||((s.slot+1)*json_extract(r.data,'$.interval'))||' minutes')>datetime(?3)`;

export const anyConflict = `${shiftConflict} UNION ALL
  SELECT 1 FROM attendance a JOIN public_rallies r ON r.id=a.event-100
  WHERE a.ticket=?2 AND a.event<>?1
  AND json_extract(r.data,'$.mode') NOT IN ('개인 집회','1인 시위')
  AND json_extract(r.data,'$.start')<?4 AND json_extract(r.data,'$.end')>?3`;

export const overlapMessage = '이미 신청한 다른 집회와 시간이 겹쳐요. 내 일정에서 신청 시간을 확인해 주세요.';
