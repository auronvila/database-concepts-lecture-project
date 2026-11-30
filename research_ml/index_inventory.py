from getpass import getpass
from pathlib import Path
import pandas as pd
import psycopg

password = getpass("PostgreSQL şifreni gir: ")

sql = """
SELECT
    tablename AS table_name,
    indexname AS index_name,
    indexdef AS index_definition,
    pg_relation_size(
        (quote_ident(schemaname) || '.' ||
         quote_ident(indexname))::regclass
    ) AS index_size_bytes
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;
"""

with psycopg.connect(
    host="localhost",
    port=5432,
    dbname="inventory_research",
    user="postgres",
    password=password
) as conn:
    with conn.cursor() as cur:
        cur.execute(sql)
        rows = cur.fetchall()
        columns = [c.name for c in cur.description]

df = pd.DataFrame(rows, columns=columns)

output = (
    Path(__file__).resolve().parent
    / "results"
    / "index_inventory.csv"
)

df.to_csv(output, index=False)

print("\nINDEX INVENTORY")
print(df[[
    "table_name",
    "index_name",
    "index_size_bytes"
]].to_string(index=False))

print("\nSaved to:", output)