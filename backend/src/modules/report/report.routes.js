import {Router} from 'express';
import {
    getRevenueByCategory,
    getSummary,
    getTopCustomers,
    getTopProducts,
} from './report.controller.js';

const router = Router();

router.get('/summary', getSummary);
router.get('/top-products', getTopProducts);
router.get('/top-customers', getTopCustomers);
router.get('/revenue-by-category', getRevenueByCategory);

export default router;
