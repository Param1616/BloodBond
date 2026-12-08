export function getStats(req, res) {
    const db = req.app.locals.db;

    const totalUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
    const totalDonors = db.prepare('SELECT COUNT(*) as cnt FROM donor_profiles').get().cnt;
    const availableDonors = db.prepare("SELECT COUNT(*) as cnt FROM donor_profiles WHERE availability_status = 'AVAILABLE'").get().cnt;
    const totalRequests = db.prepare('SELECT COUNT(*) as cnt FROM blood_requests').get().cnt;
    const activeRequests = db.prepare("SELECT COUNT(*) as cnt FROM blood_requests WHERE status IN ('OPEN', 'RESPONDED')").get().cnt;
    const fulfilledRequests = db.prepare("SELECT COUNT(*) as cnt FROM blood_requests WHERE status = 'FULFILLED'").get().cnt;
    const totalResponses = db.prepare('SELECT COUNT(*) as cnt FROM donor_responses').get().cnt;
    const totalHospitals = db.prepare('SELECT COUNT(*) as cnt FROM hospitals').get().cnt;
    const verifiedHospitals = db.prepare("SELECT COUNT(*) as cnt FROM hospitals WHERE verification_status = 'VERIFIED'").get().cnt;

    return res.json({
        stats: {
            totalUsers,
            totalDonors,
            availableDonors,
            totalRequests,
            activeRequests,
            fulfilledRequests,
            totalResponses,
            totalHospitals,
            verifiedHospitals
        }
    });
}

export function listUsers(req, res) {
    const db = req.app.locals.db;
    const users = db.prepare(`
        SELECT id, full_name, email, role, phone, is_suspended, created_at, updated_at
        FROM users
        ORDER BY created_at DESC
    `).all();
    return res.json({ users });
}

export function toggleUserSuspension(req, res) {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid user ID' });
    }
    if (id === req.user.id) {
        return res.status(400).json({ error: 'You cannot suspend your own administrator account' });
    }

    const user = db.prepare('SELECT id, role, is_suspended FROM users WHERE id = ?').get(id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    const nextSuspended = req.body.is_suspended !== undefined
        ? (req.body.is_suspended ? 1 : 0)
        : (user.is_suspended ? 0 : 1);

    db.prepare("UPDATE users SET is_suspended = ?, updated_at = datetime('now') WHERE id = ?")
        .run(nextSuspended, id);

    return res.json({
        message: nextSuspended ? 'User suspended' : 'User unsuspended',
        is_suspended: Boolean(nextSuspended)
    });
}

export function deleteUser(req, res) {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid user ID' });
    }
    if (id === req.user.id) {
        return res.status(400).json({ error: 'You cannot delete your own administrator account' });
    }

    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    return res.json({ message: 'User deleted' });
}

export function listAllRequests(req, res) {
    const db = req.app.locals.db;
    const requests = db.prepare(`
        SELECT br.*, u.full_name AS requester_name, u.email AS requester_email,
               (SELECT COUNT(*) FROM donor_responses dr WHERE dr.request_id = br.id) AS response_count
        FROM blood_requests br
        INNER JOIN users u ON u.id = br.requester_id
        ORDER BY br.created_at DESC
    `).all();
    return res.json({ requests });
}

export function adminUpdateRequest(req, res) {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const status = String(req.body.status || '').trim().toUpperCase();
    const VALID = ['OPEN', 'RESPONDED', 'FULFILLED', 'CANCELLED', 'EXPIRED'];

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid request ID' });
    }
    if (!VALID.includes(status)) {
        return res.status(400).json({ error: 'Invalid status' });
    }

    const existing = db.prepare('SELECT id FROM blood_requests WHERE id = ?').get(id);
    if (!existing) {
        return res.status(404).json({ error: 'Request not found' });
    }

    db.prepare("UPDATE blood_requests SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
    const updated = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(id);
    return res.json({ message: `Request updated to ${status}`, request: updated });
}

export function verifyHospital(req, res) {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const verificationStatus = String(req.body.verification_status || '').trim().toUpperCase();

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid hospital ID' });
    }
    if (!['VERIFIED', 'REJECTED', 'PENDING'].includes(verificationStatus)) {
        return res.status(400).json({ error: 'verification_status must be VERIFIED, REJECTED, or PENDING' });
    }

    const hospital = db.prepare('SELECT id FROM hospitals WHERE id = ?').get(id);
    if (!hospital) {
        return res.status(404).json({ error: 'Hospital not found' });
    }

    db.prepare("UPDATE hospitals SET verification_status = ?, updated_at = datetime('now') WHERE id = ?")
        .run(verificationStatus, id);

    const updated = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(id);
    return res.json({ message: `Hospital marked as ${verificationStatus}`, hospital: updated });
}
