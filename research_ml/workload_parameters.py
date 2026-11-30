import csv
from pathlib import Path

# Reproducible workload parameter definitions.
workloads = []

# Q1: Different customers
for customer_id in range(1, 101):
    workloads.append({
        "query_type": "Q1_customer_orders",
        "parameter": customer_id
    })

# Q2: Different order statuses
for status in ["DELIVERED", "SHIPPED", "PLACED"]:
    workloads.append({
        "query_type": "Q2_order_status",
        "parameter": status
    })

# Q4: Different stock thresholds
for threshold in [
    10, 25, 50, 75, 100,
    150, 200, 250, 300, 400
]:
    workloads.append({
        "query_type": "Q4_low_stock",
        "parameter": threshold
    })

output = (
    Path(__file__).resolve().parent
    / "results"
    / "workload_parameters.csv"
)

with output.open(
    "w", newline="", encoding="utf-8"
) as file:
    writer = csv.DictWriter(
        file, fieldnames=["query_type", "parameter"]
    )
    writer.writeheader()
    writer.writerows(workloads)

print("Workload parameters generated!")
print("Total parameter configurations:", len(workloads))
print("Saved to:", output)