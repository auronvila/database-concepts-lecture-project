from pathlib import Path
import pandas as pd

results_dir = Path(__file__).resolve().parent / "results"

df = pd.read_csv(
    results_dir / "benchmark_results.csv"
)

summary = df.groupby("query")["execution_time_ms"].agg(
    runs="count",
    mean_ms="mean",
    median_ms="median",
    min_ms="min",
    max_ms="max"
).round(4)

summary = summary.sort_index()

print("\nSQL PERFORMANCE SUMMARY")
print(summary.to_string())

summary.to_csv(
    results_dir / "benchmark_summary.csv"
)

print("\nSummary saved successfully!")