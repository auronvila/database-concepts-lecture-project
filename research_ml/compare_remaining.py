import csv
from pathlib import Path
from getpass import getpass
from statistics import median

import psycopg

TESTS = {
    "Q2_order_status": {
        "index": "idx_order_status_date",
        "query": """
            SELECT id, customer_id, ordered_at, status
            FROM "order"
            WHERE status = 'DELIVERED'
            ORDER BY ordered_at DESC
        """
    },
    "Q3_sales_analysis": {
        "index": "idx_order_item_product",
        "query": """
            SELECT p.id, p.name,
                   SUM(oi.quantity) AS total_quantity,
                   SUM(oi.quantity * oi.unit_price) AS total_revenue
            FROM order_item oi
            JOIN product p ON oi.product_id = p.id
            GROUP BY p.id, p.name
            ORDER BY total_revenue DESC
            LIMIT 10
        """
    },
    "Q4_low_stock": {
        "index": "idx_product_stock",
        "query": """
            SELECT id, name, stock, price
            FROM product
            WHERE stock < 50
            ORDER BY stock ASC
        """
    },
    "Q5_category_revenue": {
        "index": "idx_product_category",
        "query": """
            SELECT c.id, c.name AS category_name,
                   SUM(oi.quantity * oi.unit_price)
                       AS total_revenue
            FROM category c
            JOIN product p ON p.category_id = c.id
            JOIN order_item oi ON oi.product_id = p.id
            GROUP BY c.id, c.name
            ORDER BY total_revenue DESC
        """
    }
}

REPETITIONS = 20
results = []

password = getpass("PostgreSQL şifreni gir: ")

with psycopg.connect(
    host="localhost",
    port=5432,
    dbname="inventory_research",
    user="postgres",
    password=password,
    autocommit=True
) as conn:

    def measure(test_name, method, query):
        times = []

        with conn.cursor() as cur:
            for _ in range(3):
                cur.execute(
                    "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) "
                    + query
                )
                cur.fetchone()

            for run in range(1, REPETITIONS + 1):
                cur.execute(
                    "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) "
                    + query
                )

                plan = cur.fetchone()[0][0]
                time_ms = plan["Execution Time"]
                times.append(time_ms)

                results.append({
                    "query": test_name,
                    "method": method,
                    "run": run,
                    "execution_time_ms": time_ms,
                    "root_plan": plan["Plan"]["Node Type"]
                })

        return median(times)

    for name, test in TESTS.items():
        index = test["index"]
        query = test["query"]

        print(f"\nTesting {name}")

        with conn.cursor() as cur:
            cur.execute(
                "SELECT to_regclass(%s)",
                (f"public.{index}",)
            )

            if cur.fetchone()[0] is None:
                raise RuntimeError(
                    f"Required index missing: {index}"
                )

        conn.execute("BEGIN")

        try:
            conn.execute(
                f'DROP INDEX public."{index}"'
            )

            baseline = measure(
                name, "Baseline", query
            )

        finally:
            conn.execute("ROLLBACK")

        indexed = measure(
            name, "Indexed", query
        )

        print(
            f"Baseline median: {baseline:.4f} ms"
        )
        print(
            f"Indexed median: {indexed:.4f} ms"
        )

        if indexed > 0:
            print(
                f"Speedup: {baseline / indexed:.2f}x"
            )

        with conn.cursor() as cur:
            cur.execute(
                "SELECT to_regclass(%s)",
                (f"public.{index}",)
            )

            assert cur.fetchone()[0] is not None

output = (
    Path(__file__).resolve().parent
    / "results"
    / "remaining_comparisons.csv"
)

with output.open(
    "w",
    newline="",
    encoding="utf-8"
) as file:
    writer = csv.DictWriter(
        file,
        fieldnames=results[0].keys()
    )
    writer.writeheader()
    writer.writerows(results)

print("\nAll comparisons completed!")
print("Total measurements:", len(results))
print("Original indexes preserved.")
print("Saved to:", output)