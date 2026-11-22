import {pool} from '../../db/pool.js';

function parseId(raw) {
    if (!/^\d+$/.test(raw)) return null;

    const id = Number(raw);
    return Number.isInteger(id) && id > 0 && id <= 2147483647
        ? id
        : null;
}

function validateProduct(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return {error: 'Invalid request body'};
    }

    const {name, price, stock, category_id} = body;

    if (typeof name !== 'string' ||
        !name.trim() ||
        name.trim().length > 150) {
        return {error: 'Name must contain 1 to 150 characters'};
    }

    // NUMERIC(10,2): up to 8 integer digits and 2 decimal places
    const validPriceType =
        typeof price === 'string' || typeof price === 'number';

    const priceText = String(price);

    if (!validPriceType ||
        !/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(priceText)) {
        return {error: 'Invalid price (maximum 2 decimal places)'};
    }

    if (!Number.isInteger(stock) ||
        stock < 0 || stock > 2147483647) {
        return {error: 'Stock must be a nonnegative integer'};
    }

    if (!Number.isInteger(category_id) ||
        category_id <= 0 || category_id > 2147483647) {
        return {error: 'Invalid category_id'};
    }

    return {
        value: {
            name: name.trim(),
            price: priceText,
            stock,
            category_id,
        },
    };
}

export async function getProducts(req, res) {
    try {
        const result = await pool.query(`
            SELECT p.id,
                   p.name,
                   p.price,
                   p.stock,
                   p.category_id,
                   c.name AS category_name
            FROM product p
                     INNER JOIN category c ON c.id = p.category_id
            ORDER BY p.id
        `);

        return res.status(200).json(result.rows);
    } catch (error) {
        console.error('getProducts:', error);
        return res.status(500).json({
            message: 'Internal server error',
        });
    }
}

// GET /api/products/:id
export async function getProductById(req, res) {
    const id = parseId(req.params.id);

    if (id === null) {
        return res.status(400).json({message: 'Invalid product ID'});
    }

    try {
        const result = await pool.query(`
            SELECT p.id,
                   p.name,
                   p.price,
                   p.stock,
                   p.category_id,
                   c.name AS category_name
            FROM product p
                     INNER JOIN category c ON c.id = p.category_id
            WHERE p.id = $1
        `, [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Product not found',
            });
        }

        return res.status(200).json(result.rows[0]);
    } catch (error) {
        console.error('getProductById:', error);
        return res.status(500).json({
            message: 'Internal server error',
        });
    }
}

// POST /api/products
export async function createProduct(req, res) {
    const validation = validateProduct(req.body);

    if (validation.error) {
        return res.status(400).json({
            message: validation.error,
        });
    }

    const {name, price, stock, category_id} = validation.value;

    try {
        const result = await pool.query(`
            INSERT INTO product (name, price, stock, category_id)
            VALUES ($1, $2, $3, $4)
            RETURNING *
        `, [name, price, stock, category_id]);

        return res.status(201).json(result.rows[0]);
    } catch (error) {
        if (error.code === '23503') {
            return res.status(400).json({
                message: 'Category does not exist',
            });
        }

        console.error('createProduct:', error);
        return res.status(500).json({
            message: 'Internal server error',
        });
    }
}

// PUT /api/products/:id
export async function updateProduct(req, res) {
    const id = parseId(req.params.id);

    if (id === null) {
        return res.status(400).json({message: 'Invalid product ID'});
    }

    const validation = validateProduct(req.body);

    if (validation.error) {
        return res.status(400).json({
            message: validation.error,
        });
    }

    const {name, price, stock, category_id} = validation.value;

    try {
        const result = await pool.query(`
            UPDATE product
            SET name        = $1,
                price       = $2,
                stock       = $3,
                category_id = $4
            WHERE id = $5
            RETURNING *
        `, [name, price, stock, category_id, id]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Product not found',
            });
        }

        return res.status(200).json(result.rows[0]);
    } catch (error) {
        if (error.code === '23503') {
            return res.status(400).json({
                message: 'Category does not exist',
            });
        }

        console.error('updateProduct:', error);
        return res.status(500).json({
            message: 'Internal server error',
        });
    }
}

// DELETE /api/products/:id
export async function deleteProduct(req, res) {
    const id = parseId(req.params.id);

    if (id === null) {
        return res.status(400).json({message: 'Invalid product ID'});
    }

    try {
        const result = await pool.query(
            'DELETE FROM product WHERE id = $1 RETURNING id',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Product not found',
            });
        }

        return res.status(204).end();
    } catch (error) {
        if (error.code === '23503') {
            return res.status(409).json({
                message: 'Product is referenced by existing orders',
            });
        }

        console.error('deleteProduct:', error);
        return res.status(500).json({
            message: 'Internal server error',
        });
    }
}
