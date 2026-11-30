import psycopg
from getpass import getpass

password = getpass("PostgreSQL şifreni gir: ")

try:
    with psycopg.connect(
        host="localhost",
        port=5432,
        dbname="inventory_research",
        user="postgres",
        password=password,
        connect_timeout=5
    ) as conn:

        with conn.cursor() as cur:
            cur.execute("SELECT current_database(), version()")
            database, version = cur.fetchone()

            cur.execute('SELECT COUNT(*) FROM "order"')
            order_count = cur.fetchone()[0]

            print("\nBağlantı başarılı!")
            print("Database:", database)
            print("PostgreSQL:", version.split(",")[0])
            print("Toplam sipariş:", order_count)

except psycopg.Error as error:
    print("\nBağlantı hatası:", error)