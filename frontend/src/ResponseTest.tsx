import { useState } from "react";
import { api } from "./api";
import { usePoll } from "./hooks";
import { Sparkline } from "./Sparkline";

const SENSORS = ["mq2", "mq5", "mq7", "mq8"];

export function ResponseTest({ deviceId }: { deviceId: string }) {
  const [sensor, setSensor] = useState("mq2");
  const [duration, setDuration] = useState(30);
  const [baseline, setBaseline] = useState(5);
  const [testId, setTestId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, error: pollError } = usePoll(
    () => (testId === null ? Promise.resolve(null) : api.responseTest(testId)),
    1000, [testId]);

  const downloadCsv = async () => {
    if (!data) return;
    try {
      setError(null);
      await api.downloadResponseCsv(data.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "download failed");
    }
  };

  const start = async () => {
    try {
      setError(null);
      const r = await api.startResponseTest(deviceId, sensor, duration, baseline);
      setTestId(r.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "could not start test");
    }
  };

  return (
    <section>
      <h2>Sensor response test</h2>
      <p className="sub">
        Baseline is recorded first; the analysis is descriptive only. Nothing here
        calibrates or converts to ppm.
      </p>

      <div className="row">
        <label>Sensor
          <select value={sensor} onChange={(e) => setSensor(e.target.value)}>
            {SENSORS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>Baseline (s)<input type="number" min={0} max={60} value={baseline}
          onChange={(e) => setBaseline(Number(e.target.value))} /></label>
        <label>Duration (s)<input type="number" min={5} max={600} value={duration}
          onChange={(e) => setDuration(Number(e.target.value))} /></label>
        <button onClick={start}>Start test</button>
      </div>
      {error && <p className="error">{error}</p>}
      {pollError && <p className="error">{pollError}</p>}

      {data && (
        <>
          <p className="sub">
            Test #{data.id} - {data.sensor} - {data.status} - {Math.round(data.elapsed_ms / 1000)} s elapsed
            {" - "}<button className="link" onClick={downloadCsv}>CSV</button>
          </p>
          <Sparkline points={data.points}
            band={data.analysis.band_low_mv != null && data.analysis.band_high_mv != null
              ? { low: data.analysis.band_low_mv, high: data.analysis.band_high_mv } : undefined} />

          <div className="grid-2">
            <div className="table-wrap"><table>
              <thead><tr><th>Stat</th><th>Baseline</th><th>Exposure</th></tr></thead>
              <tbody>
                <tr><td>n</td><td>{data.analysis.baseline.n}</td><td>{data.analysis.exposure?.n ?? "-"}</td></tr>
                <tr><td>min</td><td>{data.analysis.baseline.min ?? "-"}</td><td>{data.analysis.exposure?.min ?? "-"}</td></tr>
                <tr><td>max</td><td>{data.analysis.baseline.max ?? "-"}</td><td>{data.analysis.exposure?.max ?? "-"}</td></tr>
                <tr><td>mean</td><td>{data.analysis.baseline.mean ?? "-"}</td><td>{data.analysis.exposure?.mean ?? "-"}</td></tr>
                <tr><td>std</td><td>{data.analysis.baseline.std ?? "-"}</td><td>{data.analysis.exposure?.std ?? "-"}</td></tr>
              </tbody>
            </table></div>
            <div className="panel">
              <dl className="kv">
                <dt>Detail</dt><dd>{data.analysis.detail}</dd>
                <dt>Band</dt><dd>{data.analysis.band_low_mv ?? "-"} .. {data.analysis.band_high_mv ?? "-"} mV</dd>
                <dt>Response</dt>
                <dd>{data.analysis.response ? `${data.analysis.response.t_ms} ms, +${data.analysis.response.delta_mv} mV` : "not detected"}</dd>
                <dt>Peak</dt><dd>{data.analysis.peak ? `${data.analysis.peak.mv} mV @ ${data.analysis.peak.t_ms} ms` : "-"}</dd>
                <dt>Trough</dt><dd>{data.analysis.trough ? `${data.analysis.trough.mv} mV` : "-"}</dd>
                <dt>Recovery</dt>
                <dd>{data.analysis.recovery ? `${data.analysis.recovery.recovery_ms} ms after onset` : "not recovered"}</dd>
              </dl>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
