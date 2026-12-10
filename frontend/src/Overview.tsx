import { api } from "./api";
import { usePoll } from "./hooks";
import { Card, Empty, ErrorNote, Pill, SectionHead, Stat } from "./ui";

const SOCKETS = ["S1", "S2", "S3", "S4", "S5", "S6"];
const MODELS: Record<string, string> = { mq2: "MQ-2", mq5: "MQ-5", mq7: "MQ-7", mq8: "MQ-8", mq135: "MQ-135" };

export function Overview({ deviceId }: { deviceId: string }) {
  const devices = usePoll(() => api.devices(), 8000);
  const cfg = usePoll(() => api.config(), 10000);
  const models = usePoll(() => api.models(), 15000);
  const live = usePoll(() => api.live(deviceId), 5000, [deviceId]);

  if (devices.error) return <ErrorNote what="Overview" message={devices.error} />;
  if (!devices.data) return <p className="loading">loading fleet state</p>;

  const list = devices.data.devices;
  const active = models.data?.models.find((m) => m.active) ?? null;
  const sockets = cfg.data?.sockets ?? {};
  const sensorMap = cfg.data?.sensor_map ?? {};
  const l = live.data;
  const noData = !l;
  const stale = l?.stale ?? true;
  const synthetic = l?.source === "synthetic";

  const available = l
    ? Object.entries(l.quality)
        .filter(([k]) => k.endsWith("_mv"))
        .filter(([, q]) => q.status === "ok").length
    : 0;

  return (
    <section>
      <SectionHead
        title="Overview"
        sub="Environment status, connectivity and model readiness for the selected device."
        right={<Pill tone={stale ? "warn" : "ok"}>{noData ? "no data" : stale ? "stale" : "live"}</Pill>}
      />

      <div className="status-strip">
        <div>
          <span className="k">device</span>
          <span className="mono">{deviceId}</span>
        </div>
        <div>
          <span className="k">telemetry</span>
          {noData ? <Pill tone="warn">none received</Pill>
            : stale ? <Pill tone="warn">stale, detection suspended</Pill>
            : <Pill tone="ok">fresh</Pill>}
        </div>
        <div>
          <span className="k">source</span>
          {noData ? <span className="dim">unknown</span>
            : <Pill tone={synthetic ? "cyan" : "ok"}>{synthetic ? "simulated" : "physical"}</Pill>}
        </div>
        <div>
          <span className="k">model</span>
          {active ? <Pill tone="purple">#{active.id} active</Pill> : <Pill tone="warn">none active</Pill>}
        </div>
        <div>
          <span className="k">actuation</span>
          <Pill tone="neut">disabled</Pill>
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: 16 }}>
        <Stat label="Devices" value={list.length}
              hint={list.filter((d) => d.last_source === "physical").length + " physical"} />
        <Stat label="Sample age"
              value={noData ? "n/a" : `${l.sample_age_s.toFixed(1)}`} hint="s" />
        <Stat label="Sensors ok" value={`${available}/4`} hint="last sample" />
        <Stat label="Profile"
              value={<span style={{ fontSize: 15 }}>{cfg.data?.profile_id ?? "n/a"}</span>}
              hint={cfg.data?.profile_verified ? "verified" : "unverified"} />
      </div>

      <div className="grid-2">
        <Card title="Sensor sockets (PCB layout)"
              right={<Pill tone="warn">adc mapping unverified</Pill>}>
          <div className="socket-grid-3">
            {SOCKETS.map((s) => {
              const key = sockets[s];
              const reserved = key === "reserved";
              const sensor = key && !reserved ? sensorMap[key] : null;
              const q = sensor ? l?.quality[`${key}_mv`] : undefined;
              return (
                <div key={s} className={`socket${reserved ? " reserved" : ""}`}>
                  <b>{s}</b>
                  <span>{reserved ? "reserved, empty" : (MODELS[key] ?? key ?? "unconfigured")}</span>
                  {sensor && (
                    <span className="dim small" style={{ display: "block" }}>
                      channel {sensor.adc_channel != null ? `A${sensor.adc_channel}` : "n/a"}
                      {q ? ` / ${q.status}` : ""}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <p className="footnote">
            S5 is reserved and empty by design. S6 carries MQ-135 as a monitoring-only
            channel. Channel assignments follow the EasyEDA board design and are not
            measured yet.
            Which channel each socket reaches is proposed and still needs a bench measurement.
          </p>
        </Card>

        <Card title="Devices">
          {list.length === 0 ? (
            <Empty title="No device has sent telemetry">
              Start the simulator or connect the board. Nothing on this page is invented.
            </Empty>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Device</th><th>Source</th><th>Samples</th><th>Last seen</th></tr></thead>
                <tbody>
                  {list.map((d) => (
                    <tr key={d.device_id}>
                      <td className="mono">{d.device_id}</td>
                      <td><Pill tone={d.last_source === "physical" ? "ok" : "cyan"}>{d.last_source}</Pill></td>
                      <td className="mono">{d.samples}</td>
                      <td className="mono small">{new Date(d.last_seen).toLocaleTimeString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
