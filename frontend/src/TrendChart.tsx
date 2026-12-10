import { useSyncExternalStore } from "react";
import { historyFor, subscribeHistory, type Point } from "./history";

const SENSORS = ["mq2_mv", "mq5_mv", "mq7_mv", "mq8_mv"] as const;
const COLORS: Record<string, string> = {
  mq2_mv: "#57d3e6",
  mq5_mv: "#58d68d",
  mq7_mv: "#e2b93b",
  mq8_mv: "#a98bf0",
};

export function useHistory(deviceId: string): Point[] {
  return useSyncExternalStore(subscribeHistory, () => historyFor(deviceId),
    () => historyFor(deviceId));
}

function path(points: Point[], key: string, w: number, h: number, min: number, max: number) {
  const span = Math.max(max - min, 1);
  return points
    .map((p, i) => {
      const v = p.values[key];
      if (v == null) return null;
      const x = points.length === 1 ? w : (i / (points.length - 1)) * w;
      const y = h - ((v - min) / span) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .filter(Boolean)
    .join(" ");
}

export function Sparkline({ values, width = 120, height = 34 }:
{ values: (number | null)[]; width?: number; height?: number }) {
  const nums = values.filter((v): v is number => v != null);
  if (nums.length < 2) return <div className="spark-empty">collecting</div>;
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = Math.max(max - min, 1);
  const d = nums.map((v, i) =>
    `${(i / (nums.length - 1)) * width},${height - ((v - min) / span) * height}`).join(" ");
  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none"
         role="img" aria-label={`trend ${Math.round(min)} to ${Math.round(max)} millivolts`}>
      <polyline className="spark-line" points={d} />
    </svg>
  );
}

export function TrendChart({ points, height = 190 }: { points: Point[]; height?: number }) {
  const w = 760;
  const usable = points.filter((p) => SENSORS.some((s) => p.values[s] != null));
  if (usable.length < 2) {
    return <div className="empty"><b>No trend yet</b>
      History starts when the browser receives telemetry; it is not backfilled from the database.
    </div>;
  }
  const all = usable.flatMap((p) => SENSORS.map((s) => p.values[s]).filter((v): v is number => v != null));
  const min = Math.min(...all);
  const max = Math.max(...all);
  const pad = Math.max((max - min) * 0.1, 20);
  const lo = min - pad, hi = max + pad;

  return (
    <div className="trend">
      <svg viewBox={`0 0 ${w} ${height}`} role="img"
           aria-label="multi sensor trend in millivolts">
        <line x1="0" y1={height} x2={w} y2={height} className="axis-line" />
        <text x="0" y="10" className="axis">{Math.round(hi)} mV</text>
        <text x="0" y={height - 4} className="axis">{Math.round(lo)} mV</text>
        {SENSORS.map((s) => (
          <polyline key={s} points={path(usable, s, w, height - 12, lo, hi)}
                    className={`trace trace-${s}`} />
        ))}
      </svg>
      <div className="legend">
        {SENSORS.map((s) => (
          <span key={s}><i style={{ background: COLORS[s] }} />{s.replace("_mv", "")}</span>
        ))}
      </div>
    </div>
  );
}
