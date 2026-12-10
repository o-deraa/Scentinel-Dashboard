# ML and data methodology

Record immutable raw measurements, units, hardware profile, device/boot/sequence, server timestamp, sensor validity, sample age, session_id, phase, operator label, experimental scenario, notes. Session phases baseline/exposure/recovery; only explicitly validated phase/label pairs used for training. Record normal as a separate labeled condition. Repeated samples from same experiment are correlated; group by independent experiment/session (or larger shared run if necessary). Collect multiple independent sessions per class; provisional target 10 per class, minimum determined by feasible grouped split and CV; reject training if not enough independent groups. Never random-split adjacent rows. Freeze dataset snapshot and group IDs. Reserve approx 20% groups for testing with class coverage, use remaining groups for training and group-aware CV; split ratio approximate, report actual. If no feasible split, stop. Fit MinMaxScaler only on training folds inside sklearn Pipeline, then SVC(kernel='rbf'); GridSearchCV for C/gamma using group-aware CV (3-5 folds as feasible), macro F1 by default. Keep final holdout untouched during tuning. Store complete pipeline with feature order, versions, dataset hash, groups, parameters, metrics, hardware profile and class list. Load only trusted internally created model files; joblib is unsafe for untrusted uploads. Compare A/B/C using same eligible rows and split; no synthetic data in research metrics. Probability display disabled by default; decision scores not probabilities. Model may output wrong labels on unfamiliar smoke; no automatic guarantee of unknown detection. Explicitly mark unavailable input and do not infer from missing selected features.

Metrics: multiclass accuracy, per-class precision/recall/F1/support, macro F1, confusion matrix. Separately assess scenario-level alarm false positive rate FP/(FP+TN), false negative rate FN/(FN+TP), recall, latency and independent trial counts once scenario policy is approved. Do not present 93% reference class-average as multiclass accuracy. Track session-level results to avoid inflated sample counts. No automatic deployment of newly trained model. Data acquisition under supervised safe laboratory procedures; avoid burning plastic or toxic samples unless approved facility and procedure are available.

References: https://doi.org/10.22146/ijeis.105828 ; https://scikit-learn.org/stable/common_pitfalls.html ; https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.StratifiedGroupKFold.html

## Feature-set variants (unchanged)

PROJECT.md defines three comparison variants: A = MQ-2/MQ-5/MQ-7, B = A + MQ-8,
C = B + temperature/humidity. They remain the research plan. The current
implementation trains on the four-channel millivolt schema (variant B); a stored
model whose feature order or sensor mapping differs is refused by
`compatibility()` rather than being fed mismatched inputs. Socket placement
(S1=Mq-2 ... S4=MQ-8) does not alter the feature schema.
