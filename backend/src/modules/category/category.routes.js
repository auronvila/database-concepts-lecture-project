
import { Router } from 'express';
import {
    getCategories,
    getCategoryById,
    createCategory,
} from './category.controller.js';

const router = Router();

router.get('/', getCategories);
router.get('/:id', getCategoryById);
router.post('/', createCategory);

export default router;
