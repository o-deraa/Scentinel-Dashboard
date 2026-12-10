// Brand marks. The mark is a chip body with a stepped acquisition trace that
// leaves the body and terminates in a detection dot: sensor array, signal,
// verdict. Drawn at 32 units so it stays legible at favicon size.

export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="4.5" y="7.5" width="15" height="15" rx="3"
            stroke="currentColor" strokeWidth="1.7" />
      <path d="M8.5 19.5h3v-3.6h3V12.6h5" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19.5 12.6h3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="26" cy="12.6" r="2.6" fill="var(--cyan)" />
    </svg>
  );
}

// Decorative login composition: the six socket array feeding a signal trace.
// It mirrors the board layout, it does not display live data.
const COLS = [64, 148, 232];
const ROWS = [96, 180];
const RESERVED = "S5";

export function LoginArt() {
  const sockets = ["S1", "S2", "S3", "S4", "S5", "S6"];
  return (
    <svg className="login-art" viewBox="0 0 520 236" aria-hidden="true">
      <line x1="24" y1="143" x2="496" y2="143" stroke="#2b3038" strokeWidth="1" />
      {sockets.map((id, i) => {
        const cx = COLS[i % 3];
        const cy = ROWS[Math.floor(i / 3)];
        const empty = id === RESERVED;
        return (
          <g key={id}>
            <circle cx={cx} cy={cy} r="23" fill="none"
                    stroke={empty ? "#4b5058" : "#67e8f9"} strokeWidth="1.4"
                    strokeOpacity={empty ? 0.9 : 0.5}
                    strokeDasharray={empty ? "3 3" : undefined} />
            {!empty && (
              <>
                <circle cx={cx} cy={cy} r="15" fill="rgba(103,232,249,0.07)"
                        stroke="#67e8f9" strokeWidth="1" strokeOpacity="0.45" />
                <path d={`M${cx - 9} ${cy - 4}h18M${cx - 9} ${cy + 1}h18M${cx - 9} ${cy + 6}h18`}
                      stroke="#67e8f9" strokeWidth="1" strokeOpacity="0.28" />
              </>
            )}
            <text x={cx - 8} y={cy - 30} className="login-art-label">{id}</text>
            <line x1={cx} y1={cy + 23} x2={cx} y2="228" stroke="#2b3038" strokeWidth="1" />
          </g>
        );
      })}
      <path d="M255 143h30" stroke="#2b3038" strokeWidth="1" />
      <path d="M286 143h8l10-14 12 26 12-34 12 32 12-26 12 20 12-30 12 24 12-14 12 18 12-10 12 8 12-4 12 10 12-6"
            fill="none" stroke="#67e8f9" strokeWidth="1.6" strokeOpacity="0.85"
            strokeLinejoin="round" strokeLinecap="round" />
      <circle cx="286" cy="143" r="2.6" fill="#67e8f9" />
      <text x="286" y="122" className="login-art-label">acquisition</text>
      <text x="452" y="122" className="login-art-label">classify</text>
    </svg>
  );
}
