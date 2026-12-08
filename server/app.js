import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import config from './config/env.js';
import { getDatabase } from './db/database.js';
import { runMigrations } from './db/migrations.js';
import authRoutes from './routes/auth.routes.js';
import donorRoutes from './routes/donor.routes.js';
import requestRoutes from './routes/request.routes.js';
import responseRoutes from './routes/response.routes.js';
import hospitalRoutes from './routes/hospital.routes.js';
import adminRoutes from './routes/admin.routes.js';
import mapRoutes from './routes/map.routes.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

export function createApp(options = {}) {
    const app = express();
    const db = options.db || getDatabase(options.dbPath);
    runMigrations(db);
    app.locals.db = db;

    app.use(helmet({
        contentSecurityPolicy: false,
        crossOriginEmbedderPolicy: false
    }));

    app.use(cors({
        origin: (origin, callback) => {
            if (!origin || config.corsOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(null, true); // Allow same-origin/local dev tools
        },
        credentials: true
    }));

    app.use(express.json({ limit: '1mb' }));
    app.use(express.urlencoded({ extended: true }));

    // Health check & public stats
    app.get('/api/health', (_req, res) => {
        res.json({ status: 'ok', service: 'BloodBond API', timestamp: new Date().toISOString() });
    });

    app.get('/api/stats/public', (req, res) => {
        const database = req.app.locals.db;
        const donors = database.prepare('SELECT COUNT(*) as cnt FROM donor_profiles').get().cnt;
        const activeRequests = database.prepare("SELECT COUNT(*) as cnt FROM blood_requests WHERE status IN ('OPEN','RESPONDED')").get().cnt;
        const fulfilledRequests = database.prepare("SELECT COUNT(*) as cnt FROM blood_requests WHERE status = 'FULFILLED'").get().cnt;
        const verifiedHospitals = database.prepare("SELECT COUNT(*) as cnt FROM hospitals WHERE verification_status = 'VERIFIED'").get().cnt;
        res.json({ donors, activeRequests, fulfilledRequests, verifiedHospitals });
    });

    // API Routes
    app.use('/api/auth', authRoutes);
    app.use('/api/donors', donorRoutes);
    app.use('/api/requests', requestRoutes);
    app.use('/api/responses', responseRoutes);
    app.use('/api/hospitals', hospitalRoutes);
    app.use('/api/admin', adminRoutes);
    app.use('/api/map', mapRoutes);

    // 404 for unknown /api routes
    app.use('/api', notFoundHandler);

    // Serve Vite production build (dist/) if present, with SPA fallback
    const distDir = path.join(config.rootDir, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api')) return next();
        res.sendFile(path.join(distDir, 'index.html'), (err) => {
            if (err) res.status(404).send('Frontend build not found. Run npm run build or use Vite dev server.');
        });
    });

    app.use(errorHandler);
    return app;
}
