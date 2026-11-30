import csv
from pathlib import Path
from getpass import getpass
import psycopg

BASE = Path(__file__).resolve().parent
INPUT = BASE / "results" / "workload_parameters.csv"
OUTPUT = BASE / "results" / "workload_measurements.csv"

QUERIES = {
    "Q1_customer_orders": {
        "sql": """
            SELECT id, customer_id, ordered_at, status
            FROM "order"
            WHERE customer_id = %s
            ORDER BY ordered_at DESC
        """,
        "index": "idx_order_customer_date",
    },
    "Q2_order_status": {
        "sql": """
            SELECT id, customer_id, ordered_at, status
            FROM "order"
            WHERE status = %s
            ORDER BY ordered_at DESC
        """,
        "index": "idx_order_status_date",
    },
    "Q4_low_stock": {
        "sql": """
            SELECT id, name, stock, price
            FROM product
            WHERE stock < %s
            ORDER BY stock ASC
        """,
        "index": "idx_product_stock",
    },
}

with INPUT.open(encoding="utf-8") as file:
    workloads = list(csv.DictReader(file))

password = getpass("PostgreSQL şifreni gir: ")

results = []

with psycopg.connect(
    host="localhost",
    port=5432,
    dbname="inventory_research",
    user="postgres",
    password=password,
    autocommit=True,
    connect_timeout=5
) as conn:

    def measure(query_name, parameter, method, run):
        query = QUERIES[query_name]["sql"]

        if query_name != "Q2_order_status":
            parameter = int(parameter)

        with conn.cursor() as cur:
            cur.execute(
                "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) "
                + query,
                (parameter,)
            )
            plan = cur.fetchone()[0][0]

        results.append({
            "query": query_name,
            "parameter": parameter,
            "method": method,
            "run": run,
            "execution_time_ms": plan["Execution Time"],
            "planning_time_ms": plan["Planning Time"],
            "plan_type": plan["Plan"]["Node Type"],
            "result_rows": plan["Plan"]["Actual Rows"],
        })

    for query_name, config in QUERIES.items():

        selected = [
            row for row in workloads
            if row["query_type"] == query_name
        ]

        index_name = config["index"]

        print(f"\nTesting {query_name}")

        # Measure without the candidate index.
        # The DROP is undone by ROLLBACK.
        conn.execute("BEGIN")

        try:
            conn.execute(
                f'DROP INDEX public."{index_name}"'
            )

            for row in selected:
                for run in range(1, 4):
                    measure(
                        query_name,
                        row["parameter"],
                        "Baseline",
                        run
                    )

        finally:
            conn.execute("ROLLBACK")

        # Verify that the index was restored.
        with conn.cursor() as cur:
            cur.execute(
                "SELECT to_regclass(%s)",
                (f"public.{index_name}",)
            )
            if cur.fetchone()[0] is None:
                raise RuntimeError(
                    f"Index missing: {index_name}"
                )

        # Measure with the original index present.
        for row in selected:
            for run in range(1, 4):
                measure(
                    query_name,
                    row["parameter"],
                    "Indexed",
                    run
                )

        print(f"Completed: {len(selected)} parameters")

with OUTPUT.open(
    "w", newline="", encoding="utf-8"
) as file:
    writer = csv.DictWriter(
        file, fieldnames=results[0].keys()
    )
    writer.writeheader()
    writer.writerows(results)

print("\nWORKLOAD MEASUREMENTS COMPLETED")
print("Total measurements:", len(results))
print("Saved to:", OUTPUT)