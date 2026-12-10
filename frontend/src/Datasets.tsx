import { useState } from "react";
import { api } from "./api";
import { usePoll } from "./hooks";
import type { DatasetRow } from "./types";

export function Datasets({ selected, onToggle }: {
  selected: number[];
  onToggle: (id: number) => void;
}) {
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const { data, error } = usePoll(() => api.datasets(), 3000);
  if (error) return <p className="error">Datasets: {error}</p>;
  if (!data) return <p>Loading datasets...</p>;

  const downloadCsv = async (id: number) => {
    try {
      setDownloadError(null);
      await api.downloadDatasetCsv(id);
    } catch (e) {
      setDownloadError(e instanceof Error ? e.message : "download failed");
    }
  };

  const rows: DatasetRow[] = data.datasets;
  const syntheticOnly = rows.filter((r) => r.sources.length === 1 && r.sources[0] === "synthetic").length;

  return (
    <section>
      <h2>Datasets</h2>
      <p className="sub">
        {rows.length} sessions, {syntheticOnly} synthetic-only. Synthetic rows are never
        eligible for research metrics; training refuses them unless you explicitly
        acknowledge that this is a pipeline test.
      </p>

      <div className="table-wrap"><table>
        <thead><tr>
          <th>Train</th><th>#</th><th>Label</th><th>Phase</th><th>Status</th>
          <th>Samples</th><th>Sources</th><th>Profile</th><th>Hash</th><th>Excluded</th><th>CSV</th>
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.session_id}>
              <td>
                <input type="checkbox" checked={selected.includes(r.session_id)}
                       disabled={r.status !== "closed"}
                       onChange={() => onToggle(r.session_id)}
                       aria-label={`select session ${r.session_id}`} />
              </td>
              <td>{r.session_id}</td><td>{r.label}</td><td>{r.phase}</td><td>{r.status}</td>
              <td>{r.samples}</td>
              <td>{r.sources.join("+") || "-"}</td>
              <td className="mono">{r.hardware_profile}</td>
              <td className="mono small" title="immutable session hash">{r.immutable_hash}</td>
              <td className="small">{r.excluded_reason ?? "-"}</td>
              <td><button className="link" onClick={() => downloadCsv(r.session_id)}>download</button></td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </section>
  );
}

export function useDatasetSelection() {
  const [selected, setSelected] = useState<number[]>([]);
  const toggle = (id: number) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  return { selected, toggle, clear: () => setSelected([]) };
}
