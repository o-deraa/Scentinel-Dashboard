/** In-memory telemetry history received over the websocket.
 *
 * This is real data the browser actually saw. Nothing is synthesised, and the
 * buffer is capped so a long session cannot grow without bound. It resets on
 * reload, which the trend chart states rather than pretending to be history.
 */
export type Point = {
  t: number;
  values: Record<string, number | null>;
  source: string;
  seq?: number;
  quality?: Record<string, { status?: string }>;
};

const MAX = 240;
// Stable identity: useSyncExternalStore re-renders forever if getSnapshot
// returns a fresh array on every call.
const EMPTY: Point[] = [];
const store = new Map<string, Point[]>();
const listeners = new Set<() => void>();

export function pushSample(deviceId: string, payload: {
  readings?: Record<string, number | null>;
  source?: string;
  seq?: number;
  quality?: Record<string, { status?: string }>;
}, t = Date.now()) {
  const list = store.get(deviceId) ?? [];
  const next = list.length >= MAX ? list.slice(1) : list.slice();
  next.push({
    t,
    values: payload.readings ?? {},
    source: payload.source ?? "unknown",
    seq: payload.seq,
    quality: payload.quality,
  });
  // A new array on every push: mutating in place would leave useMemo and
  // useSyncExternalStore consumers on a stale snapshot.
  store.set(deviceId, next);
  listeners.forEach((fn) => fn());
}

export function historyFor(deviceId: string): Point[] {
  return store.get(deviceId) ?? EMPTY;
}

export function subscribeHistory(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
