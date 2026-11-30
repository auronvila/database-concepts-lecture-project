"""Exploratory index-benefit predictor for the supplied PostgreSQL benchmark.

Run from research_ml: python train_index_prototype.py
Requires pandas, numpy, scikit-learn, joblib.
This is a proof of concept, NOT validation on unseen query families or data sizes.
"""
from pathlib import Path
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, balanced_accuracy_score, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
import pandas as pd
import numpy as np
import joblib

BASE = Path(__file__).resolve().parent
INPUT = BASE / 'results' / 'workload_measurements.csv'
OUT = BASE / 'results'
OUT.mkdir(exist_ok=True)

raw = pd.read_csv(INPUT, dtype={'parameter': str})
required = {'query', 'parameter', 'method', 'run', 'execution_time_ms'}
if not required.issubset(raw.columns):
    raise ValueError(f'Missing columns: {required - set(raw.columns)}')
if raw.duplicated(['query', 'parameter', 'method', 'run']).any():
    raise ValueError('Duplicate experiment rows detected')
if (raw.execution_time_ms <= 0).any():
    raise ValueError('Non-positive execution time detected')

# The measurement repetitions must be aggregated BEFORE splitting.
agg = raw.groupby(['query', 'parameter', 'method'], as_index=False).agg(
    median_execution_ms=('execution_time_ms', 'median'),
    repetitions=('execution_time_ms', 'size'),
)
pair = agg.pivot(index=['query', 'parameter'], columns='method', values='median_execution_ms')
if not {'Baseline','Indexed'}.issubset(pair.columns) or pair[['Baseline','Indexed']].isna().any().any():
    raise ValueError('Some parameter configurations lack paired conditions')
pair = pair.reset_index()
pair['speedup'] = pair['Baseline'] / pair['Indexed']
pair['savings_pct'] = (1 - pair['Indexed'] / pair['Baseline']) * 100
# Positive label = at least 10% lower median execution time (arbitrary exploratory threshold).
pair['beneficial_10pct'] = (pair['savings_pct'] >= 10).astype(int)

# Only request-known features. No execution time, run number, actual rows, or post-execution plan.
pair['parameter_numeric'] = pd.to_numeric(pair['parameter'], errors='coerce').fillna(0)
pair['status_parameter'] = np.where(pair['query'] == 'Q2_order_status', pair['parameter'], 'NA')
pair['stock_threshold'] = np.where(pair['query'] == 'Q4_low_stock', pair['parameter_numeric'], 0)
X = pair[['query', 'status_parameter', 'stock_threshold']]
y = pair['beneficial_10pct']

pair.to_csv(OUT / 'paired_workload_summary.csv', index=False)
print('Configurations:', len(pair), '| Raw measurements:', len(raw))
print('By family:')
print(pair.groupby('query')['beneficial_10pct'].agg(['size','sum']).to_string())

# Hold out configurations, NOT individual repetitions. Still limited: Q1 is highly homogeneous.
train_idx, test_idx = train_test_split(
    np.arange(len(pair)), test_size=0.25, random_state=42,
    stratify=pair['query']
)
features = ColumnTransformer([
    ('categories', OneHotEncoder(handle_unknown='ignore'), ['query', 'status_parameter']),
    ('threshold', 'passthrough', ['stock_threshold']),
])
model = Pipeline([
    ('features', features),
    ('forest', RandomForestClassifier(n_estimators=200, max_depth=5,
                                      min_samples_leaf=2, random_state=42,
                                      class_weight='balanced')),
])
model.fit(X.iloc[train_idx], y.iloc[train_idx])
pred = model.predict(X.iloc[test_idx])
actual = y.iloc[test_idx]
print('\nEXPLORATORY HOLDOUT (not generalization evidence)')
print('Test configurations:',len(test_idx))
print('Accuracy:', round(accuracy_score(actual, pred),3))
print('Balanced accuracy:', round(balanced_accuracy_score(actual, pred),3))
print('Naive always-index accuracy:', round(accuracy_score(actual, np.ones(len(actual), dtype=int)),3))
print('Confusion matrix [0,1]:\n',confusion_matrix(actual, pred, labels=[0,1]))
results = pair.iloc[test_idx][['query', 'parameter','Baseline','Indexed','savings_pct','beneficial_10pct']].copy()
results['predicted_beneficial_10pct'] = pred
results.to_csv(OUT / 'ml_holdout_predictions.csv', index=False)
joblib.dump(model, OUT / 'index_recommender_prototype.joblib')
print('\nSaved: paired_workload_summary.csv, ml_holdout_predictions.csv, index_recommender_prototype.joblib')
print('WARNING: These results are preliminary. Compare against a rule baseline and test on different data sizes/workloads before publishing claims.')
