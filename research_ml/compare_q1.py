import csv
from pathlib import Path
from getpass import getpass
from statistics import median

import psycopg

QUERY = """
SELECT id, customer_id, ordered_at, status
FROM "order"
WHERE customer_id = 42
ORDER BY ordered_at DESC
"""

INDEX_NAME = "idx_order_customer_date"
REPETITIONS = 20

password = getpass("PostgreSQL şifreni gir: ")

results = []

with psycopg.connect(
    host="localhost",
    port=5432,
    dbname="inventory_research",
    user="postgres",
    password=password,
    autocommit=True
) as conn:

    def measure(method):
        with conn.cursor() as cur:
            # Warm-up
            for _ in range(3):
                cur.execute(
                    "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) "
                    + QUERY
                )
                cur.fetchone()

            for run in range(1, REPETITIONS + 1):
                cur.execute(
                    "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) "
                    + QUERY
                )

                plan = cur.fetchone()[0][0]

                results.append({
                    "method": method,
                    "run": run,
                    "execution_time_ms": plan["Execution Time"],
                    "planning_time_ms": plan["Planning Time"],
                    "plan_type": plan["Plan"]["Node Type"]
                })

    # Remove index within a transaction only.
    print("Measuring BASELINE...")

    conn.execute("BEGIN")

    try:
        conn.execute(
            "DROP INDEX public.idx_order_customer_date"
        )

        measure("Baseline")

    finally:
        # Restores the original index.
        conn.execute("ROLLBACK")

    print("Measuring INDEXED...")

    measure("Indexed")

    # Confirm index still exists.
    with conn.cursor() as cur:
        cur.execute(
            "SELECT to_regclass("
            "'public.idx_order_customer_date')"
        )

        assert cur.fetchone()[0] is not None

output = (
    Path(__file__).resolve().parent
    / "results"
    / "q1_comparison.csv"
)

with output.open(
    "w", newline="", encoding="utf-8"
) as file:
    writer = csv.DictWriter(
        file, fieldnames=results[0].keys()
    )
    writer.writeheader()
    writer.writerows(results)

print("\nCOMPARISON RESULTS")

for method in ("Baseline", "Indexed"):
    times = [
        r["execution_time_ms"]
        for r in results
        if r["method"] == method
    ]

    print(
        method,
        "Median:",
        round(median(times), 4),
        "ms"
    )

print("\nIndex restored successfully.")
print("Saved to:", output)