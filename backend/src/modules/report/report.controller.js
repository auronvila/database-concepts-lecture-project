import {pool} from '../../db/pool.js';

// GET /api/reports/summary
// Dashboard numbers: counts, revenue and orders per status.
export async function getSummary(req, res) {
    try {
        const [totals, byStatus, lowStock] = await Promise.all([
            pool.query(`
                SELECT (SELECT COUNT(*) FROM product)::int  AS product_count,
                       (SELECT COUNT(*) FROM customer)::int AS customer_count,
                       (SELECT COUNT(*) FROM category)::int AS category_count,
                       (SELECT COUNT(*) FROM "order")::int  AS order_count,
                       (SELECT COALESCE(SUM(stock), 0) FROM product)::int AS units_in_stock,
                       (SELECT COALESCE(SUM(price * stock), 0) FROM product) AS inventory_value,
                       (SELECT COALESCE(SUM(oi.quantity * oi.unit_price), 0)
                        FROM order_item oi
                                 JOIN "order" o ON o.id = oi.order_id
                        WHERE o.status <> 'CANCELLED') AS revenue
            `),
            pool.query(`
                SELECT status, COUNT(*)::int AS count
                FROM "order"
                GROUP BY status
                ORDER BY status
            `),
            pool.query(`
                SELECT p.id, p.name, p.stock, c.name AS category_name
                FROM product p
                         JOIN category c ON c.id = p.category_id
                WHERE p.stock <= $1
                ORDER BY p.stock, p.name
            `, [Number(req.query.low_stock_threshold) || 10]),
        ]);

        return res.status(200).json({
            ...totals.rows[0],
            orders_by_status: byStatus.rows,
            low_stock: lowStock.rows,
        });
    } catch (error) {
        console.error('getSummary:', error);
        return res.status(500).json({message: 'Internal server error'});
    }
}

// GET /api/reports/top-products
// Best-selling products (cancelled orders excluded).
export async function getTopProducts(req, res) {
    try {
        const result = await pool.query(`
            SELECT p.id,
                   p.name,
                   SUM(oi.quantity)::int             AS units_sold,
                   SUM(oi.quantity * oi.unit_price) AS revenue
            FROM order_item oi
                     JOIN "order" o ON o.id = oi.order_id
                     JOIN product p ON p.id = oi.product_id
            WHERE o.status <> 'CANCELLED'
            GROUP BY p.id
            ORDER BY units_sold DESC, revenue DESC
            LIMIT 5
        `);

        return res.status(200).json(result.rows);
    } catch (error) {
        console.error('getTopProducts:', error);
        return res.status(500).json({message: 'Internal server error'});
    }
}

// GET /api/reports/revenue-by-category
export async function getRevenueByCategory(req, res) {
    try {
        const result = await pool.query(`
            SELECT c.id,
                   c.name,
                   COALESCE(SUM(oi.quantity * oi.unit_price)
                            FILTER (WHERE o.status <> 'CANCELLED'), 0) AS revenue
            FROM category c
                     LEFT JOIN product p ON p.category_id = c.id
                     LEFT JOIN order_item oi ON oi.product_id = p.id
                     LEFT JOIN "order" o ON o.id = oi.order_id
            GROUP BY c.id
            ORDER BY revenue DESC, c.name
        `);

        return res.status(200).json(result.rows);
    } catch (error) {
        console.error('getRevenueByCategory:', error);
        return res.status(500).json({message: 'Internal server error'});
    }
}

// GET /api/reports/top-customers
export async function getTopCustomers(req, res) {
    try {
        const result = await pool.query(`
            SELECT cu.id,
                   cu.name,
                   cu.email,
                   COUNT(DISTINCT o.id)::int AS order_count,
                   COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS total_spent
            FROM customer cu
                     JOIN "order" o ON o.customer_id = cu.id AND o.status <> 'CANCELLED'
                     JOIN order_item oi ON oi.order_id = o.id
            GROUP BY cu.id
            ORDER BY total_spent DESC
            LIMIT 5
        `);

        return res.status(200).json(result.rows);
    } catch (error) {
        console.error('getTopCustomers:', error);
        return res.status(500).json({message: 'Internal server error'});
    }
}
