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
      <g transform="rotate(-14 106 87)" stroke="#222d43">
        <path
          d="M54 100L62 145Q64 151 71 150L85 148Q90 146 86 139L75 101"
          fill="white"
        />
        <path d="M148 65a17 17 0 010 34" fill="#ffba54" />
        <path
          d="M48 60H81Q107 59 146 27V137Q107 105 81 104H48Q28 104 28 82T48 60Z"
          fill="#ff763b"
        />
        <path d="M81 60Q107 59 146 27V137Q107 105 81 104Z" fill="#fff" />
        <path d="M137 33V131" stroke="#ff763b" strokeWidth="10" />
        <path d="M146 25V139" />
        <path
          d="M182 82H202M177 57L193 48M177 107L193 116"
          stroke="#f7611e"
          strokeWidth="8"
        />
      </g>
    </svg>
  );
}

export function Candles({ count }: { count: number }) {
  const n = count >= 50 ? 9 : count >= 10 ? 7 : Math.min(5, Math.max(1, count));
  return (
    <div className="candle-row" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <svg key={i} viewBox="0 0 32 80" width="32" height="80" fill="none">
          {count > 0 && (
            <path d="M16 29C-4 24 16 10 14 1Q38 21 16 29" fill="#ff6926" />
          )}
          {count > 0 && (
            <path d="M16 29Q7 26 17 15Q24 26 16 29" fill="#ffd45e" />
          )}
          <path d="M16 29V37" stroke="#283149" strokeWidth="3" />
          <rect
            x="4"
            y="36"
            width="24"
            height="42"
            rx="4"
            fill="white"
            stroke="#283149"
            strokeWidth="3"
          />
          <path d="M10 40V53Q13 58 16 53V46Q20 50 22 46V40" fill="#ffcb78" />
        </svg>
      ))}
    </div>
  );
}
