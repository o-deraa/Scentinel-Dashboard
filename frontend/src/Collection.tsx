import { useState } from "react";
import { api } from "./api";
import { usePoll } from "./hooks";

export function Collection({ deviceId }: { deviceId: string }) {
  const [label, setLabel] = useState("normal");
  const [phase, setPhase] = useState("baseline");
  const [operator, setOperator] = useState("dewan");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { data, reload } = usePoll(() => api.sessions(), 3000);

  const open = data?.sessions.find((s) => s.status === "open" && s.device_id === deviceId);

  const start = async () => {
    try {
      setError(null);
      await api.startSession({ device_id: deviceId, label, phase, operator, notes });
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "start failed");
    }
  };
  const stop = async () => {
    if (!open) return;
    try {
      setError(null);
      await api.stopSession(open.id);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "stop failed");
    }
  };

  return (
    <section>
      <h2>Data collection</h2>
      <p className="sub">
        Labels are set by the operator, never by a prediction. One session at a time per device.
      </p>

      {open ? (
        <p className="banner">
          Recording session #{open.id}: label "{open.label}", phase {open.phase}
          {open.samples ? `, ${open.samples} samples` : ""}.
          <button onClick={stop} className="inline">Stop</button>
        </p>
      ) : (
        <div className="row">
          <label>Label
            <input value={label} onChange={(e) => setLabel(e.target.value)} list="labels" />
            <datalist id="labels">
              {["normal", "dupa", "rokok", "kayu", "kain", "kertas", "daun"].map((l) => <option key={l} value={l} />)}
            </datalist>
          </label>
          <label>Phase
            <select value={phase} onChange={(e) => setPhase(e.target.value)}>
              {["baseline", "exposure", "recovery"].map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label>Operator<input value={operator} onChange={(e) => setOperator(e.target.value)} /></label>
          <label>Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          <button onClick={start}>Start session</button>
        </div>
      )}
      {error && <p className="error">{error}</p>}

      <div className="table-wrap"><table>
        <thead><tr><th>#</th><th>Device</th><th>Label</th><th>Phase</th><th>Status</th><th>Samples</th><th>Profile</th></tr></thead>
        <tbody>
          {(data?.sessions ?? []).map((s) => (
            <tr key={s.id}>
              <td>{s.id}</td><td>{s.device_id}</td><td>{s.label}</td><td>{s.phase}</td>
              <td><span className={`status ${s.status === "open" ? "status-warming_up" : "status-ok"}`}>{s.status}</span></td>
              <td>{s.samples}</td><td className="mono">{s.hardware_profile}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </section>
  );
}
