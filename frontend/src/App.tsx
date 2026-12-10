import { useEffect, useRef, useState } from "react";
import { api, authToken, wsUrl } from "./api";
import { ChannelInspector } from "./ChannelInspector";
import { Collection } from "./Collection";
import { Datasets, useDatasetSelection } from "./Datasets";
import { Live } from "./Live";
import { Training, Registry } from "./Models";
import { Settings } from "./Settings";
import { Overview } from "./Overview";
import { AlarmEvents } from "./AlarmEvents";
import { ResponseTest } from "./ResponseTest";
import { Login } from "./Login";
import { useAuth } from "./auth";
import { pushSample } from "./history";
import { Mark } from "./brand";
import { Icon } from "./Icon";
import { ago, ageFromIso } from "./time";

type View =
  | "overview" | "live" | "diagnostics" | "testing" | "collection"
  | "datasets" | "training" | "registry" | "alarm" | "settings";

type Fleet = { device_id: string; last_seen: string; last_source: string; samples: number };

const NAV: { group: string; items: { id: View; label: string; icon: string }[] }[] = [
  {
    group: "Monitor",
    items: [
      { id: "overview", label: "Overview", icon: "overview" },
      { id: "live", label: "Live Monitoring", icon: "live" },
      { id: "diagnostics", label: "Diagnostics", icon: "diagnostics" },
      { id: "testing", label: "Sensor Testing", icon: "testing" },
    ],
  },
  {
    group: "Research",
    items: [
      { id: "collection", label: "Data Collection", icon: "collection" },
      { id: "datasets", label: "Datasets", icon: "datasets" },
      { id: "training", label: "SVM Training", icon: "training" },
      { id: "registry", label: "Model Registry", icon: "registry" },
    ],
  },
  {
    group: "System",
    items: [
      { id: "alarm", label: "Alarm & Events", icon: "alarm" },
      { id: "settings", label: "Settings", icon: "settings" },
    ],
  },
];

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
    return NAV.some((g) => g.items.some((i) => i.id === stored)) ? (stored as View) : "overview";
  });
  const [wsState, setWsState] = useState("closed");
  const [lastEvent, setLastEvent] = useState<string>("");
  const [backend, setBackend] = useState<"unknown" | "ok" | "down">("unknown");
  const [navOpen, setNavOpen] = useState(false);
  const [fleet, setFleet] = useState<Fleet[]>([]);
  const [tick, setTick] = useState(Date.now());
  const { selected, toggle, clear } = useDatasetSelection();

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

  const go = (id: View) => { setView(id); setNavOpen(false); };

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
    <div className={`shell${navOpen ? " nav-open" : ""}`}>
      {navOpen && (
        <button className="scrim" aria-label="Close navigation" onClick={() => setNavOpen(false)} />
      )}

      <aside className="rail" aria-label="Primary navigation">
        <div className="brand">
          <span style={{ color: "var(--cyan)", display: "inline-flex" }}><Mark size={20} /></span>
          <b>Scentinel</b>
        </div>
        <div className="brand-tag">Sense. Analyze. Detect.</div>

        <nav>
          {NAV.map(({ group, items }) => (
            <div key={group} className="nav-group">
              <span className="nav-label">{group}</span>
              {items.map((item) => (
                <button key={item.id}
                        className={`nav-item${view === item.id ? " active" : ""}`}
                        aria-current={view === item.id ? "page" : undefined}
                        onClick={() => go(item.id)}>
                  <span className="nav-glyph"><Icon name={item.icon} size={17} /></span>{item.label}
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>

      <div className="content">
        <header className="mobile-bar">
          <button className="nav-toggle" aria-expanded={navOpen} aria-label="Toggle navigation"
                  onClick={() => setNavOpen((v) => !v)}>
            <Icon name={navOpen ? "close" : "menu"} size={15} />
          </button>
          <span className="brand-mini">Scentinel</span>
          <span className={`sb ${wsState === "open" ? "ok" : "warn"}`}>
            <span className="dot" aria-hidden="true" />socket
          </span>
        </header>

        <div className="statusbar">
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
            <span className="dot" aria-hidden="true" />telemetry <b>{sampleAge == null ? "no data" : ago(sampleAge)}</b>
          </span>

          <div className="statusbar-right">
            <span className="sb">{lastEvent || "no frames yet"}</span>
            {!auth.configured && <span className="pill pill-warn">dev auth</span>}
            <span className="account">
              {auth.configured ? auth.email ?? "signed in" : "local dev"}
              {auth.configured && (
                <button className="link" onClick={() => void auth.signOut()}>
                  <Icon name="logout" size={13} /> Sign out
                </button>
              )}
            </span>
          </div>
        </div>

        {auth.error && <p className="banner bad" role="alert" style={{ margin: "14px 28px 0" }}>{auth.error}</p>}

        {view === "overview" && <Overview deviceId={deviceId} onSelect={setDeviceId} />}
        {view === "live" && <Live deviceId={deviceId} />}
        {view === "diagnostics" && <ChannelInspector deviceId={deviceId} />}
        {view === "testing" && <ResponseTest deviceId={deviceId} />}
        {view === "collection" && <Collection deviceId={deviceId} />}
        {view === "datasets" && <Datasets selected={selected} onToggle={toggle} onNavigate={go} />}
        {view === "training" && <Training selectedSessions={selected} onTrained={clear} onNavigate={go} />}
        {view === "registry" && <Registry />}
        {view === "alarm" && <AlarmEvents deviceId={deviceId} />}
        {view === "settings" && <Settings />}
      </div>
    </div>
  );
}
