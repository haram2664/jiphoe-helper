import { Pass } from "./Support";
import { useTabField } from "./workspace";
import { scoped } from "./community";
import { useState } from "react";
import { UserRound, ChevronRight, Flame } from "lucide-react";
import { profile, categories, type Community } from "./community";
export function Avatar() {
  return (
    <span className="avatar">
      <UserRound size={21} />
    </span>
  );
}
export function Profile({
  open,
  change,
  joined,
  saved,
  data,
}: {
  open: (id: number) => void;
  change: (n: number) => void;
  joined: number;
  saved: number;
  data: Community;
}) {
  const [v, set] = useTabField("profileDraft", profile()),
    [custom, customize] = useTabField("profileInterest", ""),
    [edit, mode] = useTabField("profileEdit", false),
    [error, err] = useState("");
  const entries = data.entries.filter((x) => x.mine);
  if (edit)
    return (
      <form
        className="editor"
        onSubmit={(e) => {
          e.preventDefault();
          if (!v.nick.trim()) return err("닉네임을 입력해 주세요.");
          try {
            localStorage.setItem(
              scoped("personal"),
              JSON.stringify({
                ...v,
                nick: v.nick.trim(),
                interests: [
                  ...new Set([...v.interests, custom.trim()].filter(Boolean)),
                ],
              }),
            );
            set(profile());
            customize("");
            mode(false);
          } catch {
            err("저장 공간이 부족해요.");
          }
        }}
      >
        <h2>프로필 편집</h2>
        <label>
          닉네임 *
          <input
            required
            maxLength={20}
            value={v.nick}
            onChange={(e) => set({ ...v, nick: e.target.value })}
          />
        </label>
        <label>
          한 줄 소개
          <input
            maxLength={100}
            placeholder="나를 소개해 주세요"
            value={v.bio}
            onChange={(e) => set({ ...v, bio: e.target.value })}
          />
        </label>
        <h3>관심 분야</h3>
        <div className="choices">
          {[...new Set([...categories.slice(0, 5), ...v.interests])].map(
            (x) => (
              <button
                key={x}
                type="button"
                aria-pressed={v.interests.includes(x)}
                onClick={() =>
                  set({
                    ...v,
                    interests: v.interests.includes(x)
                      ? v.interests.filter((i) => i !== x)
                      : [...v.interests, x],
                  })
                }
              >
                {x}
              </button>
            ),
          )}
        </div>
        <label>
          관심 분야 직접입력
          <input
            maxLength={24}
            value={custom}
            onChange={(e) => customize(e.target.value)}
            placeholder="예: 교육"
          />
        </label>
        <div className="tools">
          <button
            type="button"
            onClick={() => {
              if (custom.trim()) {
                set({
                  ...v,
                  interests: [...new Set([...v.interests, custom.trim()])],
                });
                customize("");
              }
            }}
          >
            관심 분야 추가
          </button>
        </div>
        <p>이 브라우저에 저장해요. 이후 파티에 가입할 때 닉네임만 공유해요.</p>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              set(profile());
              mode(false);
            }}
          >
            취소
          </button>
          <button className="btn primary">프로필 저장</button>
        </div>
      </form>
    );
  return (
    <div className="editor">
      <h2>내 프로필</h2>
      <div className="identity">
        <Avatar />
        <div>
          <h3>{v.nick}</h3>
          <span className="warm">
            <Flame size={17} fill="currentColor" />
            촛불 {joined}개
          </span>
        </div>
        <button className="btn" onClick={() => mode(true)}>
          프로필 편집
        </button>
      </div>
      <Pass />
      {v.bio && <p>{v.bio}</p>}
      <div className="tags">
        {v.interests.map((x) => (
          <span key={x}>#{x}</span>
        ))}
      </div>
      <div className="choices">
        <button onClick={() => change(1)}>참여 집회 {joined}</button>
        <button onClick={() => change(2)}>저장한 집회 {saved}</button>
      </div>
      <h3>주최한 집회 {entries.length}</h3>
      {entries.map((x) => (
        <button className="notice" key={x.id} onClick={() => open(x.id)}>
          {x.data.title}
          <ChevronRight />
        </button>
      ))}
      {!entries.length && <p>아직 주최한 집회가 없어요.</p>}
      <button className="btn primary" onClick={() => open(23)}>
        집회 만들기
      </button>
      <h3>내 파티 {data.parties.length}</h3>
      {data.parties.map((x) => (
        <button className="notice" key={x.id} onClick={() => open(24)}>
          {x.name} · {x.members.length}명<ChevronRight />
        </button>
      ))}
      <button className="btn" onClick={() => open(24)}>
        파티 관리 · 초대 코드 입력
      </button>
    </div>
  );
}
