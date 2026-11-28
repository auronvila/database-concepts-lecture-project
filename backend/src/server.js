import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import express from 'express';
import {pool} from './db/pool.js';
import categoryRouter from './modules/category/category.routes.js';
import productRouter from './modules/product/product.routes.js';
import customerRouter from './modules/customer/customer.routes.js';
import orderRouter from './modules/order/order.routes.js';
import reportRouter from './modules/report/report.routes.js';

const PORT = Number(process.env.PORT || 8000);
const FRONTEND_DIST = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../frontend/dist'
);

async function bootstrap() {
    try {
        await pool.query('SELECT 1');
        console.log('PostgreSQL connected successfully');

        const app = express();
        app.use(express.json());

        app.get('/health', (req, res) => {
            res.json({status: 'ok', message: 'Inventory API is running'});
        });

        app.use('/api/categories', categoryRouter);
        app.use('/api/products', productRouter);
        app.use('/api/customers', customerRouter);
        app.use('/api/orders', orderRouter);
        app.use('/api/reports', reportRouter);

        app.use('/api', (req, res) => {
            res.status(404).json({message: 'Endpoint not found'});
        });

        // Serve the built UI (cd frontend && pnpm build) from the same server
        if (fs.existsSync(FRONTEND_DIST)) {
            app.use(express.static(FRONTEND_DIST));
            app.get('/{*splat}', (req, res) => {
                res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
            });
        }

        // Malformed JSON bodies and any other unhandled errors
        app.use((error, req, res, next) => {
            if (error.type === 'entity.parse.failed') {
                return res.status(400).json({message: 'Malformed JSON body'});
            }
            console.error('Unhandled error:', error);
            return res.status(500).json({message: 'Internal server error'});
        });

        app.listen(PORT, () => {
            console.log(`Server running at http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error('Application startup failed:', error);
        await pool.end();
        process.exitCode = 1;
    }
}

bootstrap();
