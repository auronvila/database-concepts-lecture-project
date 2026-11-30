import psycopg
from getpass import getpass

password = getpass("PostgreSQL şifreni gir: ")

query = """
SELECT id, customer_id, ordered_at, status
FROM "order"
WHERE customer_id = 42
ORDER BY ordered_at DESC
"""

with psycopg.connect(
    host="localhost",
    port=5432,
    dbname="inventory_research",
    user="postgres",
    password=password
) as conn:

    with conn.cursor() as cur:
        cur.execute(
            "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) "
            + query
        )

        plan = cur.fetchone()[0][0]

        print("\nPerformans ölçümü başarılı!")
        print("Execution Time:",
              plan["Execution Time"], "ms")
        print("Planning Time:",
              plan["Planning Time"], "ms")
        print("Scan Type:",
              plan["Plan"]["Node Type"])