export function notFoundHandler(req, res) {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, _next) {
    if (process.env.NODE_ENV !== 'test') {
        console.error('[BloodBond Error]', err.message);
    }
    const status = err.status || 500;
    const message = status < 500 ? err.message : 'An internal server error occurred';
    res.status(status).json({ error: message });
}
