import { useState } from "react";
import { api } from "./api";
import { usePoll } from "./hooks";
import { Card, Empty, ErrorNote, Loading, Pill, SectionHead } from "./ui";

const fmt = (v: number | null | undefined) => (v == null ? "-" : v.toFixed(3));

export function Training({ selectedSessions, onTrained }: {
  selectedSessions: number[]; onTrained: () => void;
}) {
  const [name, setName] = useState("scentinel-svm");
  const [ack, setAck] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const models = usePoll(() => api.models(), 10000);

  const train = async () => {
    setBusy(true); setError(null); setMessage(null);
    try {
      const r = await api.train(selectedSessions, name, ack);
      setMessage(`model #${r.model_id} trained - accuracy ${fmt(r.metrics.accuracy)}, `
        + `macro F1 ${fmt(r.metrics.macro_f1)} (holdout: ${r.metrics.holdout})`);
      await models.reload(); onTrained();
    } catch (e) {
      setError(e instanceof Error ? e.message : "training failed");
    } finally {
      setBusy(false);
    }
  };

  const active = models.data?.models.find((m) => m.active) ?? null;

  return (
    <section>
      <SectionHead
        title="SVM Training"
        sub="MinMaxScaler + SVC(rbf), tuned inside a session-grouped split. The whole pipeline is stored, not just the estimator."
        right={<Pill tone="purple">{active ? `active #${active.id}` : "no active model"}</Pill>}
      />

      <Card title="Train a new model">
        <div className="row">
          <label>Name
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>Selected sessions
            <input readOnly value={selectedSessions.length ? selectedSessions.join(", ") : "none"} />
          </label>
          <label className="check">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
            acknowledge synthetic-only data
          </label>
          <button className="primary" onClick={train}
                  disabled={busy || selectedSessions.length < 2}>
            {busy ? "training..." : `Train on ${selectedSessions.length} session(s)`}
          </button>
        </div>
        {selectedSessions.length < 2 && (
          <p className="dim small">Select at least two labelled sessions in Datasets first.</p>
        )}
        {message && <p className="banner ok">{message}</p>}
        {error && <p className="banner bad">{error}</p>}
      </Card>

      <Card title="Why the holdout matters">
        <p className="dim small" style={{ margin: 0 }}>
          Evaluation holds out entire sessions, so rows from the same recording cannot leak
          into training. Synthetic-only runs are marked as software validation and are never
          presented as physical performance.
        </p>
      </Card>
    </section>
  );
}

export function Registry() {
  const { data, error, reload } = usePoll(() => api.models(), 8000);
  const [actError, setActError] = useState<string | null>(null);

  const act = async (id: number, on: boolean) => {
    try {
      setActError(null);
      on ? await api.activate(id) : await api.deactivate(id);
      await reload();
    } catch (e) {
      setActError(e instanceof Error ? e.message : "activation failed");
    }
  };

  if (error) return <ErrorNote what="Model registry" message={error} />;
  if (!data) return <Loading what="models" />;

  return (
    <section>
      <SectionHead
        title="Model Registry"
        sub="Every artifact is sha256-verified before activation and on restart. A model only runs while its stored profile matches the current hardware."
      />

      {actError && <p className="banner bad">{actError}</p>}

      {data.models.length === 0 ? (
        <Empty title="No trained models">Train one from SVM Training once two labelled sessions exist.</Empty>
      ) : (
        <Card>
          <div className="table-wrap"><table>
            <thead><tr>
              <th>#</th><th>Name</th><th>Labels</th><th>Source</th><th>Acc</th>
              <th>Macro F1</th><th>Holdout</th><th>Profile</th><th>State</th><th></th>
            </tr></thead>
            <tbody>
              {data.models.map((m) => (
                <tr key={m.id}>
                  <td className="mono">{m.id}</td>
                  <td className="mono">{m.name}</td>
                  <td className="small">{m.labels.join(", ")}</td>
                  <td><Pill tone={m.dataset_source === "physical" ? "ok" : "cyan"}>{m.dataset_source}</Pill></td>
                  <td className="mono">{fmt(m.metrics.accuracy)}</td>
                  <td className="mono">{fmt(m.metrics.macro_f1)}</td>
                  <td className="mono small">{m.metrics.holdout}</td>
                  <td className="mono small">{m.profile_id}</td>
                  <td>{m.active ? <Pill tone="ok">active</Pill> : <Pill tone="neut">idle</Pill>}</td>
                  <td>
                    <button onClick={() => act(m.id, !m.active)}>
                      {m.active ? "deactivate" : "activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </Card>
      )}
    </section>
  );
}
