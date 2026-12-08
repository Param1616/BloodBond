import { getCompatibleDonorGroups, isValidBloodGroup, normalizeBloodGroup } from '../utils/bloodCompatibility.js';
import { sanitizeText, isValidDate, isValidPhone } from '../middleware/validate.js';

export function searchDonors(req, res) {
    const db = req.app.locals.db;
    const bloodGroup = req.query.blood_group ? normalizeBloodGroup(req.query.blood_group) : '';
    const city = sanitizeText(req.query.city || '', 100);
    const locality = sanitizeText(req.query.locality || '', 120);
    const availability = req.query.availability_status ? String(req.query.availability_status).trim().toUpperCase() : '';
    const exactOnly = req.query.exact === 'true';

    if (bloodGroup && !isValidBloodGroup(bloodGroup)) {
        return res.status(400).json({ error: 'Invalid blood group filter' });
    }

    const conditions = ['u.is_suspended = 0'];
    const params = [];

    if (bloodGroup) {
        if (exactOnly) {
            conditions.push('dp.blood_group = ?');
            params.push(bloodGroup);
        } else {
            const compatibleGroups = getCompatibleDonorGroups(bloodGroup);
            const placeholders = compatibleGroups.map(() => '?').join(',');
            conditions.push(`dp.blood_group IN (${placeholders})`);
            params.push(...compatibleGroups);
        }
    }

    if (city) {
        conditions.push('LOWER(dp.city) LIKE ?');
        params.push(`%${city.toLowerCase()}%`);
    }

    if (locality) {
        conditions.push('LOWER(dp.locality) LIKE ?');
        params.push(`%${locality.toLowerCase()}%`);
    }

    if (availability === 'AVAILABLE' || availability === 'UNAVAILABLE') {
        conditions.push('dp.availability_status = ?');
        params.push(availability);
    }

    const sql = `
        SELECT
            dp.id,
            dp.user_id,
            u.full_name,
            dp.blood_group,
            dp.city,
            dp.locality,
            dp.availability_status,
            dp.last_donation_date,
            dp.created_at
        FROM donor_profiles dp
        INNER JOIN users u ON u.id = dp.user_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY
            CASE WHEN dp.availability_status = 'AVAILABLE' THEN 0 ELSE 1 END,
            dp.updated_at DESC
        LIMIT 100
    `;

    const rows = db.prepare(sql).all(...params);
    const donors = rows.map(d => ({
        ...d,
        match_type: bloodGroup ? (d.blood_group === bloodGroup ? 'EXACT' : 'COMPATIBLE') : 'ALL',
        medically_verified: false
    }));

    return res.json({
        donors,
        total: donors.length,
        disclaimer: 'Blood group compatibility is shown for informational matching only and does not constitute medical eligibility verification.'
    });
}

export function getDonorById(req, res) {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid donor ID' });
    }

    const donor = db.prepare(`
        SELECT
            dp.id,
            dp.user_id,
            u.full_name,
            dp.blood_group,
            dp.city,
            dp.locality,
            dp.availability_status,
            dp.last_donation_date,
            dp.created_at
        FROM donor_profiles dp
        INNER JOIN users u ON u.id = dp.user_id
        WHERE dp.id = ? AND u.is_suspended = 0
    `).get(id);

    if (!donor) {
        return res.status(404).json({ error: 'Donor profile not found' });
    }

    return res.json({ donor: { ...donor, medically_verified: false } });
}

export function getMyDonorProfile(req, res) {
    const db = req.app.locals.db;
    const profile = db.prepare(`
        SELECT dp.*, u.full_name, u.email, u.phone, u.wallet_address
        FROM donor_profiles dp
        INNER JOIN users u ON u.id = dp.user_id
        WHERE dp.user_id = ?
    `).get(req.user.id);

    if (!profile) {
        return res.status(404).json({ error: 'Donor profile not yet created' });
    }

    return res.json({ profile });
}

