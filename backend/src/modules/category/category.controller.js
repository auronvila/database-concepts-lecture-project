import {pool} from '../../db/pool.js';

function parseId(raw) {
    if (!/^\d+$/.test(raw)) return null;

    const id = Number(raw);
    return Number.isInteger(id) && id > 0 && id <= 2147483647
        ? id
        : null;
}

function validateCategory(body) {
    const name = body?.name;

    if (typeof name !== 'string') {
        return {error: 'name must be a string'};
    }

    const trimmedName = name.trim();

    if (!trimmedName || trimmedName.length > 100) {
        return {error: 'name must contain 1 to 100 characters'};
    }

    return {value: {name: trimmedName}};
}

// GET /api/categories
export async function getCategories(req, res) {
    try {
        const result = await pool.query(`
            SELECT c.id,
                   c.name,
                   COUNT(p.id)::int AS product_count
            FROM category c
                     LEFT JOIN product p ON p.category_id = c.id
            GROUP BY c.id
            ORDER BY c.id
        `);

        return res.status(200).json(result.rows);
    } catch (error) {
        console.error('getCategories:', error);
        return res.status(500).json({message: 'Internal server error'});
    }
}

// GET /api/categories/:id
export async function getCategoryById(req, res) {
    const id = parseId(req.params.id);

    if (id === null) {
        return res.status(400).json({message: 'Invalid category ID'});
    }

    try {
        const result = await pool.query(
            'SELECT id, name FROM category WHERE id = $1',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({message: 'Category not found'});
        }

        return res.status(200).json(result.rows[0]);
    } catch (error) {
        console.error('getCategoryById:', error);
        return res.status(500).json({message: 'Internal server error'});
    }
}

// POST /api/categories
export async function createCategory(req, res) {
    const validation = validateCategory(req.body);

    if (validation.error) {
        return res.status(400).json({message: validation.error});
    }

    try {
        const result = await pool.query(`
            INSERT INTO category (name)
            VALUES ($1)
            RETURNING id, name
        `, [validation.value.name]);

        return res.status(201).json(result.rows[0]);
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                message: 'Category with this name already exists',
            });
        }

        console.error('createCategory:', error);
        return res.status(500).json({message: 'Internal server error'});
    }
}

// PUT /api/categories/:id
export async function updateCategory(req, res) {
    const id = parseId(req.params.id);

    if (id === null) {
        return res.status(400).json({message: 'Invalid category ID'});
    }

    const validation = validateCategory(req.body);

    if (validation.error) {
        return res.status(400).json({message: validation.error});
    }

    try {
        const result = await pool.query(`
            UPDATE category
            SET name = $1
            WHERE id = $2
            RETURNING id, name
        `, [validation.value.name, id]);

        if (result.rows.length === 0) {
            return res.status(404).json({message: 'Category not found'});
        }

        return res.status(200).json(result.rows[0]);
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                message: 'Category with this name already exists',
            });
        }

        console.error('updateCategory:', error);
        return res.status(500).json({message: 'Internal server error'});
    }
}

// DELETE /api/categories/:id
export async function deleteCategory(req, res) {
    const id = parseId(req.params.id);

    if (id === null) {
        return res.status(400).json({message: 'Invalid category ID'});
    }

    try {
        const result = await pool.query(
            'DELETE FROM category WHERE id = $1 RETURNING id',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({message: 'Category not found'});
        }

        return res.status(204).end();
    } catch (error) {
        if (error.code === '23503') {
            return res.status(409).json({
                message: 'Category has products and cannot be deleted',
            });
        }

        console.error('deleteCategory:', error);
        return res.status(500).json({message: 'Internal server error'});
    }
}
