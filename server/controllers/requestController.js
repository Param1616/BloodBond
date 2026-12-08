import { isValidBloodGroup, getCompatibleRecipientGroups, normalizeBloodGroup } from '../utils/bloodCompatibility.js';
import { sanitizeText, isValidDate } from '../middleware/validate.js';

const VALID_URGENCY = ['CRITICAL', 'URGENT', 'NORMAL'];
const VALID_STATUSES = ['OPEN', 'RESPONDED', 'FULFILLED', 'CANCELLED', 'EXPIRED'];

function formatRequestForViewer(row, viewer) {
    const isOwnerOrAdmin = viewer && (viewer.id === row.requester_id || viewer.role === 'admin');
    return {
        id: row.id,
        requester_id: row.requester_id,
        requester_name: row.requester_name,
        patient_name: isOwnerOrAdmin ? row.patient_name : undefined,
        blood_group: row.blood_group,
        units_required: row.units_required,
        hospital_name: row.hospital_name,
        hospital_address: row.hospital_address,
        city: row.city,
        locality: row.locality,
        urgency: row.urgency,
        required_date: row.required_date,
        description: row.description,
        status: row.status,
        response_count: row.response_count ?? 0,
        accepted_count: row.accepted_count ?? 0,
        created_at: row.created_at,
        updated_at: row.updated_at
    };
}

export function createRequest(req, res) {
    const db = req.app.locals.db;
    const bloodGroup = String(req.body.blood_group || '').trim().toUpperCase();
    const unitsRequired = Number(req.body.units_required);
    const hospitalName = sanitizeText(req.body.hospital_name, 150);
    const hospitalAddress = sanitizeText(req.body.hospital_address, 250);
    const city = sanitizeText(req.body.city, 100);
    const locality = sanitizeText(req.body.locality || '', 120);
    const urgency = String(req.body.urgency || 'URGENT').trim().toUpperCase();
    const requiredDate = String(req.body.required_date || '').trim();
    const patientName = sanitizeText(req.body.patient_name || '', 120);
    const description = sanitizeText(req.body.description || '', 500);

    if (!isValidBloodGroup(bloodGroup)) {
        return res.status(400).json({ error: 'Valid blood group is required' });
    }
    if (!Number.isInteger(unitsRequired) || unitsRequired < 1 || unitsRequired > 20) {
        return res.status(400).json({ error: 'units_required must be an integer between 1 and 20' });
    }
    if (!hospitalName || hospitalName.length < 2) {
        return res.status(400).json({ error: 'Hospital name is required' });
    }
    if (!hospitalAddress || hospitalAddress.length < 3) {
        return res.status(400).json({ error: 'Hospital address is required' });
    }
    if (!city || city.length < 2) {
        return res.status(400).json({ error: 'City is required' });
    }
    if (!VALID_URGENCY.includes(urgency)) {
        return res.status(400).json({ error: 'Urgency must be CRITICAL, URGENT, or NORMAL' });
    }
    if (!isValidDate(requiredDate)) {
        return res.status(400).json({ error: 'Valid required_date (YYYY-MM-DD) is required' });
    }

    const result = db.prepare(`
        INSERT INTO blood_requests (
            requester_id, patient_name, blood_group, units_required,
            hospital_name, hospital_address, city, locality,
            urgency, required_date, description, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN')
    `).run(
        req.user.id, patientName, bloodGroup, unitsRequired,
        hospitalName, hospitalAddress, city, locality,
        urgency, requiredDate, description
    );

    const created = db.prepare(`
        SELECT br.*, u.full_name AS requester_name
        FROM blood_requests br
        INNER JOIN users u ON u.id = br.requester_id
        WHERE br.id = ?
    `).get(Number(result.lastInsertRowid));

    return res.status(201).json({
        message: 'Blood request created successfully',
        request: formatRequestForViewer(created, req.user)
    });
}

