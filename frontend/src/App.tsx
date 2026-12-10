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

type View =
  | "overview" | "live" | "diagnostics" | "testing" | "collection"
  | "datasets" | "training" | "registry" | "alarm" | "settings";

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

// localStorage is unavailable in some headless test runtimes, so the memory of
// the selected device is best effort and never a hard dependency.
function readDevice(): string | null {
  try { return window.localStorage.getItem(DEVICE_KEY); } catch { return null; }
}
function saveDevice(id: string) {
  try { window.localStorage.setItem(DEVICE_KEY, id); } catch { /* in-memory only */ }
}

// The open screen survives a refresh so a recording page is not lost mid-session.
const VIEW_KEY = "scentinel.view";
function readView(): string | null {
  try { return window.localStorage.getItem(VIEW_KEY); } catch { return null; }
}
function saveView(v: string) {
  try { window.localStorage.setItem(VIEW_KEY, v); } catch { /* in-memory only */ }
}

export function App() {
  const auth = useAuth();
  const [deviceId, setDeviceId] = useState(
    () => readDevice() || "scentinel-sim",
  );
  const [view, setView] = useState<View>(() => {
    const stored = readView();
    const known = NAV.some((g) => g.items.some((i) => i.id === stored));
    return known ? (stored as View) : "overview";
  });
  const [wsState, setWsState] = useState("closed");
  const [lastEvent, setLastEvent] = useState<string>("");
  const [backend, setBackend] = useState<"unknown" | "ok" | "down">("unknown");
  const [navOpen, setNavOpen] = useState(false);
  const [fleetIds, setFleetIds] = useState<string[]>([]);
  // Read the stored device once, before any effect writes to storage, so the
  // first visit can pick a real device from the fleet instead of the default id.
  const bootStored = useRef(readDevice()).current;
  const autoPicked = useRef(false);
  const { selected, toggle, clear } = useDatasetSelection();

  const gated = auth.configured && !auth.session;
  const ready = auth.ready;

  useEffect(() => {
    saveDevice(deviceId);
  }, [deviceId]);

  useEffect(() => {
    saveView(view);
  }, [view]);

  useEffect(() => {
    if (!ready || gated) return;
    let cancelled = false;
    api.config().then(() => { if (!cancelled) setBackend("ok"); })
      .catch(() => { if (!cancelled) setBackend("down"); });
    return () => { cancelled = true; };
  }, [ready, gated]);

  // The header selector is filled from stored telemetry, so an operator never
  // has to remember a device id from another screen.
  useEffect(() => {
    if (!ready || gated) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await api.devices();
        if (!alive) return;
        const ids = res.devices.map((d) => d.device_id);
        setFleetIds(ids);
        if (!bootStored && !autoPicked.current && ids.length) {
          autoPicked.current = true;
          setDeviceId(ids[0]);
        }
      } catch { /* keep the previous list; the page says what is missing */ }
    };
    void load();
    const timer = window.setInterval(load, 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [ready, gated]);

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
            setLastEvent(`${msg.device_id} seq ${msg.sample.seq} at ${new Date().toLocaleTimeString()}`);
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
        <p className="dim small">
          The console cannot read telemetry or authenticate actions without the API.
        </p>
        <button className="primary" style={{ marginTop: 14 }} onClick={() => window.location.reload()}>
          <Icon name="refresh" size={15} /> Retry
        </button>
      </main>
    );
  }

  const options = fleetIds.includes(deviceId) ? fleetIds : [...fleetIds, deviceId];
  const activeLabel = NAV.flatMap((g) => g.items).find((i) => i.id === view)?.label ?? "Overview";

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

        <div className="side-foot">
          <span className={`status ${wsState === "open" ? "status-ok" : "status-warning"}`}>
            ws {wsState === "open" ? "open" : "closed"}
          </span>
          <span className="side-user">{auth.configured ? auth.email ?? "signed in" : "local dev session"}</span>
          {auth.configured && (
            <button className="link" onClick={() => void auth.signOut()}>
              <Icon name="logout" size={14} /> Sign out
            </button>
          )}
        </div>
      </aside>

      <div className="content">
        <header className="mobile-bar">
          <button className="nav-toggle" aria-expanded={navOpen} aria-label="Toggle navigation"
                  onClick={() => setNavOpen((v) => !v)}>
            <Icon name={navOpen ? "close" : "menu"} size={15} />
          </button>
          <span className="brand-mini">Scentinel</span>
          <span className={`status ${wsState === "open" ? "status-ok" : "status-warning"}`}>
            ws {wsState === "open" ? "open" : "closed"}
          </span>
        </header>

        <div className="topbar">
          <div className="device-picker">
            <label htmlFor="device" className="label">Device</label>
            <select id="device" value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>
              {options.map((id) => (
                <option key={id} value={id}>
                  {id}{fleetIds.includes(id) ? "" : " (not in fleet list)"}
                </option>
              ))}
            </select>
          </div>
          <div className="topbar-meta">
            <span className="dim small mono">{lastEvent || "no telemetry frame yet"}</span>
            <span className={`status ${wsState === "open" ? "status-ok" : "status-warning"}`}>
              ws {wsState === "open" ? "open" : "closed"}
            </span>
            {!auth.configured && <span className="pill pill-warn">dev auth</span>}
          </div>
        </div>

        <div aria-live="polite" className="visually-hidden" style={{ position: "absolute", left: -9999 }}>
          {activeLabel}
        </div>

        {auth.error && <p className="banner bad" role="alert" style={{ margin: "14px 28px 0" }}>{auth.error}</p>}

        {view === "overview" && <Overview deviceId={deviceId} onSelect={setDeviceId} />}
        {view === "live" && <Live deviceId={deviceId} />}
        {view === "diagnostics" && <ChannelInspector deviceId={deviceId} />}
        {view === "testing" && <ResponseTest deviceId={deviceId} />}
        {view === "collection" && <Collection deviceId={deviceId} />}
        {view === "datasets" && <Datasets selected={selected} onToggle={toggle} />}
        {view === "training" && <Training selectedSessions={selected} onTrained={clear} />}
        {view === "registry" && <Registry />}
        {view === "alarm" && <AlarmEvents deviceId={deviceId} />}
        {view === "settings" && <Settings />}

        <footer className="footnote" style={{ padding: "0 28px" }}>
          Ingest is device-key only; browser actions need a session. Physical actuation is
          disabled in every environment.
        </footer>
      </div>
    </div>
  );
}
