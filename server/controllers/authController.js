import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { isAddress, getAddress, verifyMessage } from 'ethers';
import config from '../config/env.js';
import { sanitizeText, isValidEmail, isValidPhone, isValidBloodGroup } from '../middleware/validate.js';

const ALLOWED_PUBLIC_ROLES = ['donor', 'recipient', 'hospital'];

function signToken(user) {
    return jwt.sign(
        { userId: user.id, role: user.role },
        config.jwtSecret,
        { expiresIn: config.jwtExpiresIn }
    );
}

function setTokenCookie(res, token) {
    res.cookie('bb_token', token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.nodeEnv === 'production',
        maxAge: 7 * 24 * 60 * 60 * 1000
    });
}

export function register(req, res) {
    const db = req.app.locals.db;
    const fullName = sanitizeText(req.body.full_name || req.body.name, 120);
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const role = String(req.body.role || 'donor').trim().toLowerCase();
    const phone = sanitizeText(req.body.phone, 25);

    if (!fullName || fullName.length < 2) {
        return res.status(400).json({ error: 'Full name is required (at least 2 characters)' });
    }
    if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'A valid email address is required' });
    }
    if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }
    if (!ALLOWED_PUBLIC_ROLES.includes(role)) {
        return res.status(400).json({ error: 'Invalid role. Allowed roles: donor, recipient, hospital' });
    }
    if (!isValidPhone(phone)) {
        return res.status(400).json({ error: 'Invalid phone number format' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
        return res.status(409).json({ error: 'An account with this email already exists' });
    }

    // Validate optional donor fields up front if role is donor and fields are supplied
    const bloodGroup = req.body.blood_group ? String(req.body.blood_group).trim().toUpperCase() : null;
    const city = sanitizeText(req.body.city, 100);
    const locality = sanitizeText(req.body.locality, 120);

    if (role === 'donor' && bloodGroup && !isValidBloodGroup(bloodGroup)) {
        return res.status(400).json({ error: 'Invalid blood group' });
    }

    const passwordHash = bcrypt.hashSync(password, 10);

    try {
        db.exec('BEGIN');
        const userResult = db.prepare(`
            INSERT INTO users (full_name, email, password_hash, role, phone)
            VALUES (?, ?, ?, ?, ?)
        `).run(fullName, email, passwordHash, role, phone);

        const userId = Number(userResult.lastInsertRowid);

        if (role === 'donor' && bloodGroup && city) {
            db.prepare(`
                INSERT INTO donor_profiles (user_id, blood_group, city, locality, availability_status)
                VALUES (?, ?, ?, ?, 'AVAILABLE')
            `).run(userId, bloodGroup, city, locality);
        }

        if (role === 'hospital' && req.body.hospital_name && city) {
            const hospitalName = sanitizeText(req.body.hospital_name, 150);
            const address = sanitizeText(req.body.address || city, 250);
            db.prepare(`
                INSERT INTO hospitals (user_id, name, address, city, contact_number, email, verification_status, is_demo)
                VALUES (?, ?, ?, ?, ?, ?, 'PENDING', 0)
            `).run(userId, hospitalName, address, city, phone || 'N/A', email);
        }

        db.exec('COMMIT');

        const user = db.prepare(`
            SELECT id, full_name, email, role, phone, wallet_address, is_suspended, created_at, updated_at
            FROM users WHERE id = ?
        `).get(userId);

        const token = signToken(user);
        setTokenCookie(res, token);

        return res.status(201).json({
            message: 'Registration successful',
            user,
            token
        });
    } catch (err) {
        try { db.exec('ROLLBACK'); } catch { /* ignore */ }
        throw err;
    }
}

export function login(req, res) {
    const db = req.app.locals.db;
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }

    const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!userRow) {
        return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (userRow.is_suspended) {
        return res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
    }

    const passwordValid = bcrypt.compareSync(password, userRow.password_hash);
    if (!passwordValid) {
        return res.status(401).json({ error: 'Invalid email or password' });
    }

    const { password_hash: _removed, ...user } = userRow;
    const token = signToken(user);
    setTokenCookie(res, token);

    return res.json({
        message: 'Login successful',
        user,
        token
    });
}

export function logout(req, res) {
    res.clearCookie('bb_token');
    return res.json({ message: 'Logged out successfully' });
}

export function me(req, res) {
    const db = req.app.locals.db;
    const user = req.user;

    let donorProfile = null;
    let hospitalProfile = null;

    if (user.role === 'donor') {
        donorProfile = db.prepare('SELECT * FROM donor_profiles WHERE user_id = ?').get(user.id) || null;
    } else if (user.role === 'hospital') {
        hospitalProfile = db.prepare('SELECT * FROM hospitals WHERE user_id = ?').get(user.id) || null;
    }

    return res.json({
        user,
        donorProfile,
        hospitalProfile
    });
}

