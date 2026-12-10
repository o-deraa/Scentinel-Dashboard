import { useMemo, useState } from "react";
import { api } from "./api";
import { AlarmPanel } from "./AlarmPanel";
import { usePoll } from "./hooks";
import { baselineOf, SensorChart, SENSORS, useHistory, type SensorKey } from "./TrendChart";
import { Card, Pill, SectionHead } from "./ui";
import { Icon } from "./Icon";

const STATUS_TEXT: Record<string, string> = {
  ok: "ok",
  warming_up: "warming up",
  missing: "no signal",
  invalid: "invalid signal",
  saturated: "saturated",
  flatline: "flatline",
  unverified: "unverified",
};

const PREDICTION_TEXT: Record<string, string> = {
  ready: "",
  no_model: "No active model",
  invalid_input: "Sensor input unusable",
  stale: "Telemetry stale",
};

function statusTone(status: string | undefined) {
  if (status === "ok") return "ok";
  if (status === "warming_up" || status === "unverified" || status == null) return "warn";
  return "bad";
}

const WINDOWS: { label: string; value: number | null }[] = [
  { label: "60 s", value: 60 },
  { label: "5 min", value: 300 },
  { label: "15 min", value: 900 },
  { label: "session", value: null },
];

export function Live({ deviceId }: { deviceId: string }) {
  const { data, error } = usePoll(() => api.live(deviceId), 3000, [deviceId]);
  const history = useHistory(deviceId);
  const [windowS, setWindowS] = useState<number | null>(300);
  const [mode, setMode] = useState<"abs" | "delta">("abs");
  const [hidden, setHidden] = useState<Set<SensorKey>>(new Set());

  const allKeys = SENSORS.map((s) => s.key);
  const baseline = useMemo(() => baselineOf(history, allKeys), [history]);

  if (error) {
    return (
      <section className="page">
        <SectionHead title="Live Monitoring" sub="Sensor trends, readings and detection for one device." />
        <div className="empty">
          <b>Nothing to show for {deviceId}</b>
          No telemetry has been stored for this device, or the API rejected the request.
          Pick a device from the list in the header, or check that the board is sending.
          <p className="error" role="alert" style={{ marginTop: 12 }}>{error}</p>
        </div>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="page">
        <SectionHead title="Live Monitoring" sub="Sensor trends, readings and detection for one device." />
        <p className="loading">waiting for the first sample from {deviceId}</p>
      </section>
    );
  }

  const synthetic = data.source === "synthetic";
  const toggle = (key: SensorKey) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const predictionText = data.prediction.status === "ready"
    ? data.prediction.label ?? "classified"
    : PREDICTION_TEXT[data.prediction.status] ?? data.prediction.status;

  return (
    <section className="page">
      <SectionHead
        title="Live Monitoring"
        sub={<>
          <span className="mono">{data.device_id}</span>
          <span className="dim"> / </span>
          sample {data.sample_age_s.toFixed(1)} s old
          <span className="dim"> / </span>
          {synthetic ? "synthetic source" : "physical source"}
          {data.session ? <> <span className="dim"> / </span> collecting {data.session.label}</> : null}
        </>}
        right={
          <div className="inline">
            {data.stale ? <Pill tone="warn">stale</Pill> : <Pill tone="ok">fresh</Pill>}
            <Pill tone={synthetic ? "cyan" : "ok"}>{synthetic ? "simulated" : "hardware"}</Pill>
          </div>
        }
      />

      {synthetic && (
        <p className="banner" role="note">
          Simulated sample. Values below are generated, not measured by a sensor. Decisions
          here test the pipeline only.
        </p>
      )}
      {data.stale && (
        <p className="banner warn" role="alert">
          No fresh telemetry. Detection is suspended, and this is not a safe reading.
        </p>
      )}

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
          <div className="spacer" />
          <div className="legend-row">
            {SENSORS.map((s) => (
              <button key={s.key} className={`legend-btn ${s.dash ? "dashline" : "plainline"}`}
                      aria-pressed={!hidden.has(s.key)} style={{ color: s.color }}
                      onClick={() => toggle(s.key)}>
                <i />{s.label}
              </button>
            ))}
          </div>
        </div>

        <SensorChart points={history} hidden={hidden} mode={mode} windowS={windowS} />

        <div className="chart-foot">
          <span>
            {history.length} samples received in this browser session. Not backfilled, gaps
            stay gaps.
          </span>
          <span className="baseline-note">
            {mode === "delta" && baseline
              ? `Baseline: first complete sample at ${new Date(baseline.t).toLocaleTimeString()}`
              : baseline ? "" : "Change from baseline needs one complete sample from every sensor."}
          </span>
        </div>
      </div>

      <div className="strip">
        <div className="strip-row strip-head">
          <span>Sensor</span><span>Reading</span>
          <span className="strip-cell raw">Raw</span>
          <span className="strip-cell status-cell">Quality</span>
          <span className="strip-cell age">Sample age</span>
          <span className="strip-cell source">Source</span>
        </div>
        {SENSORS.map((s) => {
          const q = data.quality[s.key];
          const v = data.readings[s.key];
          const tone = statusTone(q?.status);
          const label = STATUS_TEXT[q?.status ?? "unverified"] ?? q?.status;
          return (
            <div className="strip-row" key={s.key}>
              <span className="strip-name">
                {s.label}<small>{s.key === "mq135_mv" ? "monitoring only" : "core input"}</small>
              </span>
              <span className={`strip-value tone-${tone}`}>
                {v == null ? "n/a" : Math.round(v)}<span className="u">mV</span>
              </span>
              <span className="strip-cell raw">{q?.raw ?? "-"}</span>
              <span className={`strip-cell status-cell`}>
                <span className={`status status-${q?.status ?? "unverified"}`}>{label}</span>
              </span>
              <span className="strip-cell age">{q?.age_ms == null ? "-" : `${q.age_ms} ms`}</span>
              <span className="strip-cell source">{synthetic ? "synthetic" : "physical"}</span>
            </div>
          );
        })}
      </div>

      <p className="footnote" style={{ marginTop: -4 }}>
        MQ-135 on S6 is an additional monitoring channel. The SVM trains on the four core
        sensors only; MQ-135 readings are stored, not classified.
      </p>

      <div className="decision-grid">
        <Card title="Decision">
          <p className={`verdict ${data.decision === "ALARM" ? "v-alarm" : data.decision === "QUIET" ? "v-quiet" : "v-none"}`}>
            {data.decision === "ALARM" ? "Alarm class"
              : data.decision === "QUIET" ? "Quiet class" : "No verdict"}
          </p>
          <dl className="kv">
            <dt>Model</dt>
            <dd>{data.active_model ? `#${data.active_model.id} ${data.active_model.name}` : "none active"}</dd>
            <dt>Prediction</dt>
            <dd>{data.prediction.status === "ready"
              ? <Pill tone="purple">{predictionText}</Pill>
              : <Pill tone="warn">{predictionText}</Pill>}</dd>
            <dt>Actuation</dt><dd className="dim">disabled</dd>
          </dl>
          <p className="footnote">
            A quiet verdict means the model classified this sample as a quiet class. It is not
            a certified statement about air quality or fire risk.
          </p>
        </Card>

        <div><AlarmPanel deviceId={deviceId} alarm={data.alarm} /></div>
      </div>

      <details className="tech">
        <summary><Icon name="diagnostics" size={15} /> Technical details</summary>
        <dl className="kv">
          <dt>ADC</dt>
          <dd>{data.adc ? `${data.adc.model ?? "unknown"} / gain ${data.adc.gain ?? "n/a"} / FSR ${data.adc.fsr_mv ?? "n/a"} mV` : "not reported"}</dd>
          <dt>Supply</dt>
          <dd>{data.adc?.vdd_mv == null ? "input limit unknown, not measured" : `${data.adc.vdd_mv} mV`}</dd>
          <dt>Sample</dt>
          <dd>{data.sample_age_s.toFixed(2)} s old, {data.stale ? "stale" : "fresh"}</dd>
          <dt>Buffer</dt>
          <dd>{data.buffered ? "delivered from the server buffer" : "pushed live"}</dd>
          <dt>Prediction status</dt>
          <dd className="mono">{data.prediction.status}</dd>
          <dt>Alarm policy</dt>
          <dd>{data.alarm.policy.name} v{data.alarm.policy.version}</dd>
        </dl>
      </details>
    </section>
  );
}
