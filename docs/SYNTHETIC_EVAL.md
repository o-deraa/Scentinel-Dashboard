# Synthetic SVM evaluation

**SOFTWARE VALIDATION ONLY.** Synthetic features, synthetic sessions, no
physical sensor data. This validates the pipeline and its honesty about
leakage, nothing about the hardware or fire safety.

- generated: 900 samples, 6 sessions per class, 5 classes
- holdout: ok (660 train / 240 test rows)
- groups: total 30, per class {np.str_('dupa'): 6, np.str_('kain'): 6, np.str_('kayu'): 6, np.str_('normal'): 6, np.str_('plastik'): 6}
- train/test sessions overlap: []
- tuning: {'cv_splits': 3, 'best_params': {'svc__C': 10, 'svc__gamma': 0.01}, 'best_cv_macro_f1': 0.9159}
- accuracy: 0.8083
- macro F1: 0.7889

## Per class

| class | precision | recall | f1 | support |
|---|---|---|---|---|
| dupa | 1.000 | 0.233 | 0.378 | 60.0 |
| kain | 1.000 | 1.000 | 1.000 | 30.0 |
| kayu | 1.000 | 1.000 | 1.000 | 60.0 |
| normal | 0.395 | 1.000 | 0.566 | 30.0 |
| plastik | 1.000 | 1.000 | 1.000 | 60.0 |
| macro avg | 0.879 | 0.847 | 0.789 | 240.0 |
| weighted avg | 0.924 | 0.808 | 0.790 | 240.0 |

## Confusion matrix

labels: [np.str_('dupa'), np.str_('kain'), np.str_('kayu'), np.str_('normal'), np.str_('plastik')]

```
[[14, 0, 0, 46, 0], [0, 30, 0, 0, 0], [0, 0, 60, 0, 0], [0, 0, 0, 30, 0], [0, 0, 0, 0, 60]]
```

Artifact: model_8853d04188d4.joblib
SHA256: f1a003ddeb42525917098f5ad7e24ccb473a662c773be20465639cc3f07b082f
