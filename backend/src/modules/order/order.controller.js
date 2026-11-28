import {pool} from '../../db/pool.js';
import {
    ORDER_STATUSES,
    parseId,
    validateCreateOrder,
    validateStatusChange,
} from './order.validation.js';

// One query used by both the list and the detail endpoint.
// $1 = order id filter, $2 = customer id filter, $3 = status filter (NULL = no filter)
const ORDER_SELECT = `
    SELECT o.id          AS order_id,
           o.ordered_at,
           o.status,
           o.customer_id,
           c.name        AS customer_name,
           c.email       AS customer_email,

           COALESCE(
                   SUM(oi.quantity * oi.unit_price),
                   0
           )             AS total_amount,

           COALESCE(SUM(oi.quantity), 0)::int AS item_count,

           COALESCE(
                           JSON_AGG(
                           JSON_BUILD_OBJECT(
                                   'product_id', p.id,
                                   'product_name', p.name,
                                   'quantity', oi.quantity,
                                   'unit_price', oi.unit_price,
                                   'line_total', oi.quantity * oi.unit_price
                           )
                           ORDER BY oi.product_id
                                   ) FILTER (WHERE oi.product_id IS NOT NULL),
                           '[]'::json
           )             AS products

    FROM "order" o
             LEFT JOIN customer c
                       ON o.customer_id = c.id
             LEFT JOIN order_item oi
                       ON oi.order_id = o.id
             LEFT JOIN product p
                       ON p.id = oi.product_id

    WHERE ($1::int IS NULL OR o.id = $1)
      AND ($2::int IS NULL OR o.customer_id = $2)
      AND ($3::varchar IS NULL OR o.status = $3)

    GROUP BY o.id, c.id

    ORDER BY o.ordered_at DESC, o.id DESC
`;

const TRANSITIONS = {
    PLACED: ['SHIPPED', 'CANCELLED'],
    SHIPPED: ['DELIVERED'],
    DELIVERED: [],
    CANCELLED: [],
};

async function restoreStock(client, orderId) {
    await client.query(`
        UPDATE product p
        SET stock = p.stock + oi.quantity
        FROM order_item oi
        WHERE oi.order_id = $1
          AND p.id = oi.product_id
    `, [orderId]);
}

// GET /api/orders?customer_id=1&status=PLACED
export async function getOrders(req, res) {
    let customerId = null;
    let status = null;

    if (req.query.customer_id !== undefined) {
        customerId = parseId(String(req.query.customer_id));
        if (customerId === null) {
            return res.status(400).json({message: 'Invalid customer_id'});
        }
    }

    if (req.query.status !== undefined) {
        status = String(req.query.status).toUpperCase();
        if (!ORDER_STATUSES.includes(status)) {
            return res.status(400).json({
                message: `status must be one of ${ORDER_STATUSES.join(', ')}`,
            });
        }
    }

    try {
        const result = await pool.query(ORDER_SELECT, [null, customerId, status]);
        return res.status(200).json(result.rows);
    } catch (error) {
        console.error('getOrders:', error);
        return res.status(500).json({message: 'Internal server error'});
    }
}

// GET /api/orders/:id
export async function getOrderById(req, res) {
    const id = parseId(req.params.id);

    if (id === null) {
        return res.status(400).json({message: 'Invalid order ID'});
    }

    try {
        const result = await pool.query(ORDER_SELECT, [id, null, null]);

        if (result.rows.length === 0) {
            return res.status(404).json({message: 'Order not found'});
        }

        return res.status(200).json(result.rows[0]);
    } catch (error) {
        console.error('getOrderById:', error);
        return res.status(500).json({message: 'Internal server error'});
    }
}

