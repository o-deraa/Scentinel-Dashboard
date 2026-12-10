import { api } from "./api";
import { usePoll } from "./hooks";
import { Card, Empty, ErrorNote, Pill, SectionHead, Stat } from "./ui";
import { SensorChart, useHistory } from "./TrendChart";

const SOCKETS = ["S1", "S2", "S3", "S4", "S5", "S6"];
const COLS = [86, 210, 334];
const ROWS = [96, 206];

type SocketState = {
  id: string;
  sensorKey: string | null;
  reserved: boolean;
  name: string;
  addr: string | null;
  channel: string | null;
  mv: number | null;
};

const hex = (n: number | null | undefined) => (n == null ? null : `0x${n.toString(16).toUpperCase()}`);

function SocketBoard({ sockets }: { sockets: SocketState[] }) {
  return (
    <div className="board">
      <svg viewBox="0 0 420 308" role="img"
           aria-label={`Sensor socket array, 3 columns by 2 rows: ${sockets.map((s) => `${s.id} ${s.name}`).join(", ")}`}>
        <rect className="b-pcb" x="8" y="8" width="404" height="292" rx="7" />
        {[[20, 20], [400, 20], [20, 288], [400, 288]].map(([cx, cy]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4" fill="none" stroke="#2b3038" strokeWidth="1" />
        ))}
        {sockets.map((s, i) => {
          const cx = COLS[i % 3];
          const cy = ROWS[Math.floor(i / 3)];
          const meta = s.reserved ? "empty by design" : [s.addr, s.channel].filter(Boolean).join(" ");
          return (
            <g key={s.id} className={s.reserved ? "b-reserved" : ""}>
              <text className="b-silk" x={cx - 38} y={cy + 4} textAnchor="end">{s.id}</text>
              <circle className="b-can" cx={cx} cy={cy} r="26" />
              {!s.reserved && (
                <>
                  <circle className="b-can-inner" cx={cx} cy={cy} r="17" />
                  <path className="b-vent"
                        d={`M${cx - 10} ${cy - 4}h20M${cx - 10} ${cy + 1}h20M${cx - 10} ${cy + 6}h20`} />
                </>
              )}
              <text className="b-name" x={cx} y={cy + 44} textAnchor="middle">{s.name}</text>
              <text className="b-chan" x={cx} y={cy + 58} textAnchor="middle">
                {s.reserved ? meta : meta}
              </text>
              {!s.reserved && (
                <text className="b-value" x={cx} y={cy + 71} textAnchor="middle">
                  {s.mv == null ? "no reading" : `${Math.round(s.mv)} mV`}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function Overview({ deviceId, onSelect }: {
  deviceId: string;
  onSelect?: (id: string) => void;
}) {
  const devices = usePoll(() => api.devices(), 12000);
  const cfg = usePoll(() => api.config(), 15000);
  const models = usePoll(() => api.models(), 20000);
  const live = usePoll(() => api.live(deviceId), 6000, [deviceId]);
  const history = useHistory(deviceId);

  if (devices.error) return <ErrorNote what="Overview" message={devices.error} />;
  if (!devices.data) return <p className="loading">loading fleet state</p>;

  const list = devices.data.devices;
  const active = models.data?.models.find((m) => m.active) ?? null;
  const socketsCfg = cfg.data?.sockets ?? {};
  const sensorMap = cfg.data?.sensor_map ?? {};
  const l = live.data;
  const noData = !l;
  const stale = l?.stale ?? true;
  const synthetic = l?.source === "synthetic";
  const inFleet = list.some((d) => d.device_id === deviceId);

  const sockets: SocketState[] = SOCKETS.map((id) => {
    const key = socketsCfg[id];
    const reserved = !key || key === "reserved";
    const sensor = key && !reserved ? sensorMap[key] : undefined;
    return {
      id,
      sensorKey: key ?? null,
      reserved,
      name: reserved ? "reserved" : (key?.toUpperCase().replace("MQ", "MQ-") ?? "unconfigured"),
      addr: hex(sensor?.adc_address),
      channel: sensor?.adc_channel != null ? `A${sensor.adc_channel}` : null,
      mv: reserved ? null : l?.readings[`${key}_mv`] ?? null,
    };
  });

  const populated = sockets.filter((s) => !s.reserved);
  const available = populated.filter((s) => {
    const q = s.sensorKey ? l?.quality[`${s.sensorKey}_mv`] : undefined;
    return q?.status === "ok";
  }).length;

  const alarmState = noData ? "UNKNOWN" : l?.alarm.state ?? "UNKNOWN";
  const stateClass = alarmState === "ALARM" ? "s-alarm"
    : alarmState === "QUIET" ? "s-quiet" : active ? "s-unknown" : "s-nomodel";
  const stateNote = alarmState === "ALARM"
    ? "The model classified this sample as an alarm class. Virtual alarm only; no actuator is wired."
    : alarmState === "QUIET"
      ? "The model classified this sample as a quiet class. This is a classification verdict, not a safety certificate."
      : noData ? "No telemetry received yet, so no detection state exists."
        : active ? "No usable prediction for the latest sample. Unknown is not safe."
          : "No model is active. Train and activate a model to get detection states.";

  return (
    <section className="page">
      <SectionHead
        title="Overview"
        sub="Device identity, detection state, sensor acquisition and the physical socket array."
      />

      <div className="hero">
        <div className="hero-main">
          <span className="label">device</span>
          <div className="hero-device">{deviceId}</div>
          <div className="hero-meta">
            {!inFleet && <Pill tone="warn">not in fleet list</Pill>}
            {noData ? <Pill tone="warn">no telemetry</Pill>
              : stale ? <Pill tone="warn">stale, detection suspended</Pill>
              : <Pill tone="ok">telemetry arriving</Pill>}
            {!noData && <Pill tone={synthetic ? "cyan" : "ok"}>{synthetic ? "simulated" : "physical"}</Pill>}
            <span className="dim small mono">
              {l ? `${l.sample_age_s.toFixed(1)} s since last sample` : "no sample age"}
            </span>
          </div>

          <div className={`hero-state ${stateClass}`}>
            <span className="label">detection state</span>
            <p className="hero-state-value">{alarmState}</p>
            <p className="hero-state-note">{stateNote}</p>
          </div>
        </div>

        <div className="hero-side">
          <div className="hero-metrics">
            <Stat label="Sensors ok" value={`${available}/${populated.length}`} hint="last sample" />
            <Stat label="Devices" value={list.length}
                  hint={`${list.filter((d) => d.last_source === "physical").length} physical`} />
            <Stat label="Model" value={active ? `#${active.id}` : "none"} hint={active ? "active" : "no active model"} />
            <Stat label="Actuation" value="off" hint="virtual alarm only" />
          </div>
          <p className="dim small" style={{ margin: 0 }}>
            Profile {cfg.data?.profile_id ?? "n/a"}, {cfg.data?.profile_verified ? "verified" : "not physically verified"}.
          </p>
        </div>
      </div>

      <div className="grid-2">
        <Card title="Sensor acquisition"
              right={<Pill tone={available === populated.length ? "ok" : "warn"}>
                {available === populated.length ? "all nominal" : "check sensors"}
              </Pill>}>
          <div className="acq-list">
            {populated.map((s) => {
              const q = s.sensorKey ? l?.quality[`${s.sensorKey}_mv`] : undefined;
              const v = s.mv;
              return (
                <div className="acq-row" key={s.id}>
                  <span className="acq-name">{s.name}</span>
                  <span className="strip-cell">
                    {s.id} <span className="dim">{s.addr} {s.channel}</span>
                  </span>
                  <span className="acq-val">
                    {v == null ? "no reading" : `${Math.round(v)} mV`}
                    {"  "}
                    <span className={`status status-${q?.status ?? "unverified"}`}>
                      {q?.status === "ok" ? "ok" : q?.status === "warming_up" ? "warming up" : q?.status ?? "unverified"}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
          <p className="footnote">
            Each row states quality as text. A missing reading is never counted as healthy.
          </p>
        </Card>

        <Card title="Recent telemetry"
              right={<span className="dim small">{history.length} samples this session</span>}>
          <SensorChart points={history} hidden={new Set()} mode="abs" windowS={null} height={190} />
          <p className="footnote">
            Browser session only. The database does not serve historical windows to the chart.
          </p>
        </Card>
      </div>

      <Card title="Physical sensor array"
            right={<Pill tone="warn">channel mapping not measured</Pill>}>
        <div className="board-wrap">
          <SocketBoard sockets={sockets} />
          <ul className="board-notes">
            <li><b>Layout.</b> Three columns by two rows, matching the EasyEDA board outline.</li>
            <li><b>S5 is reserved and empty by design.</b> It is not a failed sensor.</li>
            <li><b>S6 carries MQ-135</b> as a monitoring-only channel; the classifier ignores it.</li>
            <li><b>ADC mapping</b> follows the board design and is still reference derived until it
              is measured on the bench.</li>
          </ul>
        </div>
      </Card>

      <Card title="Devices"
            right={<span className="dim small">state persists across pages</span>}>
        {list.length === 0 ? (
          <Empty title="No device has sent telemetry">
            Start the simulator or connect the board. Nothing on this page is invented.
          </Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Device</th><th>Source</th><th>Samples</th><th>Last seen</th><th>Profile</th><th /></tr></thead>
              <tbody>
                {list.map((d) => (
                  <tr key={d.device_id}>
                    <td className="mono">{d.device_id}</td>
                    <td><Pill tone={d.last_source === "physical" ? "ok" : "cyan"}>{d.last_source}</Pill></td>
                    <td className="mono">{d.samples}</td>
                    <td className="mono small">{new Date(d.last_seen).toLocaleTimeString()}</td>
                    <td className="mono small">{d.hardware_profile}</td>
                    <td style={{ textAlign: "right" }}>
                      {onSelect && d.device_id !== deviceId && (
                        <button onClick={() => onSelect(d.device_id)}>Select</button>
                      )}
                      {d.device_id === deviceId && <span className="dim small">selected</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </section>
  );
}
