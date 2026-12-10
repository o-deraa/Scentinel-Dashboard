import { useEffect, useState } from "react";
import { api, authToken, wsUrl } from "./api";
import { ChannelInspector } from "./ChannelInspector";
import { Collection } from "./Collection";
import { Datasets, useDatasetSelection } from "./Datasets";
import { Live } from "./Live";
import { Models } from "./Models";
import { ProfilePanel } from "./ProfilePanel";
import { ResponseTest } from "./ResponseTest";
import { Login } from "./Login";
import { useAuth } from "./auth";

const TABS = ["Live", "Channels", "Response", "Collect", "Datasets", "Models", "Profile"] as const;
type Tab = (typeof TABS)[number];

export function App() {
  const auth = useAuth();
  const [deviceId, setDeviceId] = useState("scentinel-sim");
  const [tab, setTab] = useState<Tab>("Live");
  const [wsState, setWsState] = useState("closed");
  const [lastEvent, setLastEvent] = useState<string>("");
  const [backend, setBackend] = useState<"unknown" | "ok" | "down">("unknown");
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
        // Hybrid backend expects the token in the first frame: query strings
        // end up in access logs, so it never goes in the URL.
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

  if (!ready) {
    return <main className="centered"><p className="dim">Restoring session...</p></main>;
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
        <button onClick={() => window.location.reload()}>Retry</button>
      </main>
    );
  }

  return (
    <main>
      <header className="topbar">
        <div>
          <h1>Scentinel</h1>
          <p className="sub">
            Electronic nose bring-up and research console. Detection needs an active,
            compatible SVM model; actuator output is disabled.
          </p>
        </div>
        <div className="who">
          <span className="dim small">{auth.configured ? auth.email : "local dev"}</span>
          {auth.configured && (
            <button className="link" onClick={() => void auth.signOut()}>Sign out</button>
          )}
        </div>
      </header>

      {auth.error && <p className="error" role="alert">{auth.error}</p>}

      <div className="row">
        <label>Device
          <input value={deviceId} onChange={(e) => setDeviceId(e.target.value)} />
        </label>
        <span className={`status ${wsState === "open" ? "status-ok" : "status-unverified"}`}>
          ws: {wsState}
        </span>
        <span className="dim small">{lastEvent}</span>
      </div>

      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t} className={tab === t ? "tab active" : "tab"} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>

      {tab === "Live" && <Live deviceId={deviceId} />}
      {tab === "Channels" && <ChannelInspector deviceId={deviceId} />}
      {tab === "Response" && <ResponseTest deviceId={deviceId} />}
      {tab === "Collect" && <Collection deviceId={deviceId} />}
      {tab === "Datasets" && <Datasets selected={selected} onToggle={toggle} />}
      {tab === "Models" && <Models selectedSessions={selected} onTrained={clear} />}
      {tab === "Profile" && <ProfilePanel />}

      <footer className="footnote">
        {auth.configured
          ? "Authenticated via Supabase. Ingest stays device-key only; actuation is disabled."
          : "Local dev mode. Device key authentication for ingest; no internet exposure."}
      </footer>
    </main>
  );
}
