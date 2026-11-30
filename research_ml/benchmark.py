import csv
from pathlib import Path
from getpass import getpass

import psycopg

QUERIES = {
    "Q1_customer_orders": """
        SELECT id, customer_id, ordered_at, status
        FROM "order"
        WHERE customer_id = 42
        ORDER BY ordered_at DESC
    """,

    "Q2_order_status": """
        SELECT id, customer_id, ordered_at, status
        FROM "order"
        WHERE status = 'DELIVERED'
        ORDER BY ordered_at DESC
    """,

    "Q3_sales_analysis": """
        SELECT p.id, p.name,
               SUM(oi.quantity) AS total_quantity,
               SUM(oi.quantity * oi.unit_price) AS total_revenue
        FROM order_item oi
        JOIN product p ON oi.product_id = p.id
        GROUP BY p.id, p.name
        ORDER BY total_revenue DESC
        LIMIT 10
    """,

    "Q4_low_stock": """
        SELECT id, name, stock, price
        FROM product
        WHERE stock < 50
        ORDER BY stock ASC
    """,

    "Q5_category_revenue": """
        SELECT c.id, c.name AS category_name,
               SUM(oi.quantity * oi.unit_price) AS total_revenue
        FROM category c
        JOIN product p ON p.category_id = c.id
        JOIN order_item oi ON oi.product_id = p.id
        GROUP BY c.id, c.name
        ORDER BY total_revenue DESC
    """
}

REPETITIONS = 20

password = getpass("PostgreSQL şifreni gir: ")

output_dir = Path(__file__).resolve().parent / "results"
output_dir.mkdir(exist_ok=True)
output_file = output_dir / "benchmark_results.csv"

results = []

with psycopg.connect(
    host="localhost",
    port=5432,
    dbname="inventory_research",
    user="postgres",
    password=password,
    connect_timeout=5,
    autocommit=True
) as conn:

    with conn.cursor() as cur:

        # Use normal PostgreSQL planner settings.
        cur.execute("RESET ALL")

        for name, query in QUERIES.items():

            print(f"\nTesting: {name}")

            # Warm-up runs are excluded from results.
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

                results.append({
                    "query": name,
                    "run": run,
                    "execution_time_ms": plan["Execution Time"],
                    "planning_time_ms": plan["Planning Time"],
                    "root_plan": plan["Plan"]["Node Type"],
                    "shared_hit_blocks": plan["Plan"].get(
                        "Shared Hit Blocks", 0
                    ),
                    "shared_read_blocks": plan["Plan"].get(
                        "Shared Read Blocks", 0
                    )
                })

            print(f"Completed: {REPETITIONS} runs")

with output_file.open(
    "w", newline="", encoding="utf-8"
) as file:
    writer = csv.DictWriter(
        file, fieldnames=results[0].keys()
    )
    writer.writeheader()
    writer.writerows(results)

print("\nBenchmark completed!")
print("Total measurements:", len(results))
print("Saved to:", output_file)