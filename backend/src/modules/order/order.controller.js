import {pool} from '../../db/pool.js';
import {validateCreateOrder} from "./order.validation.js";


export async function getOrders(req, res) {
    const result = await pool.query(`

        SELECT o.id   AS order_id,
               o.ordered_at,
               o.status,
               c.name AS customer_name,

               COALESCE(
                       SUM(oi.quantity * oi.unit_price),
                       0
               )      AS total_amount,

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
               )      AS products

        FROM "order" o
                 LEFT JOIN customer c
                           ON o.customer_id = c.id
                 LEFT JOIN order_item oi
                           ON oi.order_id = o.id
                 LEFT JOIN product p
                           ON p.id = oi.product_id

        GROUP BY o.id, c.id

        ORDER BY o.ordered_at DESC, o.id DESC;
    `)

    return res.status(200).json(result.rows)

}


export async function createOrder(req, res) {
    const validation = validateCreateOrder(req.body);

    if (validation.error) {
        return res.status(400).json({
            message: validation.error,
        });
    }

    const {customerId, items} = validation.value;

    const pConnect = await pool.connect()

    try {
        await pConnect.query(`BEGIN`)

        const customer = await pConnect.query(`SELECT *
                                               FROM customer
                                               WHERE id = $1`, [customerId])

        if (customer.rowCount < 1) {
            await pConnect.query(`ROLLBACK`)
            return res.status(404).json({message: "customer not found"})
        }

        const insertedOrder = await pConnect.query(`INSERT INTO "order" (customer_id)
                                                    VALUES ($1)
                                                    RETURNING id`, [customerId])

        if (insertedOrder.rowCount < 1) {
            await pConnect.query(`ROLLBACK`)
            return res.status(403).json({message: "error in creating order"})
        }

        const orderId = insertedOrder.rows[0].id


        for (let i = 0; i < items.length; i++) {
            const item = items[i]

            const updatedProduct = await pConnect.query(
                `UPDATE product
                 SET stock = stock - $1
                 WHERE id = $2
                   AND stock >= $1
                 RETURNING id, price, stock`,
                [item.quantity, item.product_id]
            );


            if (updatedProduct.rowCount === 0) {
                await pConnect.query('ROLLBACK');

                return res.status(409).json({
                    message: 'Product not found or insufficient stock',
                    product_id: item.product_id,
                });
            }


            const unitPrice = updatedProduct.rows[0].price;

            await pConnect.query(`INSERT INTO order_item (order_id, product_id, quantity, unit_price)
                                  VALUES ($1, $2, $3, $4)`, [orderId, item.product_id, item.quantity, unitPrice])
        }
        await pConnect.query(`COMMIT;`)
        return res.status(201).json({message: "order was created", order_id: orderId,})
    } catch (e) {
        console.error('Error creating order:', e);

        await pConnect.query('ROLLBACK');

        return res.status(500).json({
            message: 'Internal server error',
        });
    } finally {
        pConnect.release();
    }

}

export function getOrderById(req, res) {

}
