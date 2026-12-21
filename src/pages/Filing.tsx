import { scoped } from "./community";
import { KoreanDate } from "./KoreanDate";
import type { Draft } from "../fields";
import { useState } from "react";
import { useTabField } from "./workspace";

const people = ["주최자", "주관자", "주최단체의 대표자", "연락 책임자"];
type Fields = Record<string, string>;
const forms = ["집회 신고서", "관련자 명단", "철회신고서"];
const rosterRoles = [...people.slice(0, 3), "질서유지인", "참가 예정 단체"];
const sources = [143101299, 143101307, 143101325];
const source = (id: number) =>
  `https://www.law.go.kr/LSW/flDownload.do?flSeq=${id}`;
function init(d: Draft, rep: string): Fields {
  return {
    title: d.title,
    place: d.place,
    start: d.start,
    end: d.end,
    goal: d.goal,
    name0: d.host,
    name2: rep,
    role: "0",
    groups: d.kind === "단체" ? d.host : "",
    applicant: rep || (d.kind === "개인" ? d.host : ""),
    expected: d.expected,
    route: d.route,
    items: d.items,
    method: [d.call ? `선창: ${d.call} / 후창: ${d.response}` : "", d.schedule]
      .filter(Boolean)
      .join("\n"),
    date: new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10),
  };
}
async function makePDF(v: Fields, form: number, entries: Fields[]) {
  const [{ PDFDocument }, bytes] = await Promise.all([
    import("pdf-lib"),
    fetch(["/assembly.pdf", "/roster.pdf", "/withdrawal.pdf"][form]).then((r) =>
      r.arrayBuffer(),
    ),
    document.fonts.ready,
  ]);
  const doc = await PDFDocument.load(bytes);
  const width = form === 1 ? 841 : 595,
    height = form === 1 ? 595 : 841;
  const pages =
    form === 1
      ? Math.max(1, Math.ceil(entries.length / 7))
      : doc.getPageCount();
  if (form === 1 && pages > 1) {
    const original = await PDFDocument.load(bytes);
    for (let i = 1; i < pages; i++) {
      const [sheet] = await doc.copyPages(original, [0]);
      doc.addPage(sheet);
    }
  }
  for (let page = 0; page < pages; page++) {
    const c = document.createElement("canvas");
    c.width = width * 3;
    c.height = height * 3;
    const ctx = c.getContext("2d")!;
    ctx.scale(3, 3);
    ctx.fillStyle = "#101010";
    ctx.textBaseline = "middle";
    function text(
      value: string,
      x: number,
      y: number,
      w: number,
      h: number,
      label: string,
      size = 10,
    ) {
      if (!value?.trim()) return;
      for (let font = size; font >= 7; font -= 0.5) {
        ctx.font = `500 ${font}px "Pretendard Variable",sans-serif`;
        let lines: string[] = [];
        let line = "";
        for (const ch of value.trim()) {
          if (ch === "\n" || ctx.measureText(line + ch).width > w) {
            lines.push(line);
            line = "";
          }
          if (ch !== "\n") line += ch;
        }
        lines.push(line);
        const spacing = font * 1.24;
        if (lines.length * spacing <= h) {
          lines.forEach((l, i) => ctx.fillText(l, x, y + spacing * (i + 0.5)));
          return;
        }
      }
      throw Error(
        `${label} 내용이 서식 칸보다 길어요. 내용을 줄이고 다시 시도해 주세요.`,
      );
    }
    if (form === 1) {
      ctx.beginPath();
      ctx.arc(365, 112 + Number(v.role) * 18, 3.8, 0, 2 * Math.PI);
      ctx.fill();
      text(String(entries.length), 705, 179, 20, 15, "명단 인원");
      entries.slice(page * 7, page * 7 + 7).forEach((person, i) => {
        const y = 239 + i * 35.25;
        text(person.name, 119, y + 4, 96, 28, "성명");
        text(person.birth, 223, y + 5, 88, 27, "생년월일");
        text(person.job, 320, y + 4, 92, 28, "직업");
        text(person.address, 420, y + 2, 186, 31, "주소");
        text(person.home, 692, y + 2, 70, 14, "사무실 전화", 9);
        text(person.phone, 692, y + 19, 70, 14, "휴대전화", 9);
      });
    } else if (form === 2) {
      text(v.title, 202, 182, 328, 34, "집회 명칭");
      text(v.receipt, 202, 228, 325, 32, "접수 번호");
      text(v.name0, 202, 273, 325, 32, "주최자");
      [v.start, v.end].forEach((d, i) =>
        d
          .split(/[-T:]/)
          .forEach((part, j) =>
            text(
              part,
              [200, 240, 270, 300, 330][j] + 168 * i,
              327,
              j ? 16 : 26,
              14,
              "집회 일시",
            ),
          ),
      );
      text(v.place, 202, 362, 328, 33, "집회 장소");
      text(v.applicant, 201, 415, 130, 28, "철회신고인");
      text(v.birth, 413, 418, 118, 23, "생년월일");
      text(v.address, 202, 453, 325, 26, "주소");
      text(v.phone, 438, 480, 87, 14, "전화번호");
      text(v.relation, 201, 501, 328, 34, "주최자와의 관계");
      text(v.reason, 202, 549, 328, 48, "철회사유");
      v.date
        .split("-")
        .forEach((part, i) =>
          text(part, [396, 439, 471][i], 666, i ? 16 : 26, 14, "작성일"),
        );
      text(v.applicant, 368, 711, 88, 15, "철회신고인");
      ctx.fillStyle = "white";
      ctx.fillRect(52, 753, 40, 17);
      ctx.fillStyle = "#111";
      text(v.office, 49, 755, 42, 15, "관할 기관", 9);
    } else if (!page) {
      text(v.applicant, 103, 141, 277, 16, "신고인");
      text(v.birth, 390, 141, 132, 16, "생년월일");
      text(v.address, 103, 173, 238, 16, "신고인 주소");
      text(v.phone, 402, 175, 117, 14, "전화번호");
      text(v.title, 103, 209, 420, 19, "명칭");
      for (const [i, date] of [v.start, v.end].entries()) {
        const parts = date.split(/[-T:]/);
        parts.forEach((part, j) =>
          text(
            part,
            [151, 193, 220, 247, 273][j] + i * 160,
            239,
            j ? 16 : 27,
            14,
            "일시",
          ),
        );
      }
      text(v.place, 102, 278, 420, 19, "장소");
      text(v.goal, 102, 312, 420, 48, "목적");
      people.forEach((role, i) => {
        const top = [368, 431, 495, 558][i];
        text(v["name" + i], 157, top + 14, 190, 17, role);
        text(v["birth" + i], 409, top + 1, 116, 14, role + " 생년월일");
        text(v["job" + i], 409, top + 16, 116, 14, role + " 직업");
        text(v["address" + i], 157, top + 44, 198, 17, role + " 주소");
        text(v["phone" + i], 418, top + 47, 101, 14, role + " 전화번호");
      });
      text(v.staff, 406, 626, 55, 15, "질서유지인");
      text(v.groups, 102, 662, 420, 23, "예정 단체");
      text(v.expected ? v.expected + "명" : "", 102, 702, 420, 20, "참가 인원");
    } else {
      text(v.method, 103, 87, 420, 94, "시위 방법");
      text(v.route, 103, 199, 420, 92, "시위 진로");
      text(
        [v.items, v.notes].filter(Boolean).join("\n"),
        103,
        314,
        420,
        42,
        "참고 사항",
      );
      v.date
        .split("-")
        .forEach((part, i) =>
          text(part, [418, 462, 494][i], 395, i ? 16 : 28, 14, "작성일"),
        );
      text(v.applicant, 300, 419, 156, 18, "신고인");
      text(v.office, 52, 444, 51, 14, "관할 기관");
    }
    const png = await doc.embedPng(c.toDataURL());
    doc.getPage(page).drawImage(png, { x: 0, y: 0, width, height });
  }
  return URL.createObjectURL(
    new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }),
  );
}
export function Filing({
  e,
  representative,
}: {
  e: { custom: Draft; id?: number };
  representative?: string;
}) {
  const work = `filing:${e.id ?? "draft"}:`;
  const [form, select] = useTabField(work + "form", 0),
    [extra, add] = useTabField<Record<string, Fields[]>>(work + "extra", {});
  const [v, set] = useTabField(
      work + "fields",
      init(
        e.custom,
        representative ?? (localStorage.getItem(scoped("rep" + e.id)) || ""),
      ),
    ),
    [error, E] = useState(""),
    [busy, D] = useState(false),
    [url, U] = useState("");
  const missing: string[] = [];
  function field(k: string, label: string, t = "text", needed = true) {
    if (needed && !v[k]?.trim()) missing.push(label);
    if (t === "date" || t === "datetime-local")
      return (
        <KoreanDate
          key={k}
          name={k}
          label={label}
          time={t === "datetime-local"}
          value={v[k] || ""}
          missing={needed && !v[k]?.trim()}
          onChange={(value) => change(k, value)}
        />
      );
    return (
      <label key={k}>
        {label}
        {needed && !v[k]?.trim() && <span className="missing"> 미입력</span>}
        {t === "area" ? (
          <textarea
            value={v[k] || ""}
            onChange={(x) => change(k, x.target.value)}
            rows={3}
          />
        ) : (
          <input
            type={t}
            min={t === "number" ? 0 : undefined}
            value={v[k] || ""}
            onChange={(x) => change(k, x.target.value)}
          />
        )}
      </label>
    );
  }
  function invalidate() {
    if (url) URL.revokeObjectURL(url);
    U("");
    E("");
  }
  const role = Number(v.role);
  const prefix = role < 3 ? String(role) : "List" + role;
  const columns = ["name", "birth", "job", "address", "home", "phone"];
  const labels = [
    "성명 또는 단체명",
    "연령 또는 생년월일",
    "직업",
    "주소",
    "집 또는 사무실 전화",
    "휴대전화",
  ];
  const first = Object.fromEntries(
    columns.map((k) => [k, v[k + prefix] || ""]),
  );
  if (role === 4 && !first.name && v["name" + prefix] === undefined)
    first.name = v.groups || "";
  const others = extra[v.role] || [];
  function rows(next: Fields[]) {
    invalidate();
    add({ ...extra, [v.role]: next });
  }
  function copyPerson(index: number) {
    invalidate();
    set({
      ...v,
      ["name" + index]: v.applicant,
      ["birth" + index]: v.birth || "",
      ["address" + index]: v.address || "",
      ["phone" + index]: v.phone || "",
    });
  }
  function change(k: string, value: string) {
    if (url) URL.revokeObjectURL(url);
    U("");
    E("");
    set({ ...v, [k]: value });
  }
  async function build() {
    if (v.end && v.start && v.end <= v.start)
      return E("종료 시간을 확인해 주세요.");
    D(true);
    E("");
    try {
      const entries = [first, ...others].filter((row) => row.name?.trim());
      if (form === 1 && entries.length !== others.length + 1)
        return E("명단에 성명 또는 단체명을 입력해 주세요.");
      const file = await makePDF(v, form, entries);
      U(file);
      const a = document.createElement("a");
      a.href = file;
      a.download =
        [
          "옥외집회_신고서",
          "관련자_명단_" + rosterRoles[role],
          "옥외집회_철회신고서",
        ][form] + "_초안.pdf";
      a.click();
    } catch (x) {
      E(x instanceof Error ? x.message : "PDF를 만들지 못했어요.");
    } finally {
      D(false);
    }
  }
  return (
    <div className="editor">
      <h2>신고 서류 자동 작성</h2>
      <p className="note">
        입력 내용은 새로고침에 대비해 이 탭에만 임시 보관해요. 작성 화면을
        닫으면 지워져요.
      </p>
      <div className="choices forms">
        {forms.map((f, i) => (
          <button
            key={f}
            type="button"
            disabled={busy}
            aria-pressed={form === i}
            onClick={() => {
              invalidate();
              select(i);
            }}
          >
            {f}
          </button>
        ))}
      </div>
      <p>
        별지 제{["1", "2", "4의2"][form]}호서식 ·{" "}
        <a href={source(sources[form])} target="_blank" rel="noreferrer">
          공식 원본 보기
        </a>
      </p>
      <div className="block">
        집회 정보로 초안을 채웠어요. 이 창에서 수정한 내용은 공개되지 않으며
        창을 닫으면 사라져요. 실명과 연락처를 확인해 주세요.
      </div>
      {form === 0 ? (
        <>
          <h3>신고인</h3>
          <div className="pair">
            {field("applicant", "성명 또는 직책")}
            {field("birth", "생년월일", "date")}
          </div>
          {field("address", "주소")}
          {field("phone", "전화번호", "tel")}
          <h3>집회 개요</h3>
          {field("title", "집회 명칭")}
          <div className="pair">
            {field("start", "개최 시작", "datetime-local")}
            {field("end", "개최 종료", "datetime-local")}
          </div>
          {field("place", "개최 장소")}
          {field("goal", "개최 목적", "area")}
          <h3>관련자 정보</h3>
          <p className="note">
            해당하는 역할만 입력하세요. 주최자가 단체라면 대표자 정보도 확인해
            주세요.
          </p>
          {people.map((role, i) => {
            const required =
              i === 0 || i === 3 || (i === 2 && e.custom?.kind === "단체");
            const person = required && !(i === 0 && e.custom?.kind === "단체");
            return (
              <details key={role} open={required}>
                <summary>
                  {role} {v["name" + i] ? "· " + v["name" + i] : ""}
                </summary>
                {!(i === 0 && e.custom.kind === "단체") && (
                  <div className="tools">
                    <button type="button" onClick={() => copyPerson(i)}>
                      신고인 정보 복사
                    </button>
                  </div>
                )}
                <div className="pair">
                  {field(
                    "name" + i,
                    "성명" + (i < 2 ? " 또는 단체명" : ""),
                    "text",
                    required,
                  )}
                  {field("birth" + i, "생년월일", "date", person)}
                  {field("job" + i, "직업", "text", person)}
                  {field("phone" + i, "전화번호", "tel", required)}
                </div>
                {field("address" + i, "주소", "text", required)}
              </details>
            );
          })}
          <h3>참가 예정 단체와 인원</h3>
          {field("groups", "참가 예정 단체", "text", false)}
          <div className="pair">
            {field("expected", "참가 예정 인원", "number")}
            {field("staff", "질서유지인 수", "number")}
          </div>
          <h3>시위 방법과 진로</h3>
          {field("method", "시위 방법 · 대형, 구호, 진행 방식", "area")}
          {field(
            "route",
            "시위 진로 · 출발지, 경유지, 도착지, 통행 방법",
            "area",
            !!e.custom?.route,
          )}
          {field("items", "준비물 · 차량, 확성기, 시설물 종류와 수", "area")}
          {field("notes", "그 밖의 참고 사항 · 재신고 여부 등", "area", false)}
          <div className="pair">
            {field("date", "작성일", "date")}
            {field("office", "관할 경찰서명 (경찰서 제외)")}
          </div>
        </>
      ) : form === 1 ? (
        <>
          <label>
            명단 구분
            <select
              value={v.role}
              onChange={(x) => change("role", x.target.value)}
            >
              {rosterRoles.map((r, i) => (
                <option key={r} value={i}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <p className="note">
            구분별로 명단을 저장해 주세요. 첫 번째 사람의 정보는 신고서와
            연결돼요.
          </p>
          {[first, ...others].map((person, i) => (
            <div key={v.role + "-" + i}>
              <h3>
                {i + 1}. {rosterRoles[role]}
              </h3>
              <div className="pair">
                {columns.map((key, j) => (
                  <label key={key}>
                    {labels[j]}
                    {!j ? " *" : ""}
                    <input
                      value={person[key] || ""}
                      onChange={(ev) =>
                        i
                          ? rows(
                              others.map((x, n) =>
                                n === i - 1
                                  ? { ...x, [key]: ev.target.value }
                                  : x,
                              ),
                            )
                          : change(key + prefix, ev.target.value)
                      }
                    />
                  </label>
                ))}
              </div>
              {i > 0 && (
                <div className="tools">
                  <button
                    onClick={() => rows(others.filter((_, n) => n !== i - 1))}
                  >
                    이 항목 삭제
                  </button>
                </div>
              )}
            </div>
          ))}
          <div className="tools">
            <button onClick={() => rows([...others, {}])}>+ 명단 추가</button>
          </div>
        </>
      ) : (
        <>
          <h3>기존 집회 신고 내역</h3>
          {field("title", "집회 명칭")}
          {field("receipt", "집회신고서 접수 번호")}
          {field("name0", "주최자")}
          <div className="pair">
            {field("start", "집회 시작", "datetime-local")}
            {field("end", "집회 종료", "datetime-local")}
          </div>
          {field("place", "집회 장소")}
          <h3>철회신고인</h3>
          {field("applicant", "성명")}
          {field("birth", "생년월일", "date")}
          {field("address", "주소")}
          {field("phone", "전화번호", "tel")}
          {field("relation", "주최자와의 관계")}
          {field("reason", "철회사유", "area")}
          {field("date", "작성일", "date")}
          {field("office", "관할 경찰서명 (경찰서 제외)")}
        </>
      )}
      <p>
        {missing.length
          ? `미입력 ${missing.length}칸은 비워 둔 채 초안을 저장할 수 있어요.`
          : "입력하신 내용을 한 번 더 확인해 주세요."}{" "}
        서명과 필요한 첨부서류는 별도로 준비해 주세요. 경찰에 자동 접수되지
        않아요.
      </p>
      {error && <p role="alert">{error}</p>}
      <button className="btn primary" disabled={busy} onClick={build}>
        {busy
          ? "PDF 만드는 중…"
          : ["신고서 PDF 저장", "명단 PDF 저장", "철회신고서 PDF 저장"][form]}
      </button>
      {url && (
        <p>
          <a href={url} target="_blank" rel="noreferrer">
            작성한 PDF 열기 · 인쇄
          </a>
        </p>
      )}
      <details>
        <summary>접수 기관용 서식 보기</summary>
        <p>접수 기관에서 작성하는 원본 서식이에요.</p>
        <p>
          <a href={source(143101313)} target="_blank" rel="noreferrer">
            제3호 신고서 접수증
          </a>
          　
          <a href={source(143101319)} target="_blank" rel="noreferrer">
            제4호 신고 접수부
          </a>
        </p>
      </details>
    </div>
  );
}
