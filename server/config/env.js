import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const config = {
    rootDir: ROOT_DIR,
    port: Number(process.env.PORT) || 4000,
    nodeEnv: process.env.NODE_ENV || 'development',
    dbPath: process.env.DB_PATH
        ? path.resolve(ROOT_DIR, process.env.DB_PATH)
        : process.env.VERCEL
            ? '/tmp/bloodbond.sqlite'
            : path.join(ROOT_DIR, 'data', 'bloodbond.sqlite'),
    jwtSecret: process.env.JWT_SECRET || 'bloodbond-dev-fallback-secret-do-not-use-in-prod',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
};

export default config;
