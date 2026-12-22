import { Pass } from "./Support";
import { SocialAccounts } from "./SocialAccounts";
import { useTabField } from "./workspace";
import { request, scoped, displayName } from "./community";
import {resizeCover} from './Cover';
import { useState } from "react";
import { UserRound, ChevronRight, LogOut } from "lucide-react";
import { profile, categories, type Community } from "./community";
export function Avatar({revision,preview}:{revision?:string;preview?:string}) {
  const src=preview??(revision?`/api/community/avatar/${revision}`:'');
  return (
    <span className="avatar">
      {src?<img src={src} alt="프로필 사진"/>:<UserRound size={21} />}
    </span>
  );
}
export function Profile({
  load,
  open,
  change,
  joined,
  saved,
  data,
}: {
  load:()=>Promise<void>;
  open: (id: number) => void;
  change: (n: number) => void;
  joined: number;
  saved: number;
  data: Community;
}) {
  const current=()=>({...profile(),nick:displayName(data),photo:''});
  const [photo,choose]=useState<string>();
  const [busy,wait]=useState(false);
  const [v, set] = useTabField("profileDraft", current()),
    [custom, customize] = useTabField("profileInterest", ""),
    [edit, mode] = useTabField("profileEdit", false),
    [error, err] = useState("");
  const entries = data.entries.filter((x) => x.mine);
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  async function logout() {
    setLeaving(true);
    setLogoutError("");
    try {
      await request("/account/logout", {});
      location.reload();
    } catch {
      setLogoutError("로그아웃하지 못했어요. 다시 시도해 주세요.");
      setLeaving(false);
    }
  }
  if (edit)
    return (
      <form
        className="editor"
        onSubmit={async (e) => {
          e.preventDefault();
          if(busy)return;
          if (!v.nick.trim()) return err("닉네임을 입력해 주세요.");
          wait(true);
          try {
            const nick=v.nick.trim()===data.accountProfile?.socialName?'':v.nick.trim();
            await request('/profile',{nickname:nick,photo});
            localStorage.setItem(
              scoped("personal"),
              JSON.stringify({
                ...v,
                nick: nick||'촛불지기',photo:'',
                interests: [
                  ...new Set([...v.interests, custom.trim()].filter(Boolean)),
                ],
              }),
            );
            await load();
            choose(undefined);
            customize("");
            mode(false);
          } catch (x) {
            err(x instanceof DOMException?'저장 공간이 부족해요.':(x as Error).message);
          } finally {wait(false)}
        }}
      >
        <h2>프로필 편집</h2>
        <div className="identity avatar-edit">
          <Avatar revision={data.accountProfile?.revision} preview={photo}/>
          <label className="btn">사진 선택<input type="file" aria-label="프로필 사진 선택" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={async e=>{
            const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;
            wait(true);err('');try{choose(await resizeCover(file,288))}catch(x){err((x as Error).message)}finally{wait(false)}
          }}/></label>
          {!!(photo??data.accountProfile?.revision)&&<button className="btn" type="button" disabled={busy} onClick={()=>choose('')}>사진 삭제</button>}
        </div>
        <p className="note">JPG, PNG, WebP · 최대 10MB · 사진은 나만 볼 수 있어요.</p>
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
        {data.accountProfile?.socialName&&<button type="button" className="btn" onClick={()=>set({...v,nick:data.accountProfile!.socialName})}>소셜 이름 사용 · {data.accountProfile.socialName}</button>}
        <p>사진과 닉네임은 계정에, 소개와 관심 분야는 이 브라우저에 저장해요. 소셜 이름은 자동으로 공개하지 않아요.</p>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              set(current());choose(undefined);err('');
              mode(false);
            }}
          >
            취소
          </button>
          <button disabled={busy} className="btn primary">{busy?'처리 중…':'프로필 저장'}</button>
        </div>
      </form>
    );
  return (
    <div className="editor">
      <h2>내 프로필</h2>
      <div className="identity">
        <Avatar revision={data.accountProfile?.revision}/>
        <div>
          <h3>{displayName(data)}</h3>
        </div>
        <button className="btn" onClick={() => {set(current());mode(true)}}>
          프로필 편집
        </button>
      </div>
      {v.bio && <p>{v.bio}</p>}
      <div className="tags">
        {v.interests.map((x) => (
          <span key={x}>#{x}</span>
        ))}
      </div>
      <SocialAccounts loggedIn />
      <Pass />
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
      <div className="actions">
        <button className="btn" type="button" disabled={leaving} onClick={logout}>
          <LogOut size={17} aria-hidden="true" />
          {leaving ? "로그아웃 중…" : "로그아웃"}
        </button>
      </div>
      {logoutError && <p role="alert">{logoutError}</p>}
    </div>
  );
}
