import { api } from "./api";
import { usePoll } from "./hooks";
import type { ChannelRegister } from "./types";

const SOURCE_LABEL: Record<string, string> = {
  physically_verified: "verified",
  reference_derived: "reference",
  proposed: "proposed",
  unconfigured: "unconfigured",
};

function ChannelRow({ reg }: { reg: ChannelRegister }) {
  return (
    <tr className={reg.mapped ? "" : "unmapped"} data-testid={`channel-${reg.adc}-${reg.channel}`}>
      <td>{reg.adc}</td>
      <td className="mono">{reg.address_hex}</td>
      <td className="mono">{reg.channel.toUpperCase()}</td>
      <td>{reg.sensor ?? <span className="dim">unmapped</span>}
        {reg.socket && <span className="dim small"> ({reg.socket})</span>}
      </td>
      <td><span className={`src src-${reg.sensor_source}`}>{SOURCE_LABEL[reg.sensor_source] ?? reg.sensor_source}</span></td>
      <td className="mono">{reg.raw ?? "-"}</td>
      <td className="mono">{reg.mv === null ? "-" : reg.mv.toFixed(0)}</td>
      <td><span className={`status status-${reg.status}`}>{reg.status}</span></td>
      <td>{reg.age_ms === null ? "-" : `${reg.age_ms} ms`}</td>
    </tr>
  );
}

export function ChannelInspector({ deviceId }: { deviceId: string }) {
  const { data, error } = usePoll(() => api.channels(deviceId), 4000, [deviceId]);

  if (error) return <p className="error">Channel inspector: {error}</p>;
  if (!data) return <p>Loading channels...</p>;

  const groups = new Map<string, ChannelRegister[]>();
  for (const ch of data.channels) {
    groups.set(ch.adc, [...(groups.get(ch.adc) ?? []), ch]);
  }

  return (
    <section>
      <header className="panel-head">
        <h2>Channel Inspector</h2>
        <p className="sub">
          {data.device_id} - profile {data.profile_id}{" "}
          {data.verified ? "(physically verified)" : "(not physically verified)"}
        </p>
      </header>

      {data.sample?.source === "synthetic" && (
        <p className="banner" role="note">
          Synthetic data. Proves the pipeline; not a measurement, never eligible for
          training or inference.
        </p>
      )}
      {data.sample?.stale && <p className="banner warn">Last sample is stale.</p>}
      {!data.sample && <p className="banner warn">No telemetry received yet.</p>}

      <dl className="adc-facts">
        <div><dt>ADC</dt><dd>{data.adc.model ?? "unconfigured"} ({data.adc.source})</dd></div>
        <div><dt>Gain</dt><dd>{data.adc.gain ?? "-"} / {data.adc.fsr_mv ?? "-"} mV FSR</dd></div>
        <div><dt>Rate</dt><dd>{data.adc.data_rate_sps ?? "-"} SPS x {data.adc.averaging ?? "-"}</dd></div>
        <div><dt>VDD</dt><dd>{data.adc.vdd_mv === null ? "unmeasured - input limit unknown" : `${data.adc.vdd_mv} mV`}</dd></div>
        <div><dt>Registers</dt><dd>{data.mapped_count} mapped of {data.register_count}</dd></div>
      </dl>

      {[...groups.entries()].map(([adc, rows]) => (
        <div key={adc} className="adc-block">
          <h3>{adc} <span className="mono">({rows[0]?.address_hex})</span></h3>
          <div className="table-wrap"><table>
            <thead><tr>
              <th>ADC</th><th>Addr</th><th>Ch</th><th>Sensor (socket)</th><th>Source</th>
              <th>Raw</th><th>mV</th><th>Status</th><th>Age</th>
            </tr></thead>
            <tbody>{rows.map((r) => <ChannelRow key={`${r.adc}-${r.channel}`} reg={r} />)}</tbody>
          </table></div>
        </div>
      ))}
      {data.reserved_sockets && data.reserved_sockets.length > 0 && (
        <p className="dim small">
          Reserved, unpopulated sockets:{" "}
          {data.reserved_sockets.map((r) => r.socket).join(", ")}. Empty by design,
          not missing sensors.
        </p>
      )}
      <p className="footnote">
        Millivolts come from the configured gain, not from a measured supply.
        No ppm conversion exists in this pipeline.
      </p>
    </section>
  );
}