export function listRequests(req, res) {
    const db = req.app.locals.db;
    const bloodGroup = req.query.blood_group ? normalizeBloodGroup(req.query.blood_group) : '';
    const donorBloodGroup = req.query.compatible_for_donor ? normalizeBloodGroup(req.query.compatible_for_donor) : '';
    const city = sanitizeText(req.query.city || '', 100);
    const urgency = req.query.urgency ? String(req.query.urgency).trim().toUpperCase() : '';
    const status = req.query.status ? String(req.query.status).trim().toUpperCase() : '';

    if (bloodGroup && !isValidBloodGroup(bloodGroup)) {
        return res.status(400).json({ error: 'Invalid blood_group filter' });
    }
    if (donorBloodGroup && !isValidBloodGroup(donorBloodGroup)) {
        return res.status(400).json({ error: 'Invalid compatible_for_donor blood group' });
    }

    const conditions = ['u.is_suspended = 0'];
    const params = [];

    if (status) {
        if (!VALID_STATUSES.includes(status)) {
            return res.status(400).json({ error: 'Invalid status filter' });
        }
        conditions.push('br.status = ?');
        params.push(status);
    } else {
        // Active requests only by default (OPEN or RESPONDED)
        conditions.push("br.status IN ('OPEN', 'RESPONDED')");
    }

    if (bloodGroup) {
        conditions.push('br.blood_group = ?');
        params.push(bloodGroup);
    } else if (donorBloodGroup) {
        const compatibleRecipients = getCompatibleRecipientGroups(donorBloodGroup);
        const placeholders = compatibleRecipients.map(() => '?').join(',');
        conditions.push(`br.blood_group IN (${placeholders})`);
        params.push(...compatibleRecipients);
    }

    if (city) {
        conditions.push('LOWER(br.city) LIKE ?');
        params.push(`%${city.toLowerCase()}%`);
    }

    if (urgency && VALID_URGENCY.includes(urgency)) {
        conditions.push('br.urgency = ?');
        params.push(urgency);
    }

    const rows = db.prepare(`
        SELECT
            br.*,
            u.full_name AS requester_name,
            (SELECT COUNT(*) FROM donor_responses dr WHERE dr.request_id = br.id) AS response_count,
            (SELECT COUNT(*) FROM donor_responses dr WHERE dr.request_id = br.id AND dr.response_status = 'ACCEPTED') AS accepted_count
        FROM blood_requests br
        INNER JOIN users u ON u.id = br.requester_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY
            CASE br.urgency WHEN 'CRITICAL' THEN 0 WHEN 'URGENT' THEN 1 ELSE 2 END,
            br.required_date ASC,
            br.created_at DESC
        LIMIT 100
    `).all(...params);

    return res.json({
        requests: rows.map(r => formatRequestForViewer(r, req.user))
    });
}

export function getMyRequests(req, res) {
    const db = req.app.locals.db;
    const rows = db.prepare(`
        SELECT
            br.*,
            u.full_name AS requester_name,
            (SELECT COUNT(*) FROM donor_responses dr WHERE dr.request_id = br.id) AS response_count,
            (SELECT COUNT(*) FROM donor_responses dr WHERE dr.request_id = br.id AND dr.response_status = 'ACCEPTED') AS accepted_count
        FROM blood_requests br
        INNER JOIN users u ON u.id = br.requester_id
        WHERE br.requester_id = ?
        ORDER BY br.created_at DESC
    `).all(req.user.id);

    return res.json({
        requests: rows.map(r => formatRequestForViewer(r, req.user))
    });
}

export function getRequestById(req, res) {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid request ID' });
    }

    const row = db.prepare(`
        SELECT
            br.*,
            u.full_name AS requester_name,
            (SELECT COUNT(*) FROM donor_responses dr WHERE dr.request_id = br.id) AS response_count,
            (SELECT COUNT(*) FROM donor_responses dr WHERE dr.request_id = br.id AND dr.response_status = 'ACCEPTED') AS accepted_count
        FROM blood_requests br
        INNER JOIN users u ON u.id = br.requester_id
        WHERE br.id = ?
    `).get(id);

    if (!row) {
        return res.status(404).json({ error: 'Blood request not found' });
    }

    return res.json({ request: formatRequestForViewer(row, req.user) });
}

