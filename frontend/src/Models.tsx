import { useState } from "react";
import { api } from "./api";
import { usePoll } from "./hooks";

const fmt = (v: number | null | undefined) => (v == null ? "-" : v.toFixed(3));

export function Models({ selectedSessions, onTrained }: {
  selectedSessions: number[];
  onTrained: () => void;
}) {
  const [name, setName] = useState("scentinel-svm");
  const [ack, setAck] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { data, reload } = usePoll(() => api.models(), 5000);

  const train = async () => {
    try {
      setError(null); setMessage(null);
      const r = await api.train(selectedSessions, name, ack);
      setMessage(`trained model #${r.model_id}: accuracy ${fmt(r.metrics.accuracy)}, macro F1 ${fmt(r.metrics.macro_f1)} (holdout: ${r.metrics.holdout})`);
      await reload(); onTrained();
    } catch (e) {
      setError(e instanceof Error ? e.message : "training failed");
    }
  };

  const act = async (id: number, on: boolean) => {
    try {
      setError(null);
      on ? await api.activate(id) : await api.deactivate(id);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "activation failed");
    }
  };

  return (
    <section>
      <h2>SVM models</h2>
      <p className="sub">
        Training uses MinMaxScaler + SVC(rbf) with a session-grouped split. A model is
        only usable while its stored hardware profile matches the current one.
      </p>

      <div className="row">
        <label>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="check">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          acknowledge synthetic-only data
        </label>
        <button onClick={train} disabled={selectedSessions.length < 2}>
          Train on {selectedSessions.length} session(s)
        </button>
        {selectedSessions.length < 2 && <span className="dim small">select at least 2 sessions in Datasets</span>}
      </div>
      {message && <p className="banner">{message}</p>}
      {error && <p className="error">{error}</p>}

      <table>
        <thead><tr>
          <th>#</th><th>Name</th><th>Labels</th><th>Source</th><th>Acc</th>
          <th>MacroF1</th><th>Holdout</th><th>Profile</th><th>Active</th><th></th>
        </tr></thead>
        <tbody>
          {(data?.models ?? []).map((m) => (
            <tr key={m.id}>
              <td>{m.id}</td><td>{m.name}</td><td>{m.labels.join(", ")}</td>
              <td>{m.dataset_source}</td>
              <td className="mono">{fmt(m.metrics.accuracy)}</td>
              <td className="mono">{fmt(m.metrics.macro_f1)}</td>
              <td className="mono small">{m.metrics.holdout}</td>
              <td className="mono">{m.profile_id}</td>
              <td>{m.active ? <span className="status status-ok">active</span> : "-"}</td>
              <td>
                <button className="inline" onClick={() => act(m.id, !m.active)}>
                  {m.active ? "deactivate" : "activate"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {data && data.models.length === 0 && <p className="dim">No models yet.</p>}
    </section>
  );
}