export function upsertMyDonorProfile(req, res) {
    const db = req.app.locals.db;
    const bloodGroup = String(req.body.blood_group || '').trim().toUpperCase();
    const city = sanitizeText(req.body.city, 100);
    const locality = sanitizeText(req.body.locality || '', 120);
    const availabilityStatus = req.body.availability_status
        ? String(req.body.availability_status).trim().toUpperCase()
        : 'AVAILABLE';
    const lastDonationDate = req.body.last_donation_date ? String(req.body.last_donation_date).trim() : null;
    const medicalNotes = sanitizeText(req.body.medical_notes || '', 300);

    if (!isValidBloodGroup(bloodGroup)) {
        return res.status(400).json({ error: 'Valid blood group is required (A+, A-, B+, B-, AB+, AB-, O+, O-)' });
    }
    if (!city || city.length < 2) {
        return res.status(400).json({ error: 'City is required' });
    }
    if (!['AVAILABLE', 'UNAVAILABLE'].includes(availabilityStatus)) {
        return res.status(400).json({ error: 'Invalid availability status' });
    }
    if (lastDonationDate && !isValidDate(lastDonationDate)) {
        return res.status(400).json({ error: 'Invalid last_donation_date format (expected YYYY-MM-DD)' });
    }

    // Optional user fields update
    if (req.body.full_name !== undefined || req.body.phone !== undefined) {
        const fullName = req.body.full_name !== undefined ? sanitizeText(req.body.full_name, 120) : req.user.full_name;
        const phone = req.body.phone !== undefined ? sanitizeText(req.body.phone, 25) : req.user.phone;
        if (!fullName || fullName.length < 2) {
            return res.status(400).json({ error: 'Full name must be at least 2 characters' });
        }
        if (!isValidPhone(phone)) {
            return res.status(400).json({ error: 'Invalid phone number' });
        }
        db.prepare(`UPDATE users SET full_name = ?, phone = ?, updated_at = datetime('now') WHERE id = ?`)
            .run(fullName, phone, req.user.id);
    }

    const existing = db.prepare('SELECT id FROM donor_profiles WHERE user_id = ?').get(req.user.id);
    if (existing) {
        db.prepare(`
            UPDATE donor_profiles
            SET blood_group = ?, city = ?, locality = ?, availability_status = ?,
                last_donation_date = ?, medical_notes = ?, updated_at = datetime('now')
            WHERE user_id = ?
        `).run(bloodGroup, city, locality, availabilityStatus, lastDonationDate, medicalNotes, req.user.id);
    } else {
        db.prepare(`
            INSERT INTO donor_profiles (user_id, blood_group, city, locality, availability_status, last_donation_date, medical_notes)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(req.user.id, bloodGroup, city, locality, availabilityStatus, lastDonationDate, medicalNotes);
    }

    const profile = db.prepare(`
        SELECT dp.*, u.full_name, u.email, u.phone
        FROM donor_profiles dp
        INNER JOIN users u ON u.id = dp.user_id
        WHERE dp.user_id = ?
    `).get(req.user.id);

    return res.json({ message: 'Donor profile saved', profile });
}

export function updateMyAvailability(req, res) {
    const db = req.app.locals.db;
    const status = String(req.body.availability_status || '').trim().toUpperCase();

    if (!['AVAILABLE', 'UNAVAILABLE'].includes(status)) {
        return res.status(400).json({ error: 'availability_status must be AVAILABLE or UNAVAILABLE' });
    }

    const existing = db.prepare('SELECT id FROM donor_profiles WHERE user_id = ?').get(req.user.id);
    if (!existing) {
        return res.status(404).json({ error: 'Create your donor profile before updating availability' });
    }

    db.prepare(`
        UPDATE donor_profiles
        SET availability_status = ?, updated_at = datetime('now')
        WHERE user_id = ?
    `).run(status, req.user.id);

    return res.json({ message: 'Availability updated', availability_status: status });
}

export function getMyResponseHistory(req, res) {
    const db = req.app.locals.db;
    const responses = db.prepare(`
        SELECT
            dr.id,
            dr.request_id,
            dr.response_status,
            dr.message,
            dr.created_at,
            dr.updated_at,
            br.blood_group,
            br.units_required,
            br.hospital_name,
            br.city,
            br.urgency,
            br.required_date,
            br.status AS request_status
        FROM donor_responses dr
        INNER JOIN blood_requests br ON br.id = dr.request_id
        WHERE dr.donor_id = ?
        ORDER BY dr.updated_at DESC
    `).all(req.user.id);

    return res.json({ responses });
}
