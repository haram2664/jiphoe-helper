import { useState } from "react";
import { UserRound, ChevronRight, Flame, Camera } from "lucide-react";
import { profile, categories, type Community } from "./community";
export function Avatar({ photo }: { photo: string }) {
  return (
    <span className="avatar">
      {photo ? <img alt="" src={photo} /> : <UserRound size={21} />}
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
  const [v, set] = useState(profile),
    [edit, mode] = useState(false),
    [error, err] = useState("");
  const entries = data.entries.filter((x) => x.mine);
  async function photo(file: File) {
    try {
      const bmp = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 240;
      const s = Math.min(bmp.width, bmp.height);
      canvas
        .getContext("2d")!
        .drawImage(
          bmp,
          (bmp.width - s) / 2,
          (bmp.height - s) / 2,
          s,
          s,
          0,
          0,
          240,
          240,
        );
      bmp.close();
      set((p) => ({ ...p, photo: canvas.toDataURL("image/jpeg", 0.85) }));
      err("");
    } catch {
      err("사진을 열 수 없어요. 다른 사진을 선택해 주세요.");
    }
  }
  if (edit)
    return (
      <form
        className="editor"
        onSubmit={(e) => {
          e.preventDefault();
          if (!v.nick.trim()) return err("닉네임을 입력해 주세요.");
          try {
            localStorage.setItem(
              "personal",
              JSON.stringify({ ...v, nick: v.nick.trim() }),
            );
            mode(false);
          } catch {
            err("저장 공간이 부족해요.");
          }
        }}
      >
        <h2>프로필 편집</h2>
        <div className="identity">
          <Avatar photo={v.photo} />
          <label className="btn">
            <Camera size={17} /> 사진 선택
            <input
              type="file"
              className="sr-only"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void photo(f);
              }}
            />
          </label>
          {v.photo && (
            <button type="button" onClick={() => set({ ...v, photo: "" })}>
              삭제
            </button>
          )}
        </div>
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
          {categories.map((x) => (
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
          ))}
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
        <Avatar photo={v.photo} />
        <div>
          <h3>{v.nick}</h3>
          <span className="warm">
            <Flame size={17} fill="currentColor" />
            {(36.5 + joined * 0.5).toFixed(1)}°C
          </span>
        </div>
        <button className="btn" onClick={() => mode(true)}>
          프로필 편집
        </button>
      </div>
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
