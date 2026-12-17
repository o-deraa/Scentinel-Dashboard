import { useEffect, useRef, useState } from "react";
import { api, authToken, wsUrl } from "./api";
import { AlarmEvents } from "./AlarmEvents";
import { Architecture } from "./Architecture";
import { Collect } from "./Collect";
import { useDatasetSelection } from "./Datasets";
import { Train } from "./Train";
import { Monitor } from "./Monitor";
import { Settings } from "./Settings";
import { Login } from "./Login";
import { useAuth } from "./auth";
import { pushSample } from "./history";
import { Mark } from "./brand";
import { Icon } from "./Icon";
import { ago, ageFromIso } from "./time";

type View = "overview" | "architecture" | "collection" | "training" | "alarm" | "settings";

const NAV: { id: View; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "overview" },
  { id: "architecture", label: "Architecture", icon: "architecture" },
  { id: "collection", label: "Data Collection", icon: "collection" },
  { id: "training", label: "Model Training", icon: "training" },
  { id: "alarm", label: "Alarm & Events", icon: "alarm" },
  { id: "settings", label: "Settings", icon: "settings" },
];

type Fleet = { device_id: string; last_seen: string; last_source: string; samples: number };

const DEVICE_KEY = "scentinel.device";
const VIEW_KEY = "scentinel.view";

function read(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* memory only */ }
}

