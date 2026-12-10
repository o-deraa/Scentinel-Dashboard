interface Point { t_ms: number; mv: number | null; status?: string }

export function Sparkline({ points, width = 640, height = 120, band }: {
  points: Point[]; width?: number; height?: number;
  band?: { low: number | null; high: number | null };
}) {
  const usable = points.filter((p) => p.mv !== null) as { t_ms: number; mv: number }[];
  if (usable.length < 2) {
    return <p className="dim small">Not enough samples for a chart yet ({usable.length}).</p>;
  }

  const xs = usable.map((p) => p.t_ms);
  const ys = usable.map((p) => p.mv);
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || 1;
  const y0 = Math.min(...ys, band?.low ?? Infinity);
  const y1 = Math.max(...ys, band?.high ?? -Infinity);
  const spanX = x1 - x0 || 1;
  const spanY = y1 - y0 || 1;
  const pad = 6;

  const sx = (t: number) => pad + ((t - x0) / spanX) * (width - 2 * pad);
  const sy = (v: number) => height - pad - ((v - y0) / spanY) * (height - 2 * pad);
  const path = usable.map((p) => `${sx(p.t_ms).toFixed(1)},${sy(p.mv).toFixed(1)}`).join(" ");

  return (
    <svg className="spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`}
         role="img" aria-label={`Signal trace, ${usable.length} samples, ${y0.toFixed(0)} to ${y1.toFixed(0)} mV`}>
      {band?.low != null && band?.high != null && (
        <rect x={pad} y={sy(band.high)} width={width - 2 * pad}
              height={Math.max(1, sy(band.low) - sy(band.high))}
              className="band" />
      )}
      <polyline points={path} className="trace" fill="none" />
      <text x={pad} y={12} className="axis">{y1.toFixed(0)} mV</text>
      <text x={pad} y={height - 2} className="axis">{y0.toFixed(0)} mV</text>
    </svg>
  );
}
