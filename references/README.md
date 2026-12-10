# references

Local copies of the project's own source material. PDFs are not committed (see
`.gitignore`); this file records what they are and how they may be used.

| Source | File (kept locally, untracked) | Use |
|---|---|---|
| ETS IoT A proposal deck, D. N. G. W. Adhimukti (5027251063), 29 Oct 2026 | `Scentinel - ETS IoT A - 5027251063.pdf` | Research framing, class list, system block diagram |

## Prior-work journal: excluded

The IJEIS paper supplied earlier (`105828-417082-1-PB.pdf`) is **not** part of
this project's baseline. It must not be cited as justification for the class
list, preprocessing, split strategy, sensor set or any expected accuracy.

Consequences for the dashboard side:

- Class list and MVP scope come from `PROJECT.md`.
- `docs/ML_METHODOLOGY.md` and `PROJECT.md` still contain a reference paragraph
  and a DOI link pointing at that paper. Those lines contradict this decision
  and should be rewritten in a later pass (shared file - needs coordinated edit
  in both repositories).
- Split strategy, scaling, C/gamma tuning and the metric set are justified by
  Scentinel's own data in P6. SVM as the classifier stays required by
  `PROJECT.md`.
- No accuracy figure is inherited. Only metrics measured on Scentinel's own
  held-out sessions may be reported.