export function App() {
  const auth = useAuth();
  const [deviceId, setDeviceId] = useState(() => read(DEVICE_KEY) || "scentinel-sim");
  const [view, setView] = useState<View>(() => {
    const stored = read(VIEW_KEY);
    return NAV.some((i) => i.id === stored) ? (stored as View) : "overview";
  });
  const [wsState, setWsState] = useState("closed");
  const [lastEvent, setLastEvent] = useState<string>("");
  const [backend, setBackend] = useState<"unknown" | "ok" | "down">("unknown");
  const [fleet, setFleet] = useState<Fleet[]>([]);
  const [tick, setTick] = useState(Date.now());
  // Shared across Data Collection and Model Training: what you tick as a
  // dataset is what the training screen offers to fit on.
  const { selected, toggle, setAll, clear } = useDatasetSelection();
  const [collectTab, setCollectTab] = useState<"recording" | "datasets">("recording");

  const gated = auth.configured && !auth.session;
  const ready = auth.ready;
  const bootStored = useRef(read(DEVICE_KEY)).current;
  const autoPicked = useRef(false);

  useEffect(() => { write(DEVICE_KEY, deviceId); }, [deviceId]);
  useEffect(() => { write(VIEW_KEY, view); }, [view]);

  useEffect(() => {
    if (!ready || gated) return;
    let cancelled = false;
    api.config().then(() => { if (!cancelled) setBackend("ok"); })
      .catch(() => { if (!cancelled) setBackend("down"); });
    return () => { cancelled = true; };
  }, [ready, gated]);

  // A dead clock would freeze "12 seconds ago" at 12 forever.
  useEffect(() => {
    const t = window.setInterval(() => setTick(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!ready || gated) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await api.devices();
        if (!alive) return;
        setFleet(res.devices);
        const ids = res.devices.map((d) => d.device_id);
        const valid = ids.includes(deviceId);
        if ((!valid && !bootStored) || (!valid && !autoPicked.current && ids.length)) {
          // Prefer a device that is actually transmitting, and prefer physical
          // hardware over the simulator.
          const physical = res.devices.find((d) => d.last_source === "physical");
          const pick = physical?.device_id ?? ids[0];
          if (pick) { autoPicked.current = true; setDeviceId(pick); }
        }
      } catch { /* keep the current selection; the page states what is missing */ }
    };
    void load();
    const timer = window.setInterval(load, 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [ready, gated, deviceId]);

  useEffect(() => {
    if (gated) return;
    let ws: WebSocket | null = null;
    let retry: number | undefined;
    let closed = false;

    const connect = () => {
      ws = new WebSocket(wsUrl());
      ws.onopen = () => {
        setWsState("open");
        const token = authToken();
        if (token) ws?.send(JSON.stringify({ token }));
      };
      ws.onclose = () => {
        setWsState("closed");
        if (!closed) retry = window.setTimeout(connect, 3000);
      };
      ws.onerror = () => setWsState("error");
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "telemetry") {
            pushSample(msg.device_id, msg.sample ?? {});
            setLastEvent(`${msg.device_id} / seq ${msg.sample.seq}`);
          }
        } catch { /* ignore malformed frame */ }
      };
    };
    connect();
    return () => {
      closed = true;
      if (retry) window.clearTimeout(retry);
      ws?.close();
    };
  }, [gated]);

  if (!ready) {
    return <main className="centered"><p className="loading">restoring session</p></main>;
  }
  if (gated) return <Login />;
  if (backend === "down") {
    return (
      <main className="centered">
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
          <Mark size={30} />
        </div>
        <h1>Scentinel</h1>
        <p className="error" role="alert" style={{ marginTop: 14 }}>
          Backend unreachable. Start it and reload.
        </p>
        <p className="dim small">The console cannot read telemetry without the API.</p>
        <button className="primary" style={{ marginTop: 14 }} onClick={() => window.location.reload()}>
          <Icon name="refresh" size={15} /> Retry
        </button>
      </main>
    );
  }

  const options = fleet.some((d) => d.device_id === deviceId)
    ? fleet.map((d) => d.device_id)
    : [...fleet.map((d) => d.device_id), deviceId];
  const current = fleet.find((d) => d.device_id === deviceId) ?? null;
  const sampleAge = ageFromIso(current?.last_seen, tick);
  const telemetryTone = sampleAge == null ? "warn" : sampleAge < 15000 ? "ok" : sampleAge < 120000 ? "warn" : "bad";

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <Mark size={19} />
          <span className="brand-word">Scentinel</span>
          <span className="brand-sub">false-alarm detection</span>
        </div>

        <nav className="topnav" aria-label="Primary">
          {NAV.map((item) => (
            <button key={item.id}
                    className={`nav-item${view === item.id ? " active" : ""}`}
                    aria-current={view === item.id ? "page" : undefined}
                    onClick={() => setView(item.id)}>
              <span className="nav-glyph"><Icon name={item.icon} size={16} /></span>{item.label}
            </button>
          ))}
        </nav>

        <div className="topbar-right">
          <div className="device-picker">
            <label htmlFor="device" className="label">Device</label>
            <select id="device" value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>
              {options.map((id) => (
                <option key={id} value={id}>
                  {id}{fleet.some((d) => d.device_id === id) ? "" : " (not in fleet)"}
                </option>
              ))}
            </select>
          </div>
          <span className={`sb ${backend === "ok" ? "ok" : "warn"}`}>
            <span className="dot" aria-hidden="true" />API
          </span>
          <span className="sb-sep" aria-hidden="true" />
          <span className={`sb ${wsState === "open" ? "ok" : "warn"}`}>
            <span className="dot" aria-hidden="true" />socket
          </span>
          <span className="sb-sep" aria-hidden="true" />
          <span className={`sb ${telemetryTone}`}>
            <span className="dot" aria-hidden="true" />
            telemetry <b>{sampleAge == null ? "no data" : ago(sampleAge)}</b>
          </span>
          <span className="sb-sep" aria-hidden="true" />
          <span className="account">
            {auth.configured ? auth.email ?? "signed in" : "local dev"}
            {auth.configured && (
              <button className="link" onClick={() => void auth.signOut()}>
                <Icon name="logout" size={13} /> Sign out
              </button>
            )}
          </span>
          <span className="sb sb-event" title="last frame received on the socket">{lastEvent || "no frames yet"}</span>
        </div>
      </header>

      <main className="content">
        {auth.error && <p className="banner bad" role="alert" style={{ margin: "14px 28px 0" }}>{auth.error}</p>}

        {view === "overview" && <Monitor deviceId={deviceId} onSelect={setDeviceId} />}
        {view === "architecture" && <Architecture />}
        {view === "collection" && (
          <Collect deviceId={deviceId} tab={collectTab} onTab={setCollectTab}
                   selected={selected} onToggle={toggle} onSelectAll={setAll}
                   onNavigate={setView} />
        )}
        {view === "training" && (
          <Train selectedSessions={selected} onTrained={clear} onNavigate={setView} />
        )}
        {view === "alarm" && <AlarmEvents deviceId={deviceId} />}
        {view === "settings" && <Settings />}
      </main>
    </div>
  );
}
