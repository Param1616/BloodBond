import { sanitizeText, isValidPhone, isValidBloodGroup } from '../middleware/validate.js';
import { VALID_BLOOD_GROUPS } from '../utils/bloodCompatibility.js';

function attachInventory(db, hospitals) {
    if (!hospitals.length) return hospitals;
    const stmt = db.prepare('SELECT blood_group, units_available, updated_at FROM hospital_inventory WHERE hospital_id = ? ORDER BY blood_group');
    return hospitals.map(h => ({
        ...h,
        is_demo: Boolean(h.is_demo),
        inventory: stmt.all(h.id)
    }));
}

export function listHospitals(req, res) {
    const db = req.app.locals.db;
    const city = sanitizeText(req.query.city || '', 100);
    const verifiedOnly = req.query.verified === 'true';

    const conditions = [];
    const params = [];

    if (city) {
        conditions.push('LOWER(city) LIKE ?');
        params.push(`%${city.toLowerCase()}%`);
    }
    if (verifiedOnly) {
        conditions.push("verification_status = 'VERIFIED'");
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db.prepare(`SELECT * FROM hospitals ${where} ORDER BY verification_status DESC, name ASC`).all(...params);

    return res.json({ hospitals: attachInventory(db, rows) });
}

export function getHospitalById(req, res) {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid hospital ID' });
    }

    const hospital = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(id);
    if (!hospital) {
        return res.status(404).json({ error: 'Hospital not found' });
    }

    const [withInv] = attachInventory(db, [hospital]);
    return res.json({ hospital: withInv });
}

export function createHospital(req, res) {
    const db = req.app.locals.db;
    const name = sanitizeText(req.body.name, 150);
    const address = sanitizeText(req.body.address, 250);
    const city = sanitizeText(req.body.city, 100);
    const contactNumber = sanitizeText(req.body.contact_number, 25);
    const email = sanitizeText(req.body.email || req.user.email, 120);
    const bloodBankDetails = sanitizeText(req.body.blood_bank_details || '', 400);

    if (!name || name.length < 2) {
        return res.status(400).json({ error: 'Hospital name is required' });
    }
    if (!address || !city) {
        return res.status(400).json({ error: 'Address and city are required' });
    }
    if (!contactNumber || !isValidPhone(contactNumber)) {
        return res.status(400).json({ error: 'Valid contact number is required' });
    }

    const existingForUser = db.prepare('SELECT id FROM hospitals WHERE user_id = ?').get(req.user.id);
    if (existingForUser && req.user.role !== 'admin') {
        return res.status(409).json({ error: 'You already have a registered hospital profile' });
    }

    const ownerUserId = req.user.role === 'admin' ? null : req.user.id;
    const verificationStatus = req.user.role === 'admin' ? 'VERIFIED' : 'PENDING';

    const result = db.prepare(`
        INSERT INTO hospitals (user_id, name, address, city, contact_number, email, blood_bank_details, verification_status, is_demo)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(ownerUserId, name, address, city, contactNumber, email, bloodBankDetails, verificationStatus);

    const hospitalId = Number(result.lastInsertRowid);
    const invStmt = db.prepare('INSERT OR IGNORE INTO hospital_inventory (hospital_id, blood_group, units_available) VALUES (?, ?, 0)');
    for (const bg of VALID_BLOOD_GROUPS) {
        invStmt.run(hospitalId, bg);
    }

    const created = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(hospitalId);
    const [withInv] = attachInventory(db, [created]);

    return res.status(201).json({
        message: verificationStatus === 'PENDING'
            ? 'Hospital registered and pending admin verification'
            : 'Hospital created and verified',
        hospital: withInv
    });
}

export function updateHospital(req, res) {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid hospital ID' });
    }

    const existing = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(id);
    if (!existing) {
        return res.status(404).json({ error: 'Hospital not found' });
    }
    if (existing.user_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'You can only update your own hospital profile' });
    }

    const name = req.body.name !== undefined ? sanitizeText(req.body.name, 150) : existing.name;
    const address = req.body.address !== undefined ? sanitizeText(req.body.address, 250) : existing.address;
    const city = req.body.city !== undefined ? sanitizeText(req.body.city, 100) : existing.city;
    const contactNumber = req.body.contact_number !== undefined ? sanitizeText(req.body.contact_number, 25) : existing.contact_number;
    const bloodBankDetails = req.body.blood_bank_details !== undefined ? sanitizeText(req.body.blood_bank_details, 400) : existing.blood_bank_details;

    if (!name || !address || !city || !isValidPhone(contactNumber)) {
        return res.status(400).json({ error: 'Invalid hospital details' });
    }

    db.prepare(`
        UPDATE hospitals
        SET name = ?, address = ?, city = ?, contact_number = ?, blood_bank_details = ?, updated_at = datetime('now')
        WHERE id = ?
    `).run(name, address, city, contactNumber, bloodBankDetails, id);

    // Optional inventory update: { inventory: { "A+": 5, "O-": 2 } }
    if (req.body.inventory && typeof req.body.inventory === 'object') {
        if (existing.verification_status !== 'VERIFIED' && req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Only verified hospitals can publish blood inventory' });
        }
        const upsertInv = db.prepare(`
            INSERT INTO hospital_inventory (hospital_id, blood_group, units_available, updated_at)
            VALUES (?, ?, ?, datetime('now'))
            ON CONFLICT(hospital_id, blood_group) DO UPDATE SET
                units_available = excluded.units_available,
                updated_at = datetime('now')
        `);
        for (const [bg, units] of Object.entries(req.body.inventory)) {
            const normalizedBg = String(bg).trim().toUpperCase();
            const qty = Number(units);
            if (!isValidBloodGroup(normalizedBg) || !Number.isInteger(qty) || qty < 0 || qty > 1000) {
                return res.status(400).json({ error: `Invalid inventory entry for ${bg}` });
            }
            upsertInv.run(id, normalizedBg, qty);
        }
    }

    const updated = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(id);
    const [withInv] = attachInventory(db, [updated]);
    return res.json({ message: 'Hospital updated', hospital: withInv });
}
