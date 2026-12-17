import { useEffect, useState } from "react";
import { api } from "./api";
import { usePoll } from "./hooks";
import type { DatasetRow } from "./types";
import { Empty, Info, PageHeader, Panel, Pill } from "./ui";
import { Icon } from "./Icon";
import { SkeletonRows, SlowNote, useSlow } from "./loading";

function eligibility(r: DatasetRow): { text: string; tone: "ok" | "warn" | "bad" | "neut" | "cyan" } {
  if (r.status === "open") return { text: "recording", tone: "cyan" };
  if (r.excluded_reason) return { text: "excluded", tone: "bad" };
  if (r.samples === 0) return { text: "empty", tone: "neut" };
  if (r.sources.length === 1 && r.sources[0] === "synthetic") return { text: "pipeline testing only", tone: "warn" };
  if (r.sources.includes("physical")) return { text: "training eligible", tone: "ok" };
  return { text: "review source", tone: "warn" };
}

// Columns shown in the in-browser viewer. The CSV export has more (raw counts
// and every status column); these are the ones an operator reads.
const VIEW_COLUMNS = [
  "received_at", "seq", "mq2_mv", "mq5_mv", "mq7_mv", "mq8_mv",
  "temperature_c", "humidity_rh", "pump_state",
];

type Preview = Awaited<ReturnType<typeof api.previewDataset>>;

