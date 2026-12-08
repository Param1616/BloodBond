import { sanitizeText } from '../middleware/validate.js';

export function respondToRequest(req, res) {
    const db = req.app.locals.db;
    const requestId = Number(req.params.id);
    const responseStatus = String(req.body.response_status || '').trim().toUpperCase();
    const message = sanitizeText(req.body.message || '', 400);

    if (!Number.isInteger(requestId) || requestId <= 0) {
        return res.status(400).json({ error: 'Invalid request ID' });
    }
    if (!['ACCEPTED', 'DECLINED'].includes(responseStatus)) {
        return res.status(400).json({ error: 'response_status must be ACCEPTED or DECLINED' });
    }

    const bloodRequest = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(requestId);
    if (!bloodRequest) {
        return res.status(404).json({ error: 'Blood request not found' });
    }
    if (bloodRequest.requester_id === req.user.id) {
        return res.status(400).json({ error: 'You cannot respond to your own blood request' });
    }
    if (!['OPEN', 'RESPONDED'].includes(bloodRequest.status)) {
        return res.status(400).json({ error: `Cannot respond to a ${bloodRequest.status} blood request` });
    }

    const duplicate = db.prepare(
        'SELECT id FROM donor_responses WHERE request_id = ? AND donor_id = ?'
    ).get(requestId, req.user.id);

    if (duplicate) {
        return res.status(409).json({ error: 'You have already responded to this blood request' });
    }

    try {
        db.exec('BEGIN');
        const insertRes = db.prepare(`
            INSERT INTO donor_responses (request_id, donor_id, response_status, message)
            VALUES (?, ?, ?, ?)
        `).run(requestId, req.user.id, responseStatus, message);

        // Transition OPEN -> RESPONDED when a donor accepts, never FULFILLED automatically
        if (responseStatus === 'ACCEPTED' && bloodRequest.status === 'OPEN') {
            db.prepare(`
                UPDATE blood_requests SET status = 'RESPONDED', updated_at = datetime('now') WHERE id = ?
            `).run(requestId);
        }
        db.exec('COMMIT');

        const created = db.prepare('SELECT * FROM donor_responses WHERE id = ?')
            .get(Number(insertRes.lastInsertRowid));

        return res.status(201).json({
            message: `Response (${responseStatus}) recorded successfully`,
            response: created
        });
    } catch (err) {
        try { db.exec('ROLLBACK'); } catch { /* ignore */ }
        throw err;
    }
}

export function getRequestResponses(req, res) {
    const db = req.app.locals.db;
    const requestId = Number(req.params.id);

    if (!Number.isInteger(requestId) || requestId <= 0) {
        return res.status(400).json({ error: 'Invalid request ID' });
    }

    const bloodRequest = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(requestId);
    if (!bloodRequest) {
        return res.status(404).json({ error: 'Blood request not found' });
    }

    if (bloodRequest.requester_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Only the request owner or admin can view donor responses' });
    }

    const responses = db.prepare(`
        SELECT
            dr.id,
            dr.request_id,
            dr.donor_id,
            dr.response_status,
            dr.message,
            dr.created_at,
            dr.updated_at,
            u.full_name AS donor_name,
            u.email AS donor_email,
            u.phone AS donor_phone,
            dp.blood_group AS donor_blood_group,
            dp.city AS donor_city,
            dp.locality AS donor_locality,
            dp.availability_status AS donor_availability
        FROM donor_responses dr
        INNER JOIN users u ON u.id = dr.donor_id
        LEFT JOIN donor_profiles dp ON dp.user_id = dr.donor_id
        WHERE dr.request_id = ?
        ORDER BY dr.created_at DESC
    `).all(requestId);

    return res.json({ responses });
}

export function updateResponse(req, res) {
    const db = req.app.locals.db;
    const responseId = Number(req.params.id);
    const responseStatus = req.body.response_status ? String(req.body.response_status).trim().toUpperCase() : null;
    const message = req.body.message !== undefined ? sanitizeText(req.body.message, 400) : null;

    if (!Number.isInteger(responseId) || responseId <= 0) {
        return res.status(400).json({ error: 'Invalid response ID' });
    }

    const existing = db.prepare('SELECT * FROM donor_responses WHERE id = ?').get(responseId);
    if (!existing) {
        return res.status(404).json({ error: 'Response not found' });
    }
    if (existing.donor_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'You can only update your own responses' });
    }

    const nextStatus = responseStatus || existing.response_status;
    if (!['ACCEPTED', 'DECLINED'].includes(nextStatus)) {
        return res.status(400).json({ error: 'response_status must be ACCEPTED or DECLINED' });
    }

    const nextMessage = message !== null ? message : existing.message;

    db.prepare(`
        UPDATE donor_responses
        SET response_status = ?, message = ?, updated_at = datetime('now')
        WHERE id = ?
    `).run(nextStatus, nextMessage, responseId);

    const updated = db.prepare('SELECT * FROM donor_responses WHERE id = ?').get(responseId);
    return res.json({ message: 'Response updated', response: updated });
}
