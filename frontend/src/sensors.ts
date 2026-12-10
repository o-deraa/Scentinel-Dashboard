import type { SensorKey } from "./TrendChart";

// The five installed channels and where they sit on the board. Socket labels are
// read from the hardware profile when it is available.
export const INSTALLED: { key: SensorKey; label: string; note: string }[] = [
  { key: "mq2_mv", label: "MQ-2", note: "combustible gas" },
  { key: "mq5_mv", label: "MQ-5", note: "LPG, natural gas" },
  { key: "mq7_mv", label: "MQ-7", note: "carbon monoxide" },
  { key: "mq8_mv", label: "MQ-8", note: "hydrogen" },
  { key: "mq135_mv", label: "MQ-135", note: "air quality, monitoring only" },
];

export const INSTALLED_KEYS = INSTALLED.map((s) => s.key);

/** Socket label per sensor from `/config`, for example mq2_mv -> "S1". */
export function socketLabels(cfg?: {
  sockets?: Record<string, string>;
  sensor_map?: Record<string, { socket?: string | null }>;
}): Partial<Record<SensorKey, string>> {
  const out: Partial<Record<SensorKey, string>> = {};
  for (const [socket, sensor] of Object.entries(cfg?.sockets ?? {})) {
    if (!sensor || sensor === "reserved" || sensor === "source" || sensor === "note") continue;
    if (!sensor.match(/^mq\d+$/)) continue;
    out[`${sensor}_mv` as SensorKey] = socket;
  }
  for (const [sensor, info] of Object.entries(cfg?.sensor_map ?? {})) {
    if (info?.socket && !out[`${sensor}_mv` as SensorKey]) {
      out[`${sensor}_mv` as SensorKey] = info.socket;
    }
  }
  return out;
}

export const QUALITY_TEXT: Record<string, string> = {
  ok: "ok",
  warming_up: "warming up",
  missing: "no signal",
  invalid: "invalid signal",
  saturated: "saturated",
  flatline: "flatline",
  unverified: "unverified",
};

export function qualityTone(status: string | undefined) {
  if (status === "ok") return "ok";
  if (status === "warming_up" || status === "unverified" || status == null) return "warn";
  return "bad";
}
