import {pool} from '../../db/pool.js';

export async function getCategories(req, res) {
    try {
        const result = await pool.query(
            'SELECT id, name FROM category ORDER BY id'
        );

        return res.status(200).json(result.rows);
    } catch (error) {
        console.error('Failed to retrieve categories:', error);
        return res.status(500).json({
            message: 'Internal server error',
        });
    }
}

export async function getCategoryById(req, res) {
    const reqId = Number(req.url.split("/")[1])

    if (!reqId || typeof reqId !== "number") {
        return res.status(501).json({message: "Invalid request id"});
    }
    const result = await pool.query(`SELECT id, name
                                     FROM category
                                     WHERE id = $1
                                     ORDER BY category.id`, [reqId])
    return res.status(200).json(result.rows);
}

export async function createCategory(req, res) {
    const name = req.body?.name;

    if (typeof name !== 'string') {
        return res.status(400).json({
            message: 'name must be a string',
        });
    }

    const trimmedName = name.trim();

    if (!trimmedName || trimmedName.length > 100) {
        return res.status(400).json({
            message: 'name must contain 1 to 100 characters',
        });
    }

    try {
        const result = await pool.query(`INSERT INTO category (name)
                                         VALUES ($1)`, [name])

        return res.status(201).json({message: "created"})
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                message: 'Category with this name already exists',
            });
        }

        console.error('Error creating category:', error);

        return res.status(500).json({
            message: 'Internal server error',
        });
    }
}

async function getCategoryByName(name) {
    const result = await pool.query(`SELECT id, name
                                     FROM category
                                     WHERE name = $1
                                     ORDER BY category.id`, [name])

    return result.rows.length
}
