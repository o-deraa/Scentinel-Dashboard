import { api } from "./api";
import { AlarmPanel } from "./AlarmPanel";
import { usePoll } from "./hooks";

const SENSORS = ["mq2", "mq5", "mq7", "mq8"];

export function Live({ deviceId }: { deviceId: string }) {
  const { data, error } = usePoll(() => api.live(deviceId), 1000, [deviceId]);

  if (error) return <p className="error">Live view: {error}</p>;
  if (!data) return <p>Waiting for telemetry...</p>;

  return (
    <section>
      <h2>Live detection</h2>
      <p className="sub">
        {data.device_id} - sample age {data.sample_age_s.toFixed(1)} s
        {data.stale ? " (STALE)" : ""} - source {data.source}
        {data.session ? ` - collecting "${data.session.label}" (${data.session.phase})` : ""}
      </p>

      {data.source === "synthetic" && (
        <p className="banner" role="note">Synthetic sample. Decisions here are a pipeline test, not a detection.</p>
      )}
      {data.stale && <p className="banner warn">No fresh samples. Detection is suspended, not "normal".</p>}

      <AlarmPanel deviceId={deviceId} alarm={data.alarm} />

      <div className="grid-2">
        <table>
          <thead><tr><th>Sensor</th><th>mV</th><th>Raw</th><th>Status</th></tr></thead>
          <tbody>
            {SENSORS.map((s) => {
              const q = data.quality[`${s}_mv`];
              return (
                <tr key={s}>
                  <td>{s}</td>
                  <td className="mono">{data.readings[`${s}_mv`] ?? "-"}</td>
                  <td className="mono">{q?.raw ?? "-"}</td>
                  <td><span className={`status status-${q?.status ?? "unverified"}`}>{q?.status ?? "unverified"}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="panel">
          <dl className="kv">
            <dt>Model</dt>
            <dd>{data.active_model ? `${data.active_model.name} (#${data.active_model.id})` : "none active"}</dd>
            <dt>Prediction (at ingest)</dt>
            <dd><span className={`status status-${data.prediction.status === "ready" ? "ok" : "unverified"}`}>{data.prediction.status}</span></dd>
            <dt>Label</dt>
            <dd>{data.prediction.label ?? "-"}</dd>
            <dt>Virtual decision</dt>
            <dd className={data.decision === "ALARM" ? "alarm" : ""}>{data.decision ?? "-"}</dd>
            <dt>Actuator</dt>
            <dd className="dim">disabled (no command sent)</dd>
          </dl>
          {!data.active_model && (
            <p className="banner warn">
              No model is active right now. New samples will report "no_model", never
              NORMAL; the prediction shown above was recorded when a model was active.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
