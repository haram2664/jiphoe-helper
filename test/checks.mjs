export const uiOnAll = true;
export const pages = ["/"];
export const expectedStatuses = [];
export async function api({ call, assert }) {
  const counts = await call("/api/attendance");
  assert(
    counts.status === 200 &&
      counts.body.every((x) => x.event > 100 && x.total > 0),
    "실제 참여 내역만 집계",
  );
  const old = await call("/api/reports/0");
  assert(old.status === 200 && old.body.length === 0, "예시 집회 제보 숨김");
  const feed = await call("/api/community", {
    headers: { Authorization: `Bearer ${crypto.randomUUID()}` },
  });
  assert(
    feed.status === 200 &&
      feed.body.entries.every((x) => x.id > 100 && !x.mine),
    "신규 방문자에게 실제 집회만 표시",
  );
  assert(
    feed.body.parties.length === 0,
    "신규 방문자에게 다른 파티의 모임 정보 비공개",
  );
  return 4;
}
