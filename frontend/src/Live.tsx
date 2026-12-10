import { api } from "./api";
import { AlarmPanel } from "./AlarmPanel";
import { usePoll } from "./hooks";
import { useHistory, Sparkline, TrendChart } from "./TrendChart";
import { Card, ErrorNote, Pill, SectionHead } from "./ui";

const SENSORS = [
  { key: "mq2", label: "MQ-2", note: "combustible gas" },
  { key: "mq5", label: "MQ-5", note: "LPG, natural gas" },
  { key: "mq7", label: "MQ-7", note: "carbon monoxide" },
  { key: "mq8", label: "MQ-8", note: "hydrogen" },
  { key: "mq135", label: "MQ-135", note: "air quality, monitoring only" },
];

const STATUS_TEXT: Record<string, string> = {
  ok: "ok",
  warming_up: "warming up",
  missing: "no signal",
  invalid: "invalid signal",
  saturated: "saturated",
  flatline: "flatline",
  unverified: "unverified",
};

function statusTone(status: string | undefined) {
  if (status === "ok") return "ok";
  if (status === "warming_up" || status === "unverified" || status == null) return "warn";
  return "bad";
}

export function Live({ deviceId }: { deviceId: string }) {
  const { data, error } = usePoll(() => api.live(deviceId), 3000, [deviceId]);
  const history = useHistory(deviceId);

  if (error) return <ErrorNote what="Live monitoring" message={error} />;
  if (!data) {
    return <p className="loading">waiting for the first sample from {deviceId}</p>;
  }

  const synthetic = data.source === "synthetic";
  const sensorValues = (key: string) => history.map((p) => p.values[`${key}_mv`] ?? null);

  return (
    <section>
      <SectionHead
        title="Live Monitoring"
        sub={<>
          {data.device_id} <span className="dim">/</span>{" "}
          sample {data.sample_age_s.toFixed(1)} s old{" "}
          <span className="dim">/</span>{" "}
          {synthetic ? "synthetic source" : "physical source"}
          {data.session ? <> <span className="dim">/</span> collecting {data.session.label}</> : null}
        </>}
        right={
          <div className="inline">
            {data.stale
              ? <Pill tone="warn">stale</Pill>
              : <Pill tone="ok">fresh</Pill>}
            <Pill tone={synthetic ? "cyan" : "ok"}>{synthetic ? "simulated" : "hardware"}</Pill>
            <Pill tone={data.prediction.status === "ready" ? "purple" : "neut"}>
              {data.prediction.label ?? "no decision"}
            </Pill>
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
        <p className="banner warn">
          No fresh telemetry. Detection is suspended; this is not a safe reading.
        </p>
      )}

      <div className="sensor-grid">
        {SENSORS.map(({ key, label, note }) => {
          const q = data.quality[`${key}_mv`];
          const v = data.readings[`${key}_mv`];
          const tone = statusTone(q?.status);
          return (
            <article key={key} className={`sensor-card tone-${tone}`}>
              <header>
                <span className="sensor-name">{label}</span>
                <span className={`status status-${q?.status ?? "unverified"}`}>
                  {STATUS_TEXT[q?.status ?? "unverified"] ?? q?.status}
                </span>
              </header>
              <div className="sensor-value">
                {v == null ? "n/a" : Math.round(v)}
                <span className="unit">mV</span>
              </div>
              <div className="sensor-sub">{note}</div>
              <Sparkline values={sensorValues(key)} />
              <div className="sensor-raw mono">
                raw {q?.raw ?? "n/a"} <span className="dim">/</span> age {q?.age_ms ?? "n/a"} ms
              </div>
            </article>
          );
        })}
      </div>

      <p className="footnote" style={{ marginTop: -6 }}>
        MQ-135 on S6 is an additional monitoring channel. The SVM still trains on the
        four core sensors only; its readings are stored, not classified.
      </p>

      <Card title="Sensor trend"
            right={<span className="dim small">browser session, {history.length} samples</span>}>
        <TrendChart points={history} />
      </Card>

      <div className="grid-2">
        <Card title="Decision">
          <dl className="kv">
            <dt>Model</dt>
            <dd>{data.active_model ? `#${data.active_model.id} ${data.active_model.name}` : "none active"}</dd>
            <dt>Prediction</dt>
            <dd>{data.prediction.status === "ready"
              ? <Pill tone="purple">{data.prediction.label}</Pill>
              : <Pill tone="warn">{data.prediction.status}</Pill>}</dd>
            <dt>Verdict</dt>
            <dd>{data.decision === "ALARM"
              ? <Pill tone="bad">alarm class</Pill>
              : data.decision === "QUIET" ? <Pill tone="ok">quiet class</Pill>
              : <Pill tone="neut">no verdict</Pill>}</dd>
            <dt>Actuation</dt><dd className="dim">disabled</dd>
          </dl>
          <p className="footnote">
            A quiet verdict means the model classified this sample as a quiet class. It is
            not a certified statement about air quality or fire risk.
          </p>
        </Card>

        <div><AlarmPanel deviceId={deviceId} alarm={data.alarm} /></div>
      </div>
    </section>
  );
}
