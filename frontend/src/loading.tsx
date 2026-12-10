import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

// Loading placeholders. They copy the real layout's geometry so the swap to
// data does not move anything, and they stay silent for screen readers.

export function Bar({ w, h = 10, style }: { w?: number | string; h?: number; style?: CSSProperties }) {
  return <span className="sk-bar" style={{ width: w, height: h, ...style }} aria-hidden="true" />;
}

/** Four rows of a register table, in the same grid as the real table. */
export function SkeletonTable({ rows = 4, cols = 9 }: { rows?: number; cols?: number }) {
  return (
    <div className="sk-table" aria-hidden="true">
      <div className="sk-row sk-thead">
        {Array.from({ length: cols }, (_, i) => <Bar key={i} w={i === 0 ? 26 : 38} h={7} />)}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div className="sk-row" key={r}>
          {Array.from({ length: cols }, (_, c) => (
            <Bar key={c} w={c % 3 === 1 ? "60%" : "80%"} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Tile row: sensor modules or summary cells. */
export function SkeletonTiles({ n = 4, min = 170 }: { n?: number; min?: number }) {
  return (
    <div aria-hidden="true"
         style={{ display: "grid", gap: 8, marginBottom: 14,
                  gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${min}px), 1fr))` }}>
      {Array.from({ length: n }, (_, i) => (
        <div className="sk-tile" key={i}>
          <Bar w="42%" h={9} />
          <Bar w="68%" h={26} />
          <Bar w="54%" h={8} />
          <Bar w="100%" h={18} />
        </div>
      ))}
    </div>
  );
}

/** Chart-shaped placeholder with axis ticks, so the panel keeps its height. */
export function SkeletonChart({ height = 280 }: { height?: number }) {
  return (
    <div className="sk-chart" aria-hidden="true">
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
        <Bar w={120} h={9} />
        <Bar w={180} h={9} />
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 10, height }}>
        <div style={{ display: "grid", gap: 26, width: 40 }}>
          {[0, 1, 2, 3].map((i) => <Bar key={i} w={30} h={7} />)}
        </div>
        <div style={{ flex: 1, height: "100%", position: "relative" }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} style={{ position: "absolute", left: 0, right: 0, top: `${i * 33}%`, height: 1, background: "var(--border-soft)" }} />
          ))}
          <Bar w="70%" h={8} style={{ position: "absolute", left: "12%", top: "58%" }} />
        </div>
      </div>
    </div>
  );
}

/** List or table placeholder for library screens. */
export function SkeletonRows({ n = 6, cols = 5 }: { n?: number; cols?: number }) {
  return (
    <div className="sk-table" aria-hidden="true"
         style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {Array.from({ length: n }, (_, r) => (
        <div className="sk-row" key={r} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }, (_, c) => <Bar key={c} w={c === 0 ? "50%" : "72%"} />)}
        </div>
      ))}
    </div>
  );
}

/** True once a request has been pending longer than `delay` ms. */
export function useSlow(delay = 2500, resetKey?: unknown) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    const timer = window.setTimeout(() => setSlow(true), delay);
    return () => window.clearTimeout(timer);
  }, [delay, resetKey]);
  return slow;
}

export function SlowNote({ children }: { children: ReactNode }) {
  return <p className="sk-slow">{children}</p>;
}

/** Loading header: title and a status chip a screen reader can announce. */
export function LoadingHead({ title, sub, label }: { title: string; sub: string; label: string }) {
  return (
    <div className="page-head">
      <div className="page-head-main">
        <h2>{title}</h2>
        <p className="sub">{sub}</p>
      </div>
      <span className="sk-status" role="status">
        <span className="sk-pulse" aria-hidden="true" />{label}
      </span>
    </div>
  );
}