export function updateRequest(req, res) {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid request ID' });
    }

    const existing = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(id);
    if (!existing) {
        return res.status(404).json({ error: 'Blood request not found' });
    }
    if (existing.requester_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'You can only update your own blood requests' });
    }
    if (['FULFILLED', 'CANCELLED'].includes(existing.status)) {
        return res.status(400).json({ error: `Cannot update a request that is already ${existing.status}` });
    }

    const bloodGroup = req.body.blood_group ? String(req.body.blood_group).trim().toUpperCase() : existing.blood_group;
    const unitsRequired = req.body.units_required !== undefined ? Number(req.body.units_required) : existing.units_required;
    const hospitalName = req.body.hospital_name !== undefined ? sanitizeText(req.body.hospital_name, 150) : existing.hospital_name;
    const hospitalAddress = req.body.hospital_address !== undefined ? sanitizeText(req.body.hospital_address, 250) : existing.hospital_address;
    const city = req.body.city !== undefined ? sanitizeText(req.body.city, 100) : existing.city;
    const locality = req.body.locality !== undefined ? sanitizeText(req.body.locality, 120) : existing.locality;
    const urgency = req.body.urgency ? String(req.body.urgency).trim().toUpperCase() : existing.urgency;
    const requiredDate = req.body.required_date ? String(req.body.required_date).trim() : existing.required_date;
    const patientName = req.body.patient_name !== undefined ? sanitizeText(req.body.patient_name, 120) : existing.patient_name;
    const description = req.body.description !== undefined ? sanitizeText(req.body.description, 500) : existing.description;

    if (!isValidBloodGroup(bloodGroup)) {
        return res.status(400).json({ error: 'Invalid blood group' });
    }
    if (!Number.isInteger(unitsRequired) || unitsRequired < 1 || unitsRequired > 20) {
        return res.status(400).json({ error: 'units_required must be between 1 and 20' });
    }
    if (!hospitalName || !hospitalAddress || !city) {
        return res.status(400).json({ error: 'Hospital name, address, and city are required' });
    }
    if (!VALID_URGENCY.includes(urgency)) {
        return res.status(400).json({ error: 'Invalid urgency level' });
    }
    if (!isValidDate(requiredDate)) {
        return res.status(400).json({ error: 'Invalid required_date' });
    }

    db.prepare(`
        UPDATE blood_requests
        SET patient_name = ?, blood_group = ?, units_required = ?, hospital_name = ?,
            hospital_address = ?, city = ?, locality = ?, urgency = ?,
            required_date = ?, description = ?, updated_at = datetime('now')
        WHERE id = ?
    `).run(
        patientName, bloodGroup, unitsRequired, hospitalName,
        hospitalAddress, city, locality, urgency,
        requiredDate, description, id
    );

    const updated = db.prepare(`
        SELECT br.*, u.full_name AS requester_name
        FROM blood_requests br
        INNER JOIN users u ON u.id = br.requester_id
        WHERE br.id = ?
    `).get(id);

    return res.json({
        message: 'Blood request updated',
        request: formatRequestForViewer(updated, req.user)
    });
}

export function updateRequestStatus(req, res) {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const nextStatus = String(req.body.status || '').trim().toUpperCase();

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid request ID' });
    }
    if (!VALID_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid status' });
    }

    const existing = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(id);
    if (!existing) {
        return res.status(404).json({ error: 'Blood request not found' });
    }
    if (existing.requester_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Only the request owner or admin can update request status' });
    }

    // Controlled workflow transitions
    const allowedTransitions = {
        OPEN: ['RESPONDED', 'FULFILLED', 'CANCELLED', 'EXPIRED'],
        RESPONDED: ['FULFILLED', 'CANCELLED', 'EXPIRED'],
        FULFILLED: [],
        CANCELLED: [],
        EXPIRED: []
    };

    if (req.user.role !== 'admin' && !allowedTransitions[existing.status].includes(nextStatus)) {
        return res.status(400).json({
            error: `Cannot transition request from ${existing.status} to ${nextStatus}`
        });
    }

    db.prepare(`UPDATE blood_requests SET status = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(nextStatus, id);

    const updated = db.prepare(`
        SELECT br.*, u.full_name AS requester_name
        FROM blood_requests br
        INNER JOIN users u ON u.id = br.requester_id
        WHERE br.id = ?
    `).get(id);

    return res.json({
        message: `Request marked as ${nextStatus}`,
        request: formatRequestForViewer(updated, req.user)
    });
}

export function deleteRequest(req, res) {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid request ID' });
    }

    const existing = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(id);
    if (!existing) {
        return res.status(404).json({ error: 'Blood request not found' });
    }
    if (existing.requester_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'You can only delete your own blood requests' });
    }

    db.prepare('DELETE FROM blood_requests WHERE id = ?').run(id);
    return res.json({ message: 'Blood request deleted' });
}
