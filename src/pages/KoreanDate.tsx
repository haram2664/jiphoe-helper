import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
const pad = (n: number) => String(n).padStart(2, "0");
const today = () => new Date(Date.now() + 32400000).toISOString().slice(0, 10);
export function KoreanDate({
  name,
  label,
  value,
  onChange,
  time = false,
  required = false,
  missing = false,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  time?: boolean;
  required?: boolean;
  missing?: boolean;
}) {
  const [open, O] = useState(false),
    [month, M] = useState((value || today()).slice(0, 7));
  const [year, mon] = month.split("-").map(Number);
  const first = new Date(year, mon - 1, 1).getDay(),
    days = new Date(year, mon, 0).getDate();
  const [date, hour = "09:00"] = value.split("T");
  const [h, m] = hour.split(":");
  function move(offset: number) {
    const d = new Date(year, mon - 1 + offset, 1);
    M(d.getFullYear() + "-" + pad(d.getMonth() + 1));
  }
  function choose(d: string, t = hour) {
    onChange(d + (time ? "T" + t : ""));
    if (!time) O(false);
  }
  return (
    <div className="kor-date">
      <span>
        {label}
        {required ? " *" : ""}
        {missing && <span className="missing"> 미입력</span>}
      </span>
      <button
        className="date-label"
        type="button"
        aria-label={label + " 날짜 선택"}
        aria-expanded={open}
        onClick={() => {
          M((value || today()).slice(0, 7));
          O(!open);
        }}
      >
        <CalendarDays size={17} />
        {date
          ? `${date.slice(0, 4)}년 ${date.slice(5, 7)}월 ${date.slice(8, 10)}일${time ? " " + h + "시 " + m + "분" : ""}`
          : "날짜" + (time ? "와 시간" : "") + " 선택"}
      </button>
      <input
        className="date-guard"
        tabIndex={-1}
        aria-label={label + " 입력값"}
        name={name}
        type={time ? "datetime-local" : "date"}
        value={value}
        required={required}
        onInvalid={(e) => {
          e.preventDefault();
          if (
            e.currentTarget.form?.querySelector(":invalid") === e.currentTarget
          ) {
            O(true);
            e.currentTarget.parentElement?.querySelector("button")?.focus();
          }
        }}
        onChange={(e) => onChange(e.target.value)}
      />
      {open && (
        <div className="picker">
          <div className="month">
            <button type="button" aria-label="이전 달" onClick={() => move(-1)}>
              <ChevronLeft size={17} />
            </button>
            <select
              aria-label={label + " 연도"}
              value={year}
              onChange={(e) => M(e.target.value + "-" + pad(mon))}
            >
              {Array.from(
                { length: 132 },
                (_, i) => new Date().getFullYear() + 10 - i,
              ).map((y) => (
                <option key={y} value={y}>
                  {y}년
                </option>
              ))}
            </select>
            <select
              aria-label={label + " 월"}
              value={mon}
              onChange={(e) => M(year + "-" + pad(+e.target.value))}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}월
                </option>
              ))}
            </select>
            <button type="button" aria-label="다음 달" onClick={() => move(1)}>
              <ChevronRight size={17} />
            </button>
          </div>
          <div className="days">
            {[..."일월화수목금토"].map((x) => (
              <span key={x}>{x}</span>
            ))}
            {Array.from({ length: first }, (_, i) => (
              <span key={i} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const d = month + "-" + pad(i + 1);
              return (
                <button
                  type="button"
                  key={d}
                  aria-pressed={date === d}
                  onClick={() => choose(d)}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          {time && (
            <div className="month">
              {[24, 60].map((n, i) => (
                <select
                  key={n}
                  aria-label={label + (i ? " 분" : " 시")}
                  value={i ? m : h}
                  onChange={(e) =>
                    choose(
                      date || today(),
                      i ? h + ":" + e.target.value : e.target.value + ":" + m,
                    )
                  }
                >
                  {Array.from({ length: n }, (_, j) => (
                    <option key={j} value={pad(j)}>
                      {pad(j)}
                      {i ? "분" : "시"}
                    </option>
                  ))}
                </select>
              ))}
            </div>
          )}
          <div className="tools">
            <button
              type="button"
              onClick={() => {
                M(today().slice(0, 7));
                choose(today());
              }}
            >
              오늘
            </button>
            <button
              type="button"
              onClick={() => {
                onChange("");
                O(false);
              }}
            >
              지우기
            </button>
            <button
              type="button"
              onClick={() => {
                if (!date) choose(today());
                O(false);
              }}
            >
              완료
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
