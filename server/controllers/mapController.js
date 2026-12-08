import { sanitizeText } from '../middleware/validate.js';
import { getCompatibleDonorGroups, isValidBloodGroup, normalizeBloodGroup } from '../utils/bloodCompatibility.js';

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const NOMINATIM_USER_AGENT = process.env.NOMINATIM_USER_AGENT || 'BloodBond-App/1.0 (https://bloodbond.org)';

function formatDisplayName(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'Anonymous Donor';
    if (parts.length === 1) return parts[0];
    return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

/**
 * Proxies city/location autocomplete queries to OpenStreetMap Nominatim.
 * Returns normalized city/state/country items with bounding boxes for Leaflet zoom.
 */
export async function geocodeCity(req, res) {
    const query = sanitizeText(req.query.q || '', 120);
    if (!query || query.length < 2) {
        return res.status(400).json({ error: 'Please enter at least 2 characters to search for a city.' });
    }

    const url = new URL(NOMINATIM_URL);
    url.searchParams.set('q', query);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '8');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    try {
        const upstream = await fetch(url.toString(), {
            headers: {
                'User-Agent': NOMINATIM_USER_AGENT,
                Accept: 'application/json',
                'Accept-Language': 'en'
            },
            signal: controller.signal
        });

        if (!upstream.ok) {
            return res.status(503).json({
                error: 'Geocoding service is temporarily unavailable. Please try again shortly.'
            });
        }

        const rawResults = await upstream.json();
        const sortedRaw = (Array.isArray(rawResults) ? rawResults : []).slice().sort((a, b) => {
            const aExact = (a.name || '').toLowerCase() === query.toLowerCase() ? 1 : 0;
            const bExact = (b.name || '').toLowerCase() === query.toLowerCase() ? 1 : 0;
            if (aExact !== bExact) return bExact - aExact;
            return (Number(b.importance) || 0) - (Number(a.importance) || 0);
        });

        const seen = new Set();
        const results = [];

        for (const item of sortedRaw) {
            const addr = item.address || {};
            const cityName = item.name || addr.city || addr.town || addr.village || addr.state_district || addr.county || query;
            const state = addr.state || '';
            const country = addr.country || '';
            const dedupeKey = `${cityName.toLowerCase()}|${state.toLowerCase()}|${country.toLowerCase()}`;
            if (seen.has(dedupeKey)) continue;
            seen.add(dedupeKey);

            const lat = Number(item.lat);
            const lon = Number(item.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

            const bbox = Array.isArray(item.boundingbox) && item.boundingbox.length === 4
                ? item.boundingbox.map(Number)
                : null;

            results.push({
                id: String(item.place_id || dedupeKey),
                name: cityName,
                state,
                country,
                display_name: [cityName, state, country].filter(Boolean).join(', '),
                full_display_name: item.display_name || [cityName, state, country].filter(Boolean).join(', '),
                lat,
                lon,
                boundingbox: bbox && bbox.every(Number.isFinite) ? bbox : null,
                type: item.addresstype || item.type || 'place'
            });
        }

        return res.json({ results });
    } catch (err) {
        const isAbort = err && err.name === 'AbortError';
        return res.status(503).json({
            error: isAbort
                ? 'Location search timed out. Please try again.'
                : 'Geocoding service is unavailable right now.'
        });
    } finally {
        clearTimeout(timeoutId);
    }
}

/**
 * Returns privacy-safe map entities (hospitals, available donors, emergency blood requests).
 * Never exposes donor phone numbers, emails, medical notes, or exact home addresses.
 */
export function getMapEntities(req, res) {
    const db = req.app.locals.db;
    const city = sanitizeText(req.query.city || '', 100);
    const bloodGroup = req.query.blood_group ? normalizeBloodGroup(req.query.blood_group) : '';

    if (bloodGroup && !isValidBloodGroup(bloodGroup)) {
        return res.status(400).json({ error: 'Invalid blood group filter' });
    }

    // 1. Hospitals & Blood Banks
    const hospitalConditions = [];
    const hospitalParams = [];
    if (city) {
        hospitalConditions.push('LOWER(city) LIKE ?');
        hospitalParams.push(`%${city.toLowerCase()}%`);
    }
    const hospitalWhere = hospitalConditions.length ? `WHERE ${hospitalConditions.join(' AND ')}` : '';
    const hospitalRows = db.prepare(`
        SELECT id, name, address, city, contact_number, blood_bank_details, latitude, longitude, verification_status, is_demo
        FROM hospitals
        ${hospitalWhere}
        ORDER BY verification_status DESC, name ASC
        LIMIT 100
    `).all(...hospitalParams);

    const invStmt = db.prepare('SELECT blood_group, units_available FROM hospital_inventory WHERE hospital_id = ? AND units_available > 0');
    const hospitals = hospitalRows.map(h => ({
        id: h.id,
        name: h.name,
        address: h.address,
        city: h.city,
        contact_number: h.contact_number,
        blood_bank_details: h.blood_bank_details,
        latitude: h.latitude,
        longitude: h.longitude,
        verification_status: h.verification_status,
        is_demo: Boolean(h.is_demo),
        inventory: invStmt.all(h.id)
    }));

    // 2. Privacy-safe Available Donors
    const donorConditions = ["u.is_suspended = 0", "dp.availability_status = 'AVAILABLE'"];
    const donorParams = [];
    if (city) {
        donorConditions.push('LOWER(dp.city) LIKE ?');
        donorParams.push(`%${city.toLowerCase()}%`);
    }
    if (bloodGroup) {
        const compatibleGroups = getCompatibleDonorGroups(bloodGroup);
        const placeholders = compatibleGroups.map(() => '?').join(',');
        donorConditions.push(`dp.blood_group IN (${placeholders})`);
        donorParams.push(...compatibleGroups);
    }

    const donorRows = db.prepare(`
        SELECT dp.id, u.full_name, dp.blood_group, dp.city, dp.locality, dp.availability_status
        FROM donor_profiles dp
        INNER JOIN users u ON u.id = dp.user_id
        WHERE ${donorConditions.join(' AND ')}
        ORDER BY dp.updated_at DESC
        LIMIT 100
    `).all(...donorParams);

    const donors = donorRows.map(d => ({
        id: d.id,
        display_name: formatDisplayName(d.full_name),
        blood_group: d.blood_group,
        city: d.city,
        locality: d.locality,
        availability_status: d.availability_status,
        match_type: bloodGroup ? (d.blood_group === bloodGroup ? 'EXACT' : 'COMPATIBLE') : 'ALL'
    }));

    // 3. Active Emergency Blood Requests (privacy-safe)
    const reqConditions = ["status IN ('OPEN', 'RESPONDED')"];
    const reqParams = [];
    if (city) {
        reqConditions.push('LOWER(city) LIKE ?');
        reqParams.push(`%${city.toLowerCase()}%`);
    }
    if (bloodGroup) {
        reqConditions.push('blood_group = ?');
        reqParams.push(bloodGroup);
    }

    const requests = db.prepare(`
        SELECT id, blood_group, units_required, hospital_name, city, locality, urgency, required_date, status
        FROM blood_requests
        WHERE ${reqConditions.join(' AND ')}
        ORDER BY CASE urgency WHEN 'CRITICAL' THEN 0 WHEN 'URGENT' THEN 1 ELSE 2 END, created_at DESC
        LIMIT 50
    `).all(...reqParams);

    return res.json({ hospitals, donors, requests });
}
