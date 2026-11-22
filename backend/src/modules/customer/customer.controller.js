import {pool} from '../../db/pool.js';

function parseId(raw) {
    if (!/^\d+$/.test(raw)) return null;

    const id = Number(raw);
    return Number.isInteger(id) && id > 0 && id <= 2147483647
        ? id
        : null;
}

function validateCustomer(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return {error: 'Invalid request body'};
    }

    const {name, email} = body;

    if (typeof name !== 'string' ||
        !name.trim() ||
        name.trim().length > 150) {
        return {error: 'Name must contain 1 to 150 characters'};
    }

    if (typeof email !== 'string') {
        return {error: 'Email must be a string'};
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (normalizedEmail.length > 255 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return {error: 'Invalid email address'};
    }

    return {
        value: {
            name: name.trim(),
            email: normalizedEmail,
        },
    };
}

// GET /api/customers
export async function getCustomers(req, res) {
    try {
        const result = await pool.query(`
            SELECT id, name, email
            FROM customer
            ORDER BY id
        `);

        return res.status(200).json(result.rows);
    } catch (error) {
        console.error('getCustomers:', error);
        return res.status(500).json({
            message: 'Internal server error',
        });
    }
}

// GET /api/customers/:id
export async function getCustomerById(req, res) {
    const id = parseId(req.params.id);

    if (id === null) {
        return res.status(400).json({message: 'Invalid customer ID'});
    }

    try {
        const result = await pool.query(
            'SELECT id, name, email FROM customer WHERE id = $1',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Customer not found',
            });
        }

        return res.status(200).json(result.rows[0]);
    } catch (error) {
        console.error('getCustomerById:', error);
        return res.status(500).json({
            message: 'Internal server error',
        });
    }
}

// POST /api/customers
export async function createCustomer(req, res) {
    const validation = validateCustomer(req.body);

    if (validation.error) {
        return res.status(400).json({
            message: validation.error,
        });
    }

    const {name, email} = validation.value;

    try {
        const result = await pool.query(`
            INSERT INTO customer (name, email)
            VALUES ($1, $2)
            RETURNING id, name, email
        `, [name, email]);

        return res.status(201).json(result.rows[0]);
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                message: 'Customer with this email already exists',
            });
        }

        console.error('createCustomer:', error);
        return res.status(500).json({
            message: 'Internal server error',
        });
    }
}

// PUT /api/customers/:id
export async function updateCustomer(req, res) {
    const id = parseId(req.params.id);

    if (id === null) {
        return res.status(400).json({message: 'Invalid customer ID'});
    }

    const validation = validateCustomer(req.body);

    if (validation.error) {
        return res.status(400).json({
            message: validation.error,
        });
    }

    const {name, email} = validation.value;

    try {
        const result = await pool.query(`
            UPDATE customer
            SET name  = $1,
                email = $2
            WHERE id = $3
            RETURNING id, name, email
        `, [name, email, id]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Customer not found',
            });
        }

        return res.status(200).json(result.rows[0]);
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                message: 'Customer with this email already exists',
            });
        }

        console.error('updateCustomer:', error);
        return res.status(500).json({
            message: 'Internal server error',
        });
    }
}

// DELETE /api/customers/:id
export async function deleteCustomer(req, res) {
    const id = parseId(req.params.id);

    if (id === null) {
        return res.status(400).json({message: 'Invalid customer ID'});
    }

    try {
        const result = await pool.query(
            'DELETE FROM customer WHERE id = $1 RETURNING id',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Customer not found',
            });
        }

        return res.status(204).end();
    } catch (error) {
        if (error.code === '23503') {
            return res.status(409).json({
                message: 'Customer has existing orders and cannot be deleted',
            });
        }

        console.error('deleteCustomer:', error);
        return res.status(500).json({
            message: 'Internal server error',
        });
    }
}
