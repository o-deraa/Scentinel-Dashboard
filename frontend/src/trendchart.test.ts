import { describe, expect, it } from "vitest";
import { baselineOf, segments, type SensorKey } from "./TrendChart";
import type { Point } from "./history";

const point = (t: number, mq2: number | null, mq7: number | null = 500): Point => ({
  t, source: "physical",
  values: { mq2_mv: mq2, mq7_mv: mq7 } as Record<string, number | null>,
});

describe("chart series", () => {
  it("breaks the line where a sample is missing instead of joining across it", () => {
    const points = [point(0, 100), point(1000, 120), point(2000, null), point(3000, 140)];
    const runs = segments(points, "mq2_mv");
    expect(runs).toHaveLength(2);
    expect(runs[0]).toHaveLength(2);
    expect(runs[1]).toHaveLength(1);
  });

  it("keeps a single contiguous run when nothing is missing", () => {
    expect(segments([point(0, 1), point(1, 2)], "mq2_mv")).toHaveLength(1);
  });

  it("only reports a baseline when a complete sample exists", () => {
    const partial = [point(0, 100, null), point(1000, 120), point(2000, 130)];
    const keys: SensorKey[] = ["mq2_mv", "mq7_mv"];
    const base = baselineOf(partial, keys);
    expect(base?.t).toBe(1000);
    expect(base?.values.mq2_mv).toBe(120);
  });

  it("ignores a sensor that never reports and returns null when nothing is usable", () => {
    const keys: SensorKey[] = ["mq2_mv", "mq135_mv"];
    expect(baselineOf([point(0, 100)], keys)?.t).toBe(0);
    expect(baselineOf([point(0, null, null)], keys)).toBeNull();
  });
});
