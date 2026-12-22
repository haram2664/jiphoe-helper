import { useEffect, useState } from "react";
import { request } from "./community";
import "./social.css";

const names = { kakao: "카카오", google: "구글", naver: "네이버", x: "X", facebook: "페이스북" };
type Provider = {
  name: keyof typeof names;
  ready: boolean;
  linked: boolean;
  onlyLogin: boolean;
};
const notices = new Map(
  Object.entries({
    expired:
      "인증 시간이 지났거나 로그인 상태가 바뀌었어요. 다시 시작해 주세요.",
    cancel: "인증을 취소했어요.",
    secret: "카카오가 candlecollect의 로그인 설정을 거절했어요. 운영자가 카카오 로그인용 시크릿을 확인해야 해요. (KOE010)",
    client: "카카오에 등록된 앱 정보가 일치하지 않아요. 운영자가 REST API 키를 확인해야 해요. (KOE101)",
    request: "로그인 서비스가 승인 요청을 거절했어요. 로그인을 처음부터 다시 시도해 주세요.",
    denied:
      "로그인 권한이 승인되지 않았어요. 동의 여부와 서비스의 테스트 사용자 등록을 확인해 주세요.",
    config:
      "로그인 서비스가 candlecollect의 앱 등록 정보를 거절했어요. 운영자가 클라이언트 ID와 시크릿을 확인해야 해요.",
    browser:
      "로그인을 시작한 브라우저를 확인하지 못했어요. 같은 브라우저에서 쿠키를 허용한 뒤 다시 시도해 주세요.",
    grant:
      "로그인 승인 코드가 만료됐거나 등록한 복귀 주소가 달라요. 처음부터 다시 시도해 주세요.",
    failed: "인증을 마치지 못했어요. 다시 시도해 주세요.",
    linked: "소셜 계정을 연결했어요.",
    taken: "이미 연결된 계정이에요. 기존 연결을 먼저 확인해 주세요.",
    token:
      "로그인 승인 정보를 확인하지 못했어요. 다시 시도해도 같다면 운영자에게 로그인 설정 확인을 요청해 주세요.",
    profile: "인증한 계정 정보를 불러오지 못했어요. 다시 로그인해 주세요.",
    signed: "로그인했어요.",
  }),
);
export function SocialAccounts({ loggedIn }: { loggedIn: boolean }) {
  const [list, setList] = useState<Provider[]>([]),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState("");
  const [message, say] = useState(() => {
    const params = new URLSearchParams(location.search),
      status = params.get("social") || "";
    const provider = Object.entries(names).find(
      ([key]) => key === params.get("provider"),
    )?.[1];
    if ((status === "signed" || status === "linked") && !loggedIn)
      return "로그인이 유지되지 않았어요. 같은 브라우저에서 쿠키를 허용하고 다시 시도해 주세요.";
    const text = notices.get(status);
    return text && provider ? `${provider} · ${text}` : text || "";
  });
  useEffect(() => {
    let active = true;
    if (new URLSearchParams(location.search).has("social"))
      history.replaceState(history.state, "", location.pathname);
    request<Provider[]>("/account/social")
      .then((data) => {
        if (active) setList(data);
      })
      .catch(() => {
        if (active)
          say("연결 상태를 불러오지 못했어요. 계정 창을 다시 열어 주세요.");
      });
    return () => {
      active = false;
    };
  }, [loggedIn]);
  async function choose(p: Provider) {
    if (p.linked && confirm !== p.name) {
      setConfirm(p.name);
      say("연결을 해제하면 이 소셜 계정으로 로그인할 수 없어요.");
      return;
    }
    if (
      !p.linked &&
      (!p.ready || !["https://candlecollect.baze.cloud","https://bog.baze.cloud"].includes(location.origin))
    ) {
      say(
        !p.ready
          ? `${names[p.name]} 로그인은 준비 중이에요. ${loggedIn ? "연결이 열리면 여기에서 추가할 수 있어요." : "지금은 candlecollect 아이디로 로그인해 주세요."}`
          : "소셜 로그인은 공개 사이트에서 이용해 주세요.",
      );
      return;
    }
    setBusy(true);
    try {
      const result = await request<{ url?: string }>(
        `/account/social/${p.name}/${p.linked ? "unlink" : loggedIn ? "link" : "login"}`,
        {},
      );
      if (result.url) {
        location.assign(result.url);
        return;
      }
      setList(await request<Provider[]>("/account/social"));
      say(`${names[p.name]} 연결을 해제했어요.`);
      setConfirm("");
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="cc-social">
      <h3>{loggedIn ? "소셜 계정 연결" : "소셜 로그인"}</h3>
      {message && <p role="status">{message}</p>}
      <p className="note">
        {loggedIn
          ? "현재 candlecollect 계정에 연결하면 다음부터 같은 참여 기록으로 로그인할 수 있어요."
          : "처음 이용하면 새 candlecollect 계정이 만들어져요. 기존 기록을 유지하려면 먼저 아이디로 로그인하고 계정 관리에서 연결해 주세요."}
      </p>
      {list.map((p) => (
        <button
          key={p.name}
          type="button"
          disabled={busy || p.onlyLogin || (!p.ready && !p.linked)}
          className={"provider " + p.name}
          onClick={() => choose(p)}
        >
          <span aria-hidden="true">
            {p.name === "kakao" ? (
              <svg width="20" height="20" viewBox="0 0 20 20">
                <path d="M10 2a9 7 0 0 0-4 13l-1 4 5-3A9 7 0 1 0 10 2" />
              </svg>
            ) : p.name === "google" ? (
              <svg width="21" height="21" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.29-2.66l-3.57-2.76c-.98.66-2.23 1.05-3.72 1.05-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23Z"/>
                <path fill="#FBBC05" d="M5.84 14.1a6.62 6.62 0 0 1 0-4.2V7.06H2.15a11 11 0 0 0 0 9.88Z"/>
                <path fill="#EA4335" d="M12 5.37c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.57 10.57 0 0 0 12 1a11 11 0 0 0-9.85 6.06L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37Z"/>
              </svg>
            ) : p.name === 'x' ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M18.9 2H22l-7.6 8.7L23.3 22h-7l-5.5-7.2L4.5 22H1.4l8-9.1L.8 2H8l5 6.6L18.9 2ZM17.8 20h1.9L7 3.9H5L17.8 20Z"/></svg>
            ) : p.name === 'facebook' ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M14 24V14h3.4l.6-4h-4V7.4C14 6.3 14.5 5 16.4 5H18V1.6a22 22 0 0 0-3.2-.3C11.5 1.3 9.5 3.4 9.5 7v3H6v4h3.5v10Z"/></svg>
            ) : (
              "N"
            )}
          </span>
          {names[p.name]}
          {!loggedIn ? (p.name==='facebook'?'으로 로그인':'로 로그인') : ''}
          <small>
            {p.onlyLogin
              ? "연결됨 · 유일한 로그인 수단"
              : p.linked
                ? confirm === p.name
                  ? "해제하기"
                  : "연결됨 · 해제"
                : !p.ready
                  ? "준비 중"
                  : loggedIn
                    ? "연결하기"
                    : ""}
          </small>
        </button>
      ))}
      {confirm && (
        <button
          className="btn"
          onClick={() => {
            setConfirm("");
            say("");
          }}
        >
          해제 취소
        </button>
      )}
    </section>
  );
}
