import { useId } from "react";
export function RallyCall() {
  return (
    <svg
      className="rally-call"
      aria-hidden="true"
      viewBox="0 0 220 170"
      fill="none"
      strokeLinejoin="round"
      strokeLinecap="round"
      strokeWidth="6"
    >
      <g transform="rotate(-14 106 87)" stroke="#242d40">
        <path
          d="M54 100L62 145Q64 151 71 150L85 148Q90 146 86 139L75 101"
          fill="white"
        />
        <path d="M148 65a17 17 0 010 34" fill="#ffbc41" />
        <path
          d="M48 60H81Q107 59 146 27V137Q107 105 81 104H48Q28 104 28 82T48 60Z"
          fill="#ff753d"
        />
        <path d="M81 60Q107 59 146 27V137Q107 105 81 104Z" fill="#fff" />
        <path d="M137 33V131" stroke="#ff753d" strokeWidth="10" />
        <path d="M146 25V139" />
        <path
          d="M182 82H202M177 57L193 48M177 107L193 116"
          stroke="#f36524"
          strokeWidth="8"
        />
      </g>
    </svg>
  );
}

export function goalOf(e: {
  mode: string;
  initialGoal?: number;
  expected: string;
}) {
  return ["일반 집회", "대중집회"].includes(e.mode)
    ? Number(e.initialGoal || e.expected) || 0
    : 0;
}
export function progress(count: number, goal: number) {
  return Math.floor((count * 100) / goal);
}
export function LightMark({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M13 1C13 6 8 6 9 10a3.4 3.4 0 0 0 6.6-1C16 6 14 3 13 1Z"
        fill="currentColor"
      />
      <path
        d="M8 21v-6h8v6M5 22h14"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function Candles({ count, goal }: { count: number; goal: number }) {
  const id = useId().replace(/:/g, "");
  const lit = goal
    ? Math.min(10, Math.floor((count * 10) / goal))
    : Number(count > 0);
  const partial = goal && count < goal ? ((count * 10) % goal) / goal : 0;
  const total = lit + Number(partial > 0);
  const fill = (part: string) => `url(#${id}-${part})`;
  return (
    <div className="vigil" aria-hidden="true">
      {total > 0 && (
        <svg
          className="glass-lights"
          viewBox={`0 0 ${Math.max(112, total * 66)} 152`}
        >
          <defs>
            <linearGradient id={`${id}-glass`}>
              <stop stopColor="#8f3d14" />
              <stop offset=".07" stopColor="#ffbe53" />
              <stop offset=".16" stopColor="#d76513" />
              <stop offset=".5" stopColor="#ffac29" />
              <stop offset=".85" stopColor="#cd5312" />
              <stop offset=".95" stopColor="#ffb345" />
              <stop offset="1" stopColor="#793319" />
            </linearGradient>
            <linearGradient id={`${id}-fire`} x2="0" y2="1">
              <stop stopColor="#ff8024" />
              <stop offset=".54" stopColor="#ffd754" />
              <stop offset="1" stopColor="#fffcea" />
            </linearGradient>
            <radialGradient id={`${id}-glow`}>
              <stop stopColor="#fff9b5" />
              <stop offset=".3" stopColor="#ffb12d" stopOpacity=".55" />
              <stop offset="1" stopColor="#ff7826" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${id}-shade`} x2="0" y2="1">
              <stop stopColor="#fff4a0" />
              <stop offset=".45" stopColor="#ffc235" stopOpacity=".25" />
              <stop offset="1" stopColor="#69200a" stopOpacity=".85" />
            </linearGradient>
            <g id={`${id}-cup`}>
              <ellipse cy="113" rx="44" ry="10" fill="#110c19" opacity=".55" />
              <ellipse
                cy="119"
                rx="44"
                ry="17"
                fill={fill("glow")}
                opacity=".4"
              />
              <path
                id={`${id}-body`}
                d="M-30 67 L-26 106 C-25 118 25 118 26 106 L30 67Z"
                fill={fill("glass")}
              />
              <path
                d="M-30 67 L-26 106 C-25 118 25 118 26 106 L30 67Z"
                fill={fill("shade")}
                stroke="#ffca77"
                strokeWidth=".65"
              />
              {Array.from({ length: 11 }, (_, i) => (
                <path
                  key={i}
                  d={`M${(i - 5) * 5.3} 70 l${(5 - i) * 0.64} 38`}
                  stroke="#fff4be"
                  strokeWidth="1.4"
                  opacity=".3"
                />
              ))}
              <ellipse
                cy="67"
                rx="30"
                ry="7.5"
                fill="#ffb936"
                stroke="#ffe6a5"
                strokeWidth="1.3"
              />
              <ellipse cy="68" rx="25" ry="5" fill="#fff3aa" />
              <path
                d="M0 68q1-5-2-10"
                stroke="#73350e"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <circle cy="47" r="58" fill={fill("glow")} />
              <path
                d="M-1 62C-23 53 4 34 1 16C6 27 24 54-1 62Z"
                fill={fill("fire")}
              />
              <path
                d="M-1 62C-12 56 1 45 2 35C7 47 12 57-1 62Z"
                fill="#fffef4"
              />
            </g>
          </defs>
          {Array.from({ length: total }, (_, i) => {
            const scale =
              (i === lit ? 0.66 + 0.34 * partial : 1) *
              (total > 2 && i % 2 === 1 ? 0.88 : 1);
            return (
              <use
                key={i}
                className="votive"
                href={`#${id}-cup`}
                transform={`translate(${Math.max(112, total * 66) / 2 + (i - (total - 1) / 2) * 66} ${116 * (1 - scale)}) scale(${scale})`}
              />
            );
          })}
        </svg>
      )}
    </div>
  );
}