// POST /api/orders
export async function createOrder(req, res) {
    const validation = validateCreateOrder(req.body);

    if (validation.error) {
        return res.status(400).json({message: validation.error});
    }

    const {customerId, items} = validation.value;

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const customer = await client.query(
            'SELECT id FROM customer WHERE id = $1',
            [customerId]
        );

        if (customer.rowCount < 1) {
            await client.query('ROLLBACK');
            return res.status(404).json({message: 'Customer not found'});
        }

        const insertedOrder = await client.query(`
            INSERT INTO "order" (customer_id)
            VALUES ($1)
            RETURNING id
        `, [customerId]);

        const orderId = insertedOrder.rows[0].id;

        // Items are sorted by product_id (see validation) so concurrent
        // orders lock product rows in the same order and cannot deadlock.
        for (const item of items) {
            // Atomic "check and decrement": the row is only updated if enough stock exists.
            const updatedProduct = await client.query(`
                UPDATE product
                SET stock = stock - $1
                WHERE id = $2
                  AND stock >= $1
                RETURNING id, price, stock
            `, [item.quantity, item.product_id]);

            if (updatedProduct.rowCount === 0) {
                await client.query('ROLLBACK');

                return res.status(409).json({
                    message: 'Product not found or insufficient stock',
                    product_id: item.product_id,
                });
            }

            const unitPrice = updatedProduct.rows[0].price;

            await client.query(`
                INSERT INTO order_item (order_id, product_id, quantity, unit_price)
                VALUES ($1, $2, $3, $4)
            `, [orderId, item.product_id, item.quantity, unitPrice]);
        }

        await client.query('COMMIT');

        return res.status(201).json({message: 'Order was created', order_id: orderId});
    } catch (error) {
        console.error('createOrder:', error);
        await client.query('ROLLBACK');
        return res.status(500).json({message: 'Internal server error'});
    } finally {
        client.release();
    }
}

// PATCH /api/orders/:id/status   body: { "status": "SHIPPED" }
export async function updateOrderStatus(req, res) {
    const id = parseId(req.params.id);

    if (id === null) {
        return res.status(400).json({message: 'Invalid order ID'});
    }

    const validation = validateStatusChange(req.body);

    if (validation.error) {
        return res.status(400).json({message: validation.error});
    }

    const nextStatus = validation.value.status;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // Lock the order row so two requests cannot change it at the same time
        const current = await client.query(
            'SELECT status FROM "order" WHERE id = $1 FOR UPDATE',
            [id]
        );

        if (current.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({message: 'Order not found'});
        }

        const currentStatus = current.rows[0].status;

        if (!TRANSITIONS[currentStatus]?.includes(nextStatus)) {
            await client.query('ROLLBACK');
            return res.status(409).json({
                message: `Cannot change status from ${currentStatus} to ${nextStatus}`,
            });
        }

        if (nextStatus === 'CANCELLED') {
            await restoreStock(client, id);
        }

        await client.query(
            'UPDATE "order" SET status = $1 WHERE id = $2',
            [nextStatus, id]
        );

        await client.query('COMMIT');

        const result = await pool.query(ORDER_SELECT, [id, null, null]);
        return res.status(200).json(result.rows[0]);
    } catch (error) {
        console.error('updateOrderStatus:', error);
        await client.query('ROLLBACK');
        return res.status(500).json({message: 'Internal server error'});
    } finally {
        client.release();
    }
}

export async function deleteOrder(req, res) {
    const id = parseId(req.params.id);

    if (id === null) {
        return res.status(400).json({message: 'Invalid order ID'});
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const current = await client.query(
            'SELECT status FROM "order" WHERE id = $1 FOR UPDATE',
            [id]
        );

        if (current.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({message: 'Order not found'});
        }

        const status = current.rows[0].status;

        if (status === 'PLACED') {
            await restoreStock(client, id);
        }

        await client.query('DELETE FROM order_item WHERE order_id = $1', [id]);
        await client.query('DELETE FROM "order" WHERE id = $1', [id]);

        await client.query('COMMIT');
        return res.status(204).end();
    } catch (error) {
        console.error('deleteOrder:', error);
        await client.query('ROLLBACK');
        return res.status(500).json({message: 'Internal server error'});
    } finally {
        client.release();
    }
}
