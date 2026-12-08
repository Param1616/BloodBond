import jwt from 'jsonwebtoken';
import config from '../config/env.js';

function extractToken(req) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7).trim();
    }
    if (req.headers.cookie) {
        const match = req.headers.cookie.match(/(?:^|;\s*)bb_token=([^;]+)/);
        if (match) return decodeURIComponent(match[1]);
    }
    return null;
}

export function authenticateToken(req, res, next) {
    const token = extractToken(req);
    if (!token) {
        return res.status(401).json({ error: 'Authentication required' });
    }

    try {
        const payload = jwt.verify(token, config.jwtSecret);
        const db = req.app.locals.db;
        const user = db.prepare(`
            SELECT id, full_name, email, role, phone, wallet_address, is_suspended, created_at, updated_at
            FROM users WHERE id = ?
        `).get(payload.userId);

        if (!user) {
            return res.status(401).json({ error: 'Invalid or expired session' });
        }
        if (user.is_suspended) {
            return res.status(403).json({ error: 'Account is suspended. Contact administrator.' });
        }

        req.user = user;
        next();
    } catch {
        return res.status(401).json({ error: 'Invalid or expired token' });
    }
}

export function optionalAuth(req, res, next) {
    const token = extractToken(req);
    if (!token) {
        req.user = null;
        return next();
    }

    try {
        const payload = jwt.verify(token, config.jwtSecret);
        const db = req.app.locals.db;
        const user = db.prepare(`
            SELECT id, full_name, email, role, phone, wallet_address, is_suspended, created_at, updated_at
            FROM users WHERE id = ?
        `).get(payload.userId);

        req.user = (user && !user.is_suspended) ? user : null;
    } catch {
        req.user = null;
    }
    next();
}

export function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Insufficient permissions for this action' });
        }
        next();
    };
}
