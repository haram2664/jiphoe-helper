import { useContext, useEffect, useRef, useState } from "react";
import type { TossPaymentsWidgets } from "@tosspayments/tosspayments-sdk";
import { Civic } from "./Civic";
import { kst, request } from "./community";
import type { Rally } from "./events";
const won = (n: number) => n.toLocaleString("ko-KR") + "원";
type Order = {
  orderId: string;
  orderName: string;
  amount: number;
  fee: number;
  clientKey: string;
};
type Receipt = {
  id: string;
  title: string;
  amount: number;
  fee: number;
  paid: number;
  method: string;
  receipt: string;
  event: number;
};
type History = {
  mine: Receipt[];
  total: null | { amount: number; fee: number; count: number };
  amounts: number[];
};
function Cost({ amount, fee }: { amount: number; fee: number }) {
  return (
    <dl className="cost">
      <dt>후원액</dt>
      <dd>{won(amount)}</dd>
      <dt>예시 플랫폼 수수료 (3%)</dt>
      <dd>−{won(fee)}</dd>
      <dt>예상 수령액</dt>
      <dd>{won(amount - fee)}</dd>
    </dl>
  );
}
function RecordView({ r }: { r: Receipt }) {
  return (
    <div className="block">
      <strong>
        {r.title} · {won(r.amount)}
      </strong>
      <p>
        {new Date(r.paid).toLocaleString("ko-KR")} · {r.method}
      </p>
      <p>주문번호 {r.id}</p>
      {r.receipt && (
        <a href={r.receipt} target="_blank" rel="noreferrer">
          영수증 보기
        </a>
      )}
    </div>
  );
}
export function Support({ e }: { e: Rally }) {
  const { data, open } = useContext(Civic),
    [history, H] = useState<History>(),
    [order, O] = useState<Order>(),
    [amount, A] = useState(5000),
    [busy, D] = useState(false),
    [error, E] = useState(""),
    [retry, R] = useState(0);
  const widget = useRef<TossPaymentsWidgets | null>(null),
    [ready, Y] = useState(false);
  useEffect(() => {
    if (!data.login) return;
    let current = true;
    request<History>("/support", { action: "history", event: e.id })
      .then((h) => {
        if (current) H(h);
      })
      .catch((err) => E(err.message));
    return () => {
      current = false;
    };
  }, [data.login, e.id, retry]);
  useEffect(() => {
    if (!order) return;
    let disposed = false;
    const parts: { destroy: () => Promise<void> }[] = [];
    async function mount(o: Order) {
      const { loadTossPayments, ANONYMOUS } =
        await import("@tosspayments/tosspayments-sdk");
      const toss = await loadTossPayments(o.clientKey);
      if (disposed) return;
      const w = toss.widgets({ customerKey: ANONYMOUS });
      await w.setAmount({ currency: "KRW", value: o.amount });
      if (disposed) return;
      const attach = async (p: Promise<{ destroy: () => Promise<void> }>) => {
        const x = await p;
        if (disposed) await x.destroy();
        else parts.push(x);
      };
      await Promise.all([
        attach(
          w.renderPaymentMethods({
            selector: "#support-method",
            variantKey: "DEFAULT",
          }),
        ),
        attach(
          w.renderAgreement({
            selector: "#support-agree",
            variantKey: "AGREEMENT",
          }),
        ),
      ]);
      if (!disposed) {
        widget.current = w;
        Y(true);
      }
    }
    mount(order).catch(() => {
      if (!disposed)
        E("결제창을 열지 못했어요. 금액 선택으로 돌아가 다시 시도해 주세요.");
    });
    return () => {
      disposed = true;
      widget.current = null;
      parts.forEach((x) => void x.destroy().catch(() => {}));
    };
  }, [order]);
  async function prepare() {
    D(true);
    E("");
    Y(false);
    try {
      O(
        await request<Order>("/support", {
          action: "open",
          event: e.id,
          amount,
        }),
      );
    } catch (err) {
      E((err as Error).message);
    } finally {
      D(false);
    }
  }
  async function pay() {
    if (!widget.current || !order) return;
    D(true);
    E("");
    const path = location.origin + "/?rally=" + e.id + "&support=";
    try {
      await widget.current.requestPayment({
        orderId: order.orderId,
        orderName: order.orderName,
        successUrl: path + "success",
        failUrl: path + "fail&ref=" + order.orderId,
      });
    } catch {
      E("결제가 완료되지 않았어요. 약관과 결제 수단을 확인해 주세요.");
    } finally {
      D(false);
    }
  }
  if (!data.login)
    return (
      <div className="block">
        로그인하고 테스트 후원을 체험해 보세요.
        <button className="btn" onClick={() => open(30)}>
          로그인
        </button>
      </div>
    );
  const accepting = e.support === "test" && !e.closed && e.end > kst();
  return (
    <div className="editor support">
      <h3>{e.title} 후원</h3>
      <p className="block">
        테스트 결제 · 실제 출금이나 토스뱅크 계좌 입금은 없어요. 예시 수수료는
        후원액에서 차감하며 결제사 수수료는 별도예요.
      </p>
      {history?.total && (
        <details>
          <summary>
            주최자용 · 승인 {history.total.count}건 ·{" "}
            {won(history.total.amount)}
          </summary>
          <Cost {...history.total} />
        </details>
      )}
      {!history && !error ? (
        <p role="status">후원 내역을 불러오는 중…</p>
      ) : !accepting ? (
        <p>현재 후원을 받지 않아요.</p>
      ) : order ? (
        <>
          <Cost amount={order.amount} fee={order.fee} />
          <div id="support-method" />
          <div id="support-agree" />
          {!ready && !error && <p role="status">토스 결제창을 여는 중…</p>}
          <p>
            승인 전에는 취소할 수 있어요. 테스트 결제라 실제 환불할 금액은
            없어요.
          </p>
          <div className="actions">
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                void request("/support", {
                  action: "cancel",
                  orderId: order.orderId,
                }).catch(() => {});
                O(undefined);
                E("");
              }}
            >
              취소
            </button>
            <button
              className="btn primary"
              disabled={!ready || busy}
              onClick={pay}
            >
              {won(order.amount)} 테스트 결제
            </button>
          </div>
        </>
      ) : history ? (
        <>
          <h3>후원 금액 선택</h3>
          <div className="amounts">
            {history.amounts.map((n) => (
              <button key={n} aria-pressed={n === amount} onClick={() => A(n)}>
                {won(n)}
              </button>
            ))}
          </div>
          <Cost amount={amount} fee={Math.round(amount * 0.03)} />
          <button className="btn primary" disabled={busy} onClick={prepare}>
            {busy ? "준비 중…" : "테스트 후원하기"}
          </button>
        </>
      ) : null}
      {error && (
        <p role="alert">
          {error}
          {!history && (
            <button
              onClick={() => {
                E("");
                R((n) => n + 1);
              }}
            >
              다시 시도
            </button>
          )}
        </p>
      )}
      <h3>내 후원 내역</h3>
      {history?.mine.length === 0 && <p>완료한 후원이 없어요.</p>}
      {history?.mine.map((r) => (
        <RecordView key={r.id} r={r} />
      ))}
    </div>
  );
}
export function Pass() {
  const { data, load } = useContext(Civic),
    [ready, R] = useState(false),
    [busy, D] = useState(false),
    [msg, M] = useState("연결 확인 중…");
  useEffect(() => {
    if (!data.verified)
      request<{ ready: boolean }>("/pass", { action: "status" })
        .then((x) => {
          R(x.ready);
          M(
            x.ready
              ? "휴대전화에서 PASS 인증을 진행해 주세요."
              : "휴대폰 실명 확인은 준비 중이에요. 소셜 로그인과 계정 연결에는 필요하지 않아요.",
          );
        })
        .catch(() => M("연결을 확인하지 못했어요. 프로필을 다시 열어 주세요."));
  }, [data.verified]);
  async function verify() {
    D(true);
    try {
      const options = await request<{
        identityVerificationId: string;
        storeId: string;
        channelKey: string;
      }>("/pass", { action: "start" });
      const port = await import("@portone/browser-sdk/v2");
      const r = await port.requestIdentityVerification({
        ...options,
        bypass: { inicisUnified: { directAgency: "PASS", flgFixedUser: "N" } },
        redirectUrl: location.origin + "/?pass=1",
      });
      if (!r || r.code) throw Error();
      await request("/pass", {
        action: "confirm",
        ref: options.identityVerificationId,
      });
      await load();
    } catch {
      M("인증이 완료되지 않았어요. 다시 시도해 주세요.");
    } finally {
      D(false);
    }
  }
  return (
    <div className="block">
      <strong>PASS 본인인증</strong>
      {data.verified ? (
        <p>인증 완료 · {new Date(data.verified).toLocaleDateString("ko-KR")}</p>
      ) : (
        <>
          <p role="status">{msg}</p>
          {ready && <button disabled={busy} className="btn" onClick={verify}>
            {busy ? "인증 중…" : "PASS 인증하기"}
          </button>}
        </>
      )}
    </div>
  );
}
export function Result() {
  const { load, open, data } = useContext(Civic),
    [receipt, S] = useState<Receipt>(),
    [msg, M] = useState(""),
    [error, E] = useState(""),
    [retry, R] = useState(0),
    [query] = useState(() => new URLSearchParams(location.search));
  const pass = query.has("pass"),
    id = Number(query.get("rally"));
  const rally = data.entries.find((e) => e.id === (receipt?.event ?? id));
  useEffect(() => {
    const q = Object.fromEntries(query);
    let current = true;
    async function finish() {
      try {
        if (pass) {
          if (q.code || !q.identityVerificationId)
            throw Error("본인인증이 취소됐거나 실패했어요.");
          await request("/pass", {
            action: "confirm",
            ref: q.identityVerificationId,
          });
          await load();
          if (current) M("PASS 본인인증을 완료했어요.");
        } else if (q.support === "success") {
          const r = await request<Receipt>("/support", {
            ...q,
            action: "confirm",
          });
          if (current) {
            S(r);
            M("테스트 후원을 완료했어요.");
          }
        } else {
          await request("/support", { action: "cancel", orderId: q.ref });
          if (current) M("결제를 취소했거나 승인이 완료되지 않았어요.");
        }
        if (current) history.replaceState(null, "", location.pathname);
      } catch (err) {
        if (current) E((err as Error).message);
      }
    }
    void finish();
    return () => {
      current = false;
    };
  }, [retry, query]);
  return (
    <div className="editor">
      <h2>{pass ? "본인인증 결과" : "후원 결과"}</h2>
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button
            className="btn"
            onClick={() => {
              E("");
              R((x) => x + 1);
            }}
          >
            다시 확인
          </button>
        </>
      ) : (
        <p role="status">{msg || "승인 결과를 확인하는 중…"}</p>
      )}
      {receipt && <RecordView r={receipt} />}
      <button
        className="btn"
        disabled={!msg && !error}
        onClick={() => {
          history.replaceState(null, "", location.pathname);
          open(pass ? 22 : (rally?.id ?? -1));
        }}
      >
        {pass ? "프로필" : rally ? "집회로 돌아가기" : "목록으로 돌아가기"}
      </button>
    </div>
  );
}
