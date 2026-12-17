"""Train the SVM from the exported session CSVs.

Same pipeline the training job uses (`app.ml.train_svm`): MinMaxScaler + SVC(rbf)
in one sklearn Pipeline, grid search with group-aware CV, holdout by independent
session. The difference is the input: rows read straight from the CSV exports in
FP/Dataset instead of the database.

Label normalisation: the folder name is authoritative. Labels recorded in the DB
drifted (Kardus sessions were labelled "Karsua", Netral "normal", Tissue "tissu"),
so the folder wins and the script prints what it replaced.

Usage:
    python scripts/train_from_csv.py --data "C:/.../FP/Dataset" --latest 5
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "scripts"))

# app.config reads the environment at import time, so .env must land first.
# An already-exported variable wins, which is how the dry run forces
# SCENTINEL_STORAGE=local without touching the file.
from run_backend import load_env  # noqa: E402

load_env(ROOT / ".env")

from app.ml import FEATURES, train_svm  # noqa: E402
from app.validation import load_profile  # noqa: E402


def stratified_group_eval(samples: list["CsvSample"]) -> dict:
    """Stratified group CV: every fold holds one session per class, so no fold
    can test on a class it never trained on. The random group split inside
    train_svm can do exactly that (both dupa sessions landing in the holdout,
    no tissue session at all) and then reports a score that measures the split,
    not the model."""
    import numpy as np
    from sklearn.model_selection import StratifiedGroupKFold
    from sklearn.pipeline import Pipeline
    from sklearn.preprocessing import MinMaxScaler
    from sklearn.svm import SVC
    from sklearn.metrics import f1_score

    X = np.asarray([[float(getattr(s, "_row")[f]) for f in FEATURES] for s in samples])
    y = np.asarray([s.label for s in samples])
    groups = np.asarray([s.session_id for s in samples])
    folds = []
    cv = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    for train_i, test_i in cv.split(X, y, groups):
        pipe = Pipeline([("scaler", MinMaxScaler()), ("svc", SVC(kernel="rbf", C=10, gamma=0.01))])
        pipe.fit(X[train_i], y[train_i])
        folds.append(round(float(f1_score(y[test_i], pipe.predict(X[test_i]), average="macro")), 4))
    return {"folds_macro_f1": folds, "mean_macro_f1": round(float(sum(folds) / len(folds)), 4)}

# Reading column -> quality column, as exported.
QUALITY = {
    "mq2_mv": "mq2_status", "mq5_mv": "mq5_status",
    "mq7_mv": "mq7_status", "mq8_mv": "mq8_status",
    "temperature_c": "temperature_c_status", "humidity_rh": "humidity_rh_status",
}


class CsvSample:
    """The shape `train_svm` expects, filled from one CSV row."""

    def __init__(self, row: dict, label: str, group: str):
        self.device_id = row["device_id"]
        self.boot_id = row["boot_id"]
        self.seq = int(row["seq"])
        self.label = label
        self.session_id = group
        self._row = row

    def as_dict(self) -> dict:
        r = self._row
        return {
            "readings": {f: float(r[f]) for f in FEATURES},
            "quality": {f: {"status": r[QUALITY[f]]} for f in FEATURES},
        }


def load_latest(class_dir: Path, latest: int) -> list[Path]:
    files = sorted(class_dir.glob("*.csv"), key=lambda p: p.stat().st_mtime)
    return files[-latest:]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--latest", type=int, default=5)
    ap.add_argument("--name", default="scentinel-svm-csv")
    ap.add_argument("--out", default="")
    ap.add_argument("--register", action="store_true",
                    help="insert the model into the database and make it the active one")
    args = ap.parse_args()

    root = Path(args.data)
    samples: list[CsvSample] = []
    skipped = 0
    summary = []
    for class_dir in sorted(p for p in root.iterdir() if p.is_dir()):
        label = class_dir.name.lower()
        files = load_latest(class_dir, args.latest)
        raw_labels = Counter()
        for path in files:
            with open(path, newline="", encoding="utf-8-sig") as fh:
                for row in csv.DictReader(fh):
                    raw_labels[row["label"]] += 1
                    if any(row[QUALITY[f]] != "ok" or not row[f] for f in FEATURES):
                        skipped += 1
                        continue
                    samples.append(CsvSample(row, label, f"{label}-{path.stem}"))
        summary.append({"class": label, "files": [p.name for p in files],
                        "raw_labels": dict(raw_labels)})

    if not samples:
        print("no usable rows", file=sys.stderr)
        return 1

    profile = load_profile()
    result = train_svm(samples, name=args.name, profile=profile,
                       dataset_source="physical",
                       session_ids=[], notes="trained from CSV exports in FP/Dataset")

    report = {"selection": summary, "rows_usable": len(samples), "rows_skipped": skipped,
              "model_id": result["model_id"], "artifact_key": result["artifact_key"],
              "artifact_sha256": result["artifact_sha256"], "labels": result["labels"],
              "metrics": result["metrics"],
              "stratified_group_cv": stratified_group_eval(samples)}

    if args.register:
        from sqlalchemy import select
        from app.db import Event, Model, SessionLocal, utcnow
        with SessionLocal() as db:
            for m in db.execute(select(Model).where(Model.active.is_(True))).scalars().all():
                m.active = False
            model = Model(
                name=result["name"], created_at=utcnow(),
                labels_json=json.dumps(result["labels"]),
                feature_order_json=json.dumps(result["feature_order"]),
                profile_json=json.dumps(result["profile"]),
                profile_id=result["profile"].get("profile_id", ""),
                sensor_map_json=json.dumps({k: [v.get("adc_address"), v.get("adc_channel")]
                                           for k, v in (result["profile"].get("sensors") or {}).items()
                                           if v.get("enabled")}),
                metrics_json=json.dumps(result["metrics"]),
                dataset_hash=result["dataset_hash"],
                dataset_source=result["dataset_source"],
                session_ids_json=json.dumps(result["session_ids"]),
                pipeline_path=result["artifact_key"],
                artifact_sha256=result["artifact_sha256"],
                storage_backend=result["storage_backend"],
                eval_group_ids_json=json.dumps(result["metrics"].get("eval_groups", {})),
                active=True,
                notes="trained from CSV exports in FP/Dataset, latest 5 files per class",
            )
            db.add(model)
            db.flush()
            db.add(Event(device_id="system", at=utcnow(), kind="model",
                         detail=json.dumps({"kind": "trained", "name": model.name,
                                            "dataset_source": result["dataset_source"],
                                            "source": "csv"})))
            db.add(Event(device_id="system", at=utcnow(), kind="model",
                         detail=json.dumps({"kind": "activated", "model_id": model.id})))
            db.commit()
            db.refresh(model)
            report["registered_model_id"] = model.id
    if args.out:
        Path(args.out).write_text(json.dumps(report, indent=1), encoding="utf-8")

    print(f"usable rows: {len(samples)}  skipped (status not ok): {skipped}")
    for s in summary:
        print(f"  {s['class']:8s} files={s['files']} raw_labels={s['raw_labels']}")
    m = result["metrics"]
    print(f"labels: {result['labels']}")
    print(f"accuracy={m['accuracy']} macro_f1={m['macro_f1']} holdout={m['holdout']}")
    print(f"n_train={m['n_train']} n_test={m['n_test']} groups={m['groups']}")
    print(f"cv={m['cv']}")
    print(f"stratified_group_cv={report['stratified_group_cv']}")
    print(f"confusion={m['confusion_matrix']} labels={m['labels']}")
    print(f"artifact={result['artifact_key']} backend={result['storage_backend']}")
    if args.register:
        print(f"registered_model_id={report['registered_model_id']} active=True")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
