import { useState } from "react";
import { Registry, Training } from "./Models";
import { PageHeader, Pill } from "./ui";
import { Icon } from "./Icon";

type Tab = "train" | "registry";

// Model Training covers one workflow: choose datasets, fit, inspect the run,
// then decide which model is active. The registry is the second half of that
// workflow, not a separate destination.
export function Train({
  selectedSessions, onTrained, onNavigate,
}: {
  selectedSessions: number[];
  onTrained: () => void;
  onNavigate: (view: "collection" | "training") => void;
}) {
  const [tab, setTab] = useState<Tab>("train");

  return (
    <section className="page page--room">
      <PageHeader
        title="Model Training"
        sub="Fit the SVM on labelled sessions, read the holdout metrics, and pick the model that classifies live samples."
        right={selectedSessions.length > 0
          ? <Pill tone="ember">{selectedSessions.length} sessions selected</Pill>
          : <Pill tone="warn">no sessions selected</Pill>}
      />

      <div className="tabs" role="tablist" aria-label="Model training views">
        <button role="tab" aria-selected={tab === "train"} className={`tab${tab === "train" ? " active" : ""}`}
                onClick={() => setTab("train")}>
          <Icon name="training" size={14} /> Train
        </button>
        <button role="tab" aria-selected={tab === "registry"} className={`tab${tab === "registry" ? " active" : ""}`}
                onClick={() => setTab("registry")}>
          <Icon name="registry" size={14} /> Registry
        </button>
      </div>

      {tab === "train" && (
        <Training
          selectedSessions={selectedSessions}
          onTrained={onTrained}
          onNavigate={(v) => {
            if (v === "registry") setTab("registry");
            else onNavigate("collection");
          }}
        />
      )}
      {tab === "registry" && <Registry />}
    </section>
  );
}
