import 'dotenv/config';
import express from 'express';
import categoryRouter from './modules/category/category.routes.js';
import {pool} from './db/pool.js';
import productRouter from './modules/product/product.routes.js';
import customerRouter from './modules/customer/customer.routes.js';
import orderRouter from './modules/order/order.routes.js';

const PORT = Number(process.env.PORT || 8000);

async function bootstrap() {
    try {
        const app = express();
        app.use(express.json());

        await pool.query('SELECT 1');

        console.log('PostgreSQL connected successfully');

        app.listen(PORT, () => {
            console.log(`Server running at http://localhost:${PORT}`);
        });

        app.get('/health', (req, res) => {
            res.json({
                status: 'ok',
                message: 'Inventory API is running',
            });
        });
        app.use('/api/categories', categoryRouter);
        app.use('/api/products', productRouter);
        app.use('/api/customers', customerRouter);
        app.use("/api/orders", orderRouter)

    } catch (error) {
        console.error('Application startup failed:', error);
        await pool.end();
        process.exitCode = 1;
    }
}

bootstrap();