export function updateMe(req, res) {
    const db = req.app.locals.db;
    const fullName = req.body.full_name !== undefined ? sanitizeText(req.body.full_name, 120) : req.user.full_name;
    const phone = req.body.phone !== undefined ? sanitizeText(req.body.phone, 25) : req.user.phone;
    const walletAddress = req.body.wallet_address !== undefined ? sanitizeText(req.body.wallet_address, 80) : req.user.wallet_address;

    if (!fullName || fullName.length < 2) {
        return res.status(400).json({ error: 'Full name must be at least 2 characters' });
    }
    if (!isValidPhone(phone)) {
        return res.status(400).json({ error: 'Invalid phone number format' });
    }

    db.prepare(`
        UPDATE users
        SET full_name = ?, phone = ?, wallet_address = ?, updated_at = datetime('now')
        WHERE id = ?
    `).run(fullName, phone, walletAddress, req.user.id);

    const updated = db.prepare(`
        SELECT id, full_name, email, role, phone, wallet_address, is_suspended, created_at, updated_at
        FROM users WHERE id = ?
    `).get(req.user.id);

    return res.json({ message: 'Account updated', user: updated });
}

export function requestWalletNonce(req, res) {
    const db = req.app.locals.db;
    const rawAddress = String(req.body.wallet_address || '').trim();
    if (!isAddress(rawAddress)) {
        return res.status(400).json({ error: 'A valid Ethereum wallet address is required.' });
    }

    const walletAddress = getAddress(rawAddress);
    const nonce = crypto.randomBytes(16).toString('hex');
    const issuedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    db.prepare(`
        INSERT INTO wallet_nonces (wallet_address, nonce, expires_at)
        VALUES (?, ?, ?)
        ON CONFLICT(wallet_address) DO UPDATE SET
            nonce = excluded.nonce,
            expires_at = excluded.expires_at,
            created_at = datetime('now')
    `).run(walletAddress, nonce, expiresAt);

    const message = [
        'BloodBond Wallet Authentication',
        '',
        `Address: ${walletAddress}`,
        `Nonce: ${nonce}`,
        `Issued At: ${issuedAt}`,
        '',
        'Sign this message to verify wallet ownership. No gas fee or blockchain transaction is required.'
    ].join('\n');

    return res.json({
        wallet_address: walletAddress,
        nonce,
        message,
        expires_at: expiresAt
    });
}

export function verifyWalletSignature(req, res) {
    const db = req.app.locals.db;
    const rawAddress = String(req.body.wallet_address || '').trim();
    const signature = String(req.body.signature || '').trim();
    const message = String(req.body.message || '');

    if (!isAddress(rawAddress)) {
        return res.status(400).json({ error: 'A valid Ethereum wallet address is required.' });
    }
    if (!signature || !message) {
        return res.status(400).json({ error: 'Signed message and signature are required.' });
    }

    const walletAddress = getAddress(rawAddress);
    const nonceRow = db.prepare('SELECT nonce, expires_at FROM wallet_nonces WHERE wallet_address = ?').get(walletAddress);

    if (!nonceRow) {
        return res.status(401).json({ error: 'No active sign-in nonce found. Please request a new nonce.' });
    }
    if (new Date(nonceRow.expires_at).getTime() < Date.now()) {
        db.prepare('DELETE FROM wallet_nonces WHERE wallet_address = ?').run(walletAddress);
        return res.status(401).json({ error: 'Wallet sign-in nonce has expired. Please try again.' });
    }
    if (!message.includes(`Nonce: ${nonceRow.nonce}`) || !message.includes(`Address: ${walletAddress}`)) {
        return res.status(401).json({ error: 'Signed message does not match the active nonce or address.' });
    }

    let recovered;
    try {
        recovered = verifyMessage(message, signature);
    } catch {
        return res.status(401).json({ error: 'Invalid cryptographic signature.' });
    }

    if (recovered.toLowerCase() !== walletAddress.toLowerCase()) {
        return res.status(401).json({ error: 'Signature does not match the provided wallet address.' });
    }

    // Invalidate nonce immediately after verification to prevent replay
    db.prepare('DELETE FROM wallet_nonces WHERE wallet_address = ?').run(walletAddress);

    // If user is already logged in, link wallet to their account
    if (req.user) {
        db.prepare("UPDATE users SET wallet_address = ?, updated_at = datetime('now') WHERE id = ?")
            .run(walletAddress, req.user.id);
        const updated = db.prepare(`
            SELECT id, full_name, email, role, phone, wallet_address, is_suspended, created_at, updated_at
            FROM users WHERE id = ?
        `).get(req.user.id);
        const token = signToken(updated);
        setTokenCookie(res, token);
        return res.json({ message: 'Wallet verified and linked to your account', user: updated, token });
    }

    // Otherwise, sign in existing wallet user or create a new donor account
    let userRow = db.prepare('SELECT * FROM users WHERE LOWER(wallet_address) = LOWER(?)').get(walletAddress);
    if (!userRow) {
        const syntheticEmail = `wallet_${walletAddress.toLowerCase()}@wallet.bloodbond.local`;
        const randomHash = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);
        const displayName = `Donor ${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}`;
        const result = db.prepare(`
            INSERT INTO users (full_name, email, password_hash, role, phone, wallet_address)
            VALUES (?, ?, ?, 'donor', '', ?)
        `).run(displayName, syntheticEmail, randomHash, walletAddress);
        userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(result.lastInsertRowid));
    }

    if (userRow.is_suspended) {
        return res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
    }

    const { password_hash: _removed, ...user } = userRow;
    const token = signToken(user);
    setTokenCookie(res, token);

    return res.json({
        message: 'Wallet authentication successful',
        user,
        token
    });
}
