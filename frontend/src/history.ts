/** In-memory telemetry history received over the websocket.
 *
 * This is real data the browser actually saw. Nothing is synthesised, and the
 * buffer is capped so a long session cannot grow without bound. It resets on
 * reload, which the trend chart states rather than pretending to be history.
 */
export type Point = { t: number; values: Record<string, number | null>; source: string };

const MAX = 240;
// Stable identity: useSyncExternalStore re-renders forever if getSnapshot
// returns a fresh array on every call.
const EMPTY: Point[] = [];
const store = new Map<string, Point[]>();
const listeners = new Set<() => void>();

export function pushSample(deviceId: string, payload: {
  readings?: Record<string, number | null>;
  source?: string;
}, t = Date.now()) {
  const list = store.get(deviceId) ?? [];
  list.push({ t, values: payload.readings ?? {}, source: payload.source ?? "unknown" });
  if (list.length > MAX) list.splice(0, list.length - MAX);
  store.set(deviceId, list);
  listeners.forEach((fn) => fn());
}

export function historyFor(deviceId: string): Point[] {
  return store.get(deviceId) ?? EMPTY;
}

export function subscribeHistory(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
