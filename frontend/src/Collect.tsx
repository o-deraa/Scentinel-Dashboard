import { Collection } from "./Collection";
import { Datasets } from "./Datasets";
import { PageHeader, Pill } from "./ui";
import { Icon } from "./Icon";

type Tab = "recording" | "datasets";

// Data Collection is one area with two views of the same thing: the session
// being recorded, and the set of sessions that exist. The selection lives in
// App, so what you tick here is already ticked when Model Training opens.
export function Collect({
  deviceId, tab, onTab, selected, onToggle, onSelectAll, onNavigate,
}: {
  deviceId: string;
  tab: Tab;
  onTab: (t: Tab) => void;
  selected: number[];
  onToggle: (id: number) => void;
  onSelectAll: (ids: number[]) => void;
  onNavigate: (view: "training") => void;
}) {
  return (
    <section className="page page--room">
      <PageHeader
        title="Data Collection"
        sub="Record a labelled session, then review the sessions that are available to train on."
        right={selected.length > 0
          ? <Pill tone="ember">{selected.length} selected for training</Pill>
          : <span className="dim small">no dataset selected</span>}
      />

      <div className="tabs" role="tablist" aria-label="Data collection views">
        <button role="tab" aria-selected={tab === "recording"} className={`tab${tab === "recording" ? " active" : ""}`}
                onClick={() => onTab("recording")}>
          <Icon name="collection" size={14} /> Recording
        </button>
        <button role="tab" aria-selected={tab === "datasets"} className={`tab${tab === "datasets" ? " active" : ""}`}
                onClick={() => onTab("datasets")}>
          <Icon name="datasets" size={14} /> Datasets
          {selected.length > 0 && <span className="count">{selected.length}</span>}
        </button>
      </div>

      {tab === "recording" && <Collection deviceId={deviceId} />}
      {tab === "datasets" && (
        <Datasets selected={selected} onToggle={onToggle} onSelectAll={onSelectAll}
                  onNavigate={(v) => { if (v === "training") onNavigate("training"); else onTab("recording"); }} />
      )}
    </section>
  );
}