export function Datasets({ selected, onToggle, onSelectAll, onNavigate }: {
  selected: number[];
  onToggle: (id: number) => void;
  onSelectAll: (ids: number[]) => void;
  onNavigate?: (v: "collection" | "training") => void;
}) {
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [syntheticNote, setSyntheticNote] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ sid: number; data: Preview } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [busyDelete, setBusyDelete] = useState<number | null>(null);
  const { data, error } = usePoll(() => api.datasets(), 3000);
  const slow = useSlow(2500);

  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPreview(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);

  const downloadCsv = async (id: number) => {
    try { setDownloadError(null); await api.downloadDatasetCsv(id); }
    catch (e) { setDownloadError(e instanceof Error ? e.message : "download failed"); }
  };

  const downloadSelected = async () => {
    try { setDownloadError(null); await api.exportDatasets(selected); }
    catch (e) { setDownloadError(e instanceof Error ? e.message : "download failed"); }
  };

  const openViewer = async (id: number) => {
    try {
      setPreviewError(null);
      const res = await api.previewDataset(id, 100, 0);
      setPreview({ sid: id, data: res });
    } catch (e) {
      setPreviewError(e instanceof Error ? e.message : "could not load the CSV preview");
    }
  };

  const removeDataset = async (id: number) => {
    setBusyDelete(id);
    try {
      setPreviewError(null);
      await api.deleteDataset(id);
      if (selected.includes(id)) onToggle(id);
      setConfirmDelete(null);
    } catch (e) {
      setPreviewError(e instanceof Error ? e.message : "delete failed");
    } finally {
      setBusyDelete(null);
    }
  };

  if (error) {
    return (
      <section className="page page--wide">
        <PageHeader title="Datasets" right={<Pill tone="bad">unavailable</Pill>} />
        <div className="empty">
          <b>Dataset library unavailable</b>
          {error}
        </div>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="page page--wide" aria-busy="true">
        <div className="page-head">
          <div className="page-head-main">
            <h2>Datasets</h2>
            <p className="sub">Fetching recorded sessions, sample counts and source mix.</p>
          </div>
          <span className="sk-status" role="status"><span className="sk-pulse" aria-hidden="true" />Loading library</span>
        </div>
        <Panel><SkeletonRows n={5} cols={4} /></Panel>
        {slow && <SlowNote>Still loading. The library may be large or the backend busy.</SlowNote>}
      </section>
    );
  }

  const rows: DatasetRow[] = data.datasets;
  // Only closed sessions can be selected: an open one is still recording.
  const closedIds = rows.filter((r) => r.status === "closed").map((r) => r.session_id);
  const allSelected = closedIds.length > 0 && closedIds.every((id) => selected.includes(id));

  const toggle = (r: DatasetRow) => {
    onToggle(r.session_id);
    if (r.sources.length === 1 && r.sources[0] === "synthetic") {
      setSyntheticNote("Synthetic sessions train the pipeline only. They are marked as software validation and never reported as physical performance.");
    } else {
      setSyntheticNote(null);
    }
  };

  const viewIndex = preview
    ? VIEW_COLUMNS.map((c) => preview.data.columns.indexOf(c))
    : [];

  return (
    <section className="page page--wide">
      <PageHeader
        title="Datasets"
        right={
          <div className="inline">
            {selected.length > 0
              ? <Pill tone="purple">{selected.length} selected</Pill>
              : <span className="dim small">nothing selected</span>}
            <button onClick={() => onSelectAll(allSelected ? [] : closedIds)}>
              {allSelected ? "Clear selection" : `Select all (${closedIds.length})`}
            </button>
            <button disabled={selected.length === 0} onClick={() => void downloadSelected()}>
              <Icon name="datasets" size={14} /> Download selected ({selected.length})
            </button>
            {onNavigate && selected.length >= 2 && (
              <button onClick={() => onNavigate("training")}>Open SVM Training</button>
            )}
          </div>
        }
      />

      {downloadError && <p className="banner bad" role="alert">{downloadError}</p>}
      {previewError && <p className="banner bad" role="alert">{previewError}</p>}
      {syntheticNote && <p className="banner warn" role="note">{syntheticNote}</p>}

      <Panel title="Recorded sessions"
             right={<span className="dim small">{rows.length} session{rows.length === 1 ? "" : "s"}</span>}>
        {rows.length === 0 ? (
          <Empty title="No sessions recorded yet"
                 action={onNavigate && <button onClick={() => onNavigate("collection")}>Open Data Collection</button>}>
            A session appears here once a recording has been started and stopped.
          </Empty>
        ) : (
          <div className="dataset-list">
            {rows.map((r) => {
              const isSelected = selected.includes(r.session_id);
              const e = eligibility(r);
              const confirming = confirmDelete === r.session_id;
              return (
                <div className={`dataset-row${isSelected ? " selected" : ""}`} key={r.session_id}>
                  <input type="checkbox" checked={isSelected} disabled={r.status !== "closed"}
                         onChange={() => toggle(r)} aria-label={`select session ${r.session_id}`} />
                  <div>
                    <div className="ds-label">
                      {r.label} <span className="dim small">/ {r.phase}</span>
                    </div>
                    <div className="ds-meta">
                      #{r.session_id} / {r.samples} samples / {r.labelled} labelled / {r.hardware_profile}
                    </div>
                  </div>
                  <div>
                    <Pill tone={e.tone}>{e.text}</Pill>
                    {r.excluded_reason && <div className="ds-meta">{r.excluded_reason}</div>}
                  </div>
                  <div className="ds-actions">
                    <Pill tone={r.sources.includes("physical") ? "ok" : "cyan"}>
                      {r.sources.join(" + ") || "no samples"}
                    </Pill>
                    {confirming ? (
                      <>
                        <span className="dim small">
                          Delete #{r.session_id} and {r.samples} samples?
                        </span>
                        <button className="danger" disabled={busyDelete === r.session_id}
                                onClick={() => void removeDataset(r.session_id)}>
                          {busyDelete === r.session_id ? "deleting" : "Confirm delete"}
                        </button>
                        <button onClick={() => setConfirmDelete(null)}>Cancel</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => void openViewer(r.session_id)}
                                aria-label={`view session ${r.session_id} CSV`}>
                          <Icon name="overview" size={14} /> View
                        </button>
                        <button onClick={() => downloadCsv(r.session_id)}
                                aria-label={`download session ${r.session_id} as CSV`}>
                          <Icon name="datasets" size={14} /> CSV
                        </button>
                        <button className="danger" disabled={r.status === "open"}
                                title={r.status === "open" ? "stop the session before deleting it" : undefined}
                                onClick={() => setConfirmDelete(r.session_id)}
                                aria-label={`delete session ${r.session_id}`}>
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <Info label="Integrity">
          Each row carries a sha256 hash over the stored sample rows, so a session cannot be
          edited after the fact. The source tag comes from the samples themselves, not from a
          label typed by the operator.
        </Info>
      </Panel>

      {preview && (
        <div className="modal-scrim" role="presentation" onClick={() => setPreview(null)}>
          <div className="modal" role="dialog" aria-modal="true"
               aria-label={`CSV preview, session ${preview.sid}`}
               onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <b>session #{preview.sid} · {preview.data.label} / {preview.data.phase}</b>
                <div className="dim small">
                  {preview.data.total} rows · showing {preview.data.rows.length} · same rows the CSV export writes
                </div>
              </div>
              <button onClick={() => setPreview(null)}>Close</button>
            </div>
            <div className="modal-body table-wrap">
              {preview.data.rows.length === 0 ? (
                <p className="dim small">This session has no stored samples.</p>
              ) : (
                <table>
                  <thead>
                    <tr>{VIEW_COLUMNS.map((c) => <th key={c}>{c}</th>)}</tr>
                  </thead>
                  <tbody>
                    {preview.data.rows.map((row, i) => (
                      <tr key={i}>
                        {viewIndex.map((vi, j) => (
                          <td key={j} className="mono">
                            {vi < 0 || row[vi] == null ? "-" : String(row[vi]).slice(0, 19).replace("T", " ")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export function useDatasetSelection() {
  const [selected, setSelected] = useState<number[]>([]);
  const toggle = (id: number) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const setAll = (ids: number[]) => setSelected([...new Set(ids)]);
  return { selected, toggle, setAll, clear: () => setSelected([]) };
}
