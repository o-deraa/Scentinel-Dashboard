import { useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { seedHistory } from "./history";
import { AlarmPanel } from "./AlarmPanel";
import { usePoll } from "./hooks";
import { baselineOf, MiniSpark, SensorChart, SENSORS, useHistory, type SensorKey } from "./TrendChart";
import { INSTALLED, INSTALLED_KEYS, QUALITY_TEXT, qualityTone, socketLabels } from "./sensors";
import { Empty, Info, PageHeader, Panel, Pill, Spec } from "./ui";
import { Icon } from "./Icon";
import { SkeletonChart, SkeletonTiles, SlowNote, useSlow } from "./loading";
import { ago } from "./time";

const PREDICTION_TEXT: Record<string, string> = {
  ready: "",
  no_model: "No active model",
  invalid_input: "Sensor input unusable",
  stale: "Telemetry stale",
};

const WINDOWS: { label: string; value: number | null }[] = [
  { label: "60 s", value: 60 },
  { label: "5 min", value: 300 },
  { label: "15 min", value: 900 },
  { label: "session", value: null },
];

// Overview and Live Monitoring were two screens describing one situation. They
// are one page now: verdict first, then the readings that produced it, then the
// decision and the alarm, then the fleet.
export function Monitor({ deviceId, onSelect }: {
  deviceId: string;
  onSelect?: (id: string) => void;
}) {
  const live = usePoll(() => api.live(deviceId), 3000, [deviceId]);
  const cfg = usePoll(() => api.config(), 20000);
  const devices = usePoll(() => api.devices(), 12000);
  const models = usePoll(() => api.models(), 20000);
  const history = useHistory(deviceId);
  const slow = useSlow(2500, deviceId);

  const [windowS, setWindowS] = useState<number | null>(300);
  const [mode, setMode] = useState<"abs" | "delta">("abs");
  const [hidden, setHidden] = useState<Set<SensorKey>>(new Set());

  const baseline = useMemo(() => baselineOf(history, INSTALLED_KEYS), [history]);
  const sockets = socketLabels(cfg.data ?? undefined);

  // Backfill the trend from stored samples. The socket only carries what
  // happens while this tab is open, so a reload used to start with a blank
  // chart. The poll is slow on purpose; fresh frames still arrive over the
  // socket as they happen.
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await api.series(deviceId, 300);
        if (!alive) return;
        seedHistory(deviceId, res.samples.map((s) => ({
          t: Date.parse(s.at),
          values: s.readings,
          source: s.source,
          seq: s.seq,
          quality: s.quality,
        })));
      } catch { /* the chart still fills from the socket */ }
    };
    void load();
    const timer = window.setInterval(load, 20000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [deviceId]);

  if (live.error) {
    return (
      <section className="page page--wide">
        <PageHeader title="Overview" right={<Pill tone="bad">unavailable</Pill>} />
        <div className="empty">
          <b>Nothing to show for {deviceId}</b>
          This device has no stored telemetry, or the request was rejected.
          <p className="error" role="alert" style={{ marginTop: 10 }}>{live.error}</p>
        </div>
      </section>
    );
  }

  const data = live.data;
  if (!data) {
    return (
      <section className="page page--wide" aria-busy="true">
        <PageHeader title="Overview" right={<Pill tone="warn">loading</Pill>} />
        <SkeletonTiles n={5} min={190} />
        <SkeletonChart height={260} />
        {slow && <SlowNote>Still loading. The device may be offline or sending delayed telemetry.</SlowNote>}
      </section>
    );
  }

  const activeModel = models.data?.models.find((m) => m.active) ?? null;
  const synthetic = data.source === "synthetic";
  const alarmState = data.alarm.state;
  const populated = INSTALLED.filter((s) => !s.note.includes("not in classifier"));
  const okNow = INSTALLED.filter((s) => data.quality[s.key]?.status === "ok").length;
  const stateClass = alarmState === "ALARM" ? "is-alarm" : alarmState === "QUIET" ? "" : "is-unknown";
  const stateTone = alarmState === "ALARM" ? "v-alarm" : alarmState === "QUIET" ? "v-quiet" : "v-unknown";
  const stateNote = alarmState === "ALARM"
    ? "The active model put this sample in a fire class. Alarm actuation is virtual; no siren is wired."
    : alarmState === "QUIET"
      ? "This sample was classified as a quiet class. A quiet verdict is not a false-alarm certificate."
      : activeModel
        ? "No usable prediction for the latest sample. Unknown is not safe."
        : "No model active. Train one to get detection states.";
  const predictionText = data.prediction.status === "ready"
    ? data.prediction.label ?? "classified"
    : PREDICTION_TEXT[data.prediction.status] ?? data.prediction.status;
  const fleet = devices.data?.devices ?? [];

  const toggle = (key: SensorKey) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  return (
    <section className="page page--wide">
      <div className={`verdict-band ${stateClass}`}>
        <div>
          <div className="verdict-id">
            <span className="label">device</span>
            <h1 className="mono">{data.device_id}</h1>
            {data.stale ? <Pill tone="warn">stale</Pill> : <Pill tone="ok">receiving</Pill>}
            <Pill tone={synthetic ? "ember" : "neut"}>{synthetic ? "simulated" : "physical"}</Pill>
            {data.session && <Pill tone="warn">recording {data.session.label}</Pill>}
          </div>
          <p className={`verdict-state ${stateTone}`}>{alarmState}</p>
          <p className="verdict-note">{stateNote}</p>
          {data.stale && (
            <p className="banner warn" role="alert" style={{ marginTop: 12, marginBottom: 0 }}>
              Detection suspended. The readings below are the last received sample, not current air.
            </p>
          )}
        </div>

        <div className="verdict-side">
          <Spec items={[
            { k: "Sensors ok", v: `${okNow}/${INSTALLED.length}`, big: true },
            { k: "Sample age", v: ago(data.sample_age_s * 1000), big: false },
            { k: "Model", v: activeModel ? `#${activeModel.id}` : "none", big: false },
            { k: "Pump (GPIO10)", v: (data.pump?.reported_state ?? data.pump?.desired_state ?? "off").toUpperCase(), big: false },
          ]} />
          <div className="dim small">
            {cfg.data?.profile_id ?? "profile unavailable"} /{" "}
            {cfg.data?.profile_verified ? "verified" : "unverified mapping"}
          </div>
        </div>
      </div>

      <div className="chart-panel">
        <div className="chart-toolbar">
          <div className="seg" role="group" aria-label="Chart scale">
            <button aria-pressed={mode === "abs"} onClick={() => setMode("abs")}>absolute mV</button>
            <button aria-pressed={mode === "delta"} disabled={!baseline}
                    title={baseline ? "Shift from the first complete sample in this browser session"
                                    : "A baseline needs one complete sample from every sensor"}
                    onClick={() => setMode("delta")}>
              change from baseline
            </button>
          </div>
          <div className="seg" role="group" aria-label="Time window">
            {WINDOWS.map((w) => (
              <button key={w.label} aria-pressed={windowS === w.value}
                      onClick={() => setWindowS(w.value)}>{w.label}</button>
            ))}
          </div>
        </div>

        <div className="chart-legend" aria-label="Chart legend">
          <span className="legend-label">Legend</span>
          <div className="legend-row">
            {SENSORS.map((s) => (
              <button key={s.key} className={`legend-btn ${s.dash ? "dashline" : "plainline"}`}
                      aria-pressed={!hidden.has(s.key)} style={{ color: s.color }}
                      title={`${s.label}: click to hide or show this line`}
                      onClick={() => toggle(s.key)}>
                <i />{s.label}
              </button>
            ))}
            <span className="legend-note">Y axis: millivolts (mV) · click a name to toggle its line</span>
          </div>
        </div>

        <SensorChart points={history} hidden={hidden} mode={mode} windowS={windowS} height={260} />

        <div className="chart-foot">
          <span>{history.length} samples loaded (stored telemetry + live socket)</span>
          <span className="baseline-note">
            {mode === "delta" && baseline
              ? `Baseline ${new Date(baseline.t).toLocaleTimeString()}`
              : baseline ? "" : "Change from baseline needs one complete sample."}
          </span>
        </div>
      </div>

      <div className="sensor-grid">
        {INSTALLED.map(({ key, label, note }) => {
          const q = data.quality[key];
          const v = data.readings[key];
          const tone = qualityTone(q?.status);
          const base = baseline?.values[key];
          const delta = base != null && v != null ? v - base : null;
          return (
            <article key={key} className={`sensor-card tone-${tone}${data.stale ? " stale" : ""}`}>
              <header>
                <span className="sensor-name">
                  {label}{sockets[key] && <small className="socket-tag">{sockets[key]}</small>}
                </span>
                <span className={`status status-${q?.status ?? "unverified"}`}>
                  {QUALITY_TEXT[q?.status ?? "unverified"] ?? q?.status}
                </span>
              </header>
              <div className="sensor-value">
                {v == null ? "n/a" : Math.round(v)}<span className="unit">mV</span>
              </div>
              <div className="sensor-raw mono">
                {note} / raw {q?.raw ?? "-"}
              </div>
              <MiniSpark points={history} sensor={key} />
              <div className="sensor-delta mono">
                {delta == null ? (note.includes("monitoring") ? "monitoring only" : "no baseline")
                  : `${delta > 0 ? "+" : ""}${delta.toFixed(0)} mV from baseline`}
              </div>
            </article>
          );
        })}
        {[
          { key: "temperature_c", label: "Temp", unit: "°C", gpio: cfg.data?.dht11?.gpio ?? 2 },
          { key: "humidity_rh", label: "Humidity", unit: "%RH", gpio: cfg.data?.dht11?.gpio ?? 2 },
        ].map(({ key, label, unit, gpio }) => {
          const q = data.quality[key];
          const v = data.readings[key];
          const tone = qualityTone(q?.status);
          return (
            <article key={key} className={`sensor-card tone-${tone}${data.stale ? " stale" : ""}`}>
              <header>
                <span className="sensor-name">
                  {label}<small className="socket-tag">DHT11 · GPIO{gpio}</small>
                </span>
                <span className={`status status-${q?.status ?? "unverified"}`}>
                  {QUALITY_TEXT[q?.status ?? "unverified"] ?? q?.status}
                </span>
              </header>
              <div className="sensor-value">
                {v == null ? "n/a" : v.toFixed(1)}<span className="unit">{unit}</span>
              </div>
              <div className="sensor-raw mono">age {q?.age_ms == null ? "-" : `${q.age_ms} ms`}</div>
              <div className="sensor-delta mono">environment feature for the classifier</div>
            </article>
          );
        })}
      </div>

      <div className="detect">
        <Panel title="Decision">
          <p className={`verdict ${data.decision === "ALARM" ? "v-alarm" : data.decision === "QUIET" ? "v-quiet" : "v-none"}`}>
            {data.decision === "ALARM" ? "Alarm class"
              : data.decision === "QUIET" ? "Quiet class" : "No verdict"}
          </p>
          <dl className="kv">
            <dt>Model</dt>
            <dd>{data.active_model ? `#${data.active_model.id} ${data.active_model.name}` : "none active"}</dd>
            <dt>Prediction</dt>
            <dd>{data.prediction.status === "ready"
              ? <Pill tone="violet">{predictionText}</Pill>
              : <Pill tone="warn">{predictionText}</Pill>}</dd>
            <dt>Pump (GPIO{data.pump?.gpio ?? 10})</dt>
            <dd>
              <Pill tone={(data.pump?.reported_state ?? data.pump?.desired_state) === "on" ? "ok" : "neut"}>
                {(data.pump?.reported_state ?? data.pump?.desired_state ?? "off").toUpperCase()}
              </Pill>
              {data.pump?.linked_session_id ? <span className="dim small"> (session #{data.pump.linked_session_id})</span> : null}
            </dd>
            <dt>Alarm actuation</dt><dd className="dim">disabled (virtual only)</dd>
          </dl>
          <Info label="How to read a verdict">
            A quiet verdict means the model classified this sample as a quiet class. It is not
            a certified statement about air quality or fire risk.
          </Info>
        </Panel>

        <div><AlarmPanel deviceId={deviceId} alarm={data.alarm} /></div>
      </div>

      <Panel title="Device fleet" right={<span className="dim small">{fleet.length} in fleet</span>}>
        {fleet.length === 0 ? (
          <Empty title="No device has sent telemetry">
            Start the simulator or connect the board to populate the fleet.
          </Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Device</th><th>Source</th><th className="num">Samples</th>
                  <th>Last seen</th><th>Profile</th><th />
                </tr>
              </thead>
              <tbody>
                {fleet.map((d) => (
                  <tr key={d.device_id}>
                    <td className="mono">{d.device_id}</td>
                    <td><Pill tone={d.last_source === "physical" ? "ok" : "ember"}>{d.last_source}</Pill></td>
                    <td className="mono num">{d.samples}</td>
                    <td className="mono small">{ago(Date.now() - Date.parse(d.last_seen))}</td>
                    <td className="mono small">{d.hardware_profile}</td>
                    <td style={{ textAlign: "right" }}>
                      {onSelect && d.device_id !== deviceId
                        ? <button onClick={() => onSelect(d.device_id)}>Select</button>
                        : <span className="dim small">selected</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <details className="tech">
        <summary><Icon name="diagnostics" size={15} /> Technical details</summary>
        <dl className="kv">
          <dt>ADC</dt>
          <dd>{data.adc ? `${data.adc.model ?? "unknown"} / gain ${data.adc.gain ?? "n/a"} / FSR ${data.adc.fsr_mv ?? "n/a"} mV` : "not reported"}</dd>
          <dt>Supply</dt>
          <dd>{data.adc?.vdd_mv == null ? "unmeasured, input limit unknown" : `${data.adc.vdd_mv} mV`}</dd>
          <dt>Sample</dt>
          <dd>{data.sample_age_s.toFixed(2)} s old, {data.stale ? "stale" : "fresh"}</dd>
          <dt>Delivery</dt>
          <dd>{data.buffered ? "server buffer" : "live push"}</dd>
          <dt>Prediction status</dt>
          <dd className="mono">{data.prediction.status}</dd>
          <dt>Alarm policy</dt>
          <dd>{data.alarm.policy.name} v{data.alarm.policy.version}</dd>
          <dt>Pump driver</dt>
          <dd className="mono">
            GPIO {data.pump?.gpio ?? 10} ({(data.pump?.active_level ?? "high").toUpperCase()}) / desired {data.pump?.desired_state ?? "off"} / reported {data.pump?.reported_state ?? "unknown"} / {data.pump?.reason ?? "-"}
          </dd>
        </dl>
        <p className="footnote">
          The three sensors the classifier uses most are MQ-2 (smoke, LPG), MQ-5 (natural gas) and MQ-7
          (carbon monoxide). MQ-135 is recorded but stays out of the feature set.
        </p>
      </details>
    </section>
  );
}
