"""Exploratory evaluation of PostgreSQL index recommendations.

Place in research_ml beside results/workload_measurements.csv.
Run: python evaluate_index_methods.py
Uses only the original observed five-query project, with ML analysis limited to Q1/Q2/Q4.
No database connection or schema changes. No claims of out-of-workload generalization.
"""
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, balanced_accuracy_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

BASE = Path(__file__).resolve().parent
FILE = BASE / 'results' / 'workload_measurements.csv'
OUT = BASE / 'results'
OUT.mkdir(exist_ok=True)
if not FILE.exists():
    raise SystemExit(f'Missing: {FILE}\nPut this script in research_ml (not results or .venv).')
raw = pd.read_csv(FILE, dtype={'parameter': str})
required = {'query','parameter','method','run','execution_time_ms'}
if not required.issubset(raw.columns):
    raise ValueError(f'Missing columns: {required - set(raw.columns)}')
if raw.duplicated(['query','parameter','method','run']).any():
    raise ValueError('Repeated measurement keys detected')
if (raw['execution_time_ms'] <= 0).any() or raw['execution_time_ms'].isna().any():
    raise ValueError('All execution times must be positive')
agg = raw.groupby(['query','parameter','method'], as_index=False).agg(
    median_ms=('execution_time_ms','median'), n=('execution_time_ms','size'))
counts = agg.pivot(index=['query','parameter'], columns='method', values='n')
if not {'Baseline','Indexed'}.issubset(counts.columns) or counts.isna().any().any():
    raise ValueError('Each configuration must have both measurements')
pair = agg.pivot(index=['query','parameter'], columns='method', values='median_ms').reset_index()
pair['saving_pct'] = (1-pair['Indexed']/pair['Baseline'])*100
pair['useful'] = (pair['saving_pct'] >= 10).astype(int)
pair['threshold'] = np.where(pair['query'].eq('Q4_low_stock'),pd.to_numeric(pair['parameter'],errors='coerce'),0)
pair['status'] = np.where(pair['query'].eq('Q2_order_status'),pair['parameter'],'N/A')
pair['query'].value_counts().sort_index().to_csv(OUT/'workload_family_counts.csv')
# Descriptive rule known before model fitting; deliberately not tuned against labels.
# Selectivity values refer only to the fixed synthetic data generator.
status_share = {'DELIVERED':0.5, 'SHIPPED':0.3, 'PLACED':0.2}
def estimated_selectivity(r):
    if r['query']=='Q1_customer_orders': return 10/10000
    if r['query']=='Q2_order_status': return status_share[str(r['parameter'])]
    if r['query']=='Q4_low_stock': return min(float(r['parameter'])/500,1)
    raise ValueError('Unsupported query family')
pair['estimated_selectivity'] = pair.apply(estimated_selectivity,axis=1)
pair['rule_recommend'] = (pair['estimated_selectivity'] <= 0.30).astype(int)
pair.to_csv(OUT/'expanded_paired_summary.csv',index=False)

def create_model(use_threshold=True,use_status=True):
    cols=['query']
    cats=['query']
    if use_status:
        cols.append('status');cats.append('status')
    if use_threshold:
        cols.append('threshold')
    transformers=[('cat',OneHotEncoder(handle_unknown='ignore'),cats)]
    if use_threshold: transformers.append(('num','passthrough',['threshold']))
    return Pipeline([
        ('pre',ColumnTransformer(transformers)),
        ('rf',RandomForestClassifier(n_estimators=200,max_depth=5,min_samples_leaf=2,
                                      class_weight='balanced',random_state=42))
    ]),cols

seed=42
tr,te=train_test_split(np.arange(len(pair)),test_size=.25,random_state=seed,stratify=pair['query'])
actual=pair.iloc[te]['useful'].to_numpy()
results=[]
predictions=pd.DataFrame({
    'query':pair.iloc[te]['query'].values,
    'parameter':pair.iloc[te]['parameter'].values,
    'baseline_ms':pair.iloc[te]['Baseline'].values,
    'indexed_ms':pair.iloc[te]['Indexed'].values,
    'actual_useful_10pct':actual,
})

def report(method,pred):
    pred=np.asarray(pred,dtype=int)
    incurred=np.where(pred == 1, predictions['indexed_ms'].to_numpy(),predictions['baseline_ms'].to_numpy())
    results.append({
        'method':method,
        'test_configurations':len(actual),
        'true_negative_count':int((actual==0).sum()),
        'accuracy':round(float(accuracy_score(actual,pred)),4),
        'balanced_accuracy':round(float(balanced_accuracy_score(actual,pred)),4),
        'mean_chosen_execution_ms':round(float(incurred.mean()),6),
        'sum_chosen_execution_ms':round(float(incurred.sum()),6),
    })
    predictions[method.lower().replace(' ','_')+'_recommend']=pred

report('Always index',np.ones(len(actual),dtype=int))
report('Never index',np.zeros(len(actual),dtype=int))
report('Rule selectivity 30pct',pair.iloc[te]['rule_recommend'])
for name,th,st in [('Random Forest full',True,True),
                   ('Ablation no threshold',False,True),
                   ('Ablation no status',True,False),
                   ('Ablation query only',False,False)]:
    model,cols=create_model(th,st)
    model.fit(pair.iloc[tr][cols],pair.iloc[tr]['useful'])
    report(name,model.predict(pair.iloc[te][cols]))

report_frame=pd.DataFrame(results)
report_frame.to_csv(OUT/'method_comparison.csv',index=False)
predictions.to_csv(OUT/'method_holdout_predictions.csv',index=False)
print('EXPLORATORY METHOD COMPARISON (same query families; not external validation)')
print('Configurations:',len(pair),'| Holdout:',len(te),'| Negative test labels:',(actual==0).sum())
print(report_frame.to_string(index=False))
print('\nSaved method_comparison.csv, method_holdout_predictions.csv, expanded_paired_summary.csv')
print('LIMITATIONS: fixed data size, order/caching effects, homogeneous Q1, only three Q2 statuses.')
print('Do not claim that ML outperforms heuristics without genuinely new workloads and data sizes.')
