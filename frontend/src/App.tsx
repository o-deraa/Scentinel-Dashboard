import { useEffect, useState } from "react";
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

type View =
  | "overview" | "live" | "diagnostics" | "testing" | "collection"
  | "datasets" | "training" | "registry" | "alarm" | "settings";

const NAV: { group: string; items: { id: View; label: string; glyph: string }[] }[] = [
  {
    group: "Monitor",
    items: [
      { id: "overview", label: "Overview", glyph: "◈" },
      { id: "live", label: "Live Monitoring", glyph: "▤" },
      { id: "diagnostics", label: "Diagnostics", glyph: "⌁" },
      { id: "testing", label: "Sensor Testing", glyph: "◉" },
    ],
  },
  {
    group: "Research",
    items: [
      { id: "collection", label: "Data Collection", glyph: "⊕" },
      { id: "datasets", label: "Datasets", glyph: "▦" },
      { id: "training", label: "SVM Training", glyph: "△" },
      { id: "registry", label: "Model Registry", glyph: "◫" },
    ],
  },
  {
    group: "System",
    items: [
      { id: "alarm", label: "Alarm & Events", glyph: "!" },
      { id: "settings", label: "Settings", glyph: "⚙" },
    ],
  },
];

export function App() {
  const auth = useAuth();
  const [deviceId, setDeviceId] = useState("scentinel-sim");
  const [view, setView] = useState<View>("overview");
  const [wsState, setWsState] = useState("closed");
  const [lastEvent, setLastEvent] = useState<string>("");
  const [backend, setBackend] = useState<"unknown" | "ok" | "down">("unknown");
  const [navOpen, setNavOpen] = useState(false);
  const { selected, toggle, clear } = useDatasetSelection();

  const gated = auth.configured && !auth.session;
  const ready = auth.ready;

  useEffect(() => {
    if (!ready || gated) return;
    let cancelled = false;
    api.config().then(() => { if (!cancelled) setBackend("ok"); })
      .catch(() => { if (!cancelled) setBackend("down"); });
    return () => { cancelled = true; };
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
            setLastEvent(`${msg.device_id} seq ${msg.sample.seq} @ ${new Date().toLocaleTimeString()}`);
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
        <h1>Scentinel</h1>
        <p className="error" role="alert">Backend unreachable. Start it and reload.</p>
        <p className="dim small">
          The dashboard cannot read telemetry or authenticate actions without the API.
        </p>
        <button className="primary" onClick={() => window.location.reload()}>Retry</button>
      </main>
    );
  }

  return (
    <div className={`shell${navOpen ? " nav-open" : ""}`}>
      <header className="mobile-bar">
        <button className="nav-toggle" aria-expanded={navOpen} aria-label="Toggle navigation"
                onClick={() => setNavOpen((v) => !v)}>
          {navOpen ? "close" : "menu"}
        </button>
        <span className="brand-mini">Scentinel</span>
        <span className={`status ${wsState === "open" ? "status-ok" : "status-warning"}`}>
          ws
        </span>
      </header>

      <aside className="sidebar">
        <div className="brand"><b>Scentinel</b><span>v0.5</span></div>
        <div className="brand-sub">electronic nose console</div>

        {NAV.map(({ group, items }) => (
          <div key={group} className="nav-group">
            <div className="nav-label">{group}</div>
            {items.map((item) => (
              <button key={item.id}
                      className={`nav-item${view === item.id ? " active" : ""}`}
                      onClick={() => go(item.id)}>
                <span className="nav-glyph">{item.glyph}</span>{item.label}
              </button>
            ))}
          </div>
        ))}

        <div className="side-foot">
          <span className={`status ${wsState === "open" ? "status-ok" : "status-warning"}`}>
            ws {wsState}
          </span>
          <div className="dim small" style={{ marginTop: 8 }}>
            {auth.configured ? auth.email : "local dev"}
          </div>
          {auth.configured && (
            <button className="link" style={{ marginTop: 4 }}
                    onClick={() => void auth.signOut()}>Sign out</button>
          )}
        </div>
      </aside>

      <main className="content">
        <div className="topline">
          <div className="device-picker">
            <label htmlFor="device">device</label>
            <input id="device" value={deviceId}
                   onChange={(e) => setDeviceId(e.target.value)} />
          </div>
          <div className="who">
            <span className="dim small">{lastEvent}</span>
            {!auth.configured && <span className="pill pill-warn">dev auth</span>}
          </div>
        </div>

        {auth.error && <p className="banner bad" role="alert">{auth.error}</p>}

        {view === "overview" && <Overview deviceId={deviceId} />}
        {view === "live" && <Live deviceId={deviceId} />}
        {view === "diagnostics" && <ChannelInspector deviceId={deviceId} />}
        {view === "testing" && <ResponseTest deviceId={deviceId} />}
        {view === "collection" && <Collection deviceId={deviceId} />}
        {view === "datasets" && <Datasets selected={selected} onToggle={toggle} />}
        {view === "training" && <Training selectedSessions={selected} onTrained={clear} />}
        {view === "registry" && <Registry />}
        {view === "alarm" && <AlarmEvents deviceId={deviceId} />}
        {view === "settings" && <Settings />}

        <footer className="footnote">
          Ingest is device-key only; browser actions need a session. Physical actuation is
          disabled in every environment.
        </footer>
      </main>
    </div>
  );
}
