/**
 * Idempotent SQLite schema migrations for BloodBond.
 * Creates all core tables, constraints, foreign keys, and indexes.
 */
export function runMigrations(db) {
    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE COLLATE NOCASE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('donor', 'recipient', 'hospital', 'admin')),
            phone TEXT,
            wallet_address TEXT,
            is_suspended INTEGER NOT NULL DEFAULT 0 CHECK (is_suspended IN (0, 1)),
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS donor_profiles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL UNIQUE,
            blood_group TEXT NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
            city TEXT NOT NULL,
            locality TEXT NOT NULL DEFAULT '',
            availability_status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (availability_status IN ('AVAILABLE', 'UNAVAILABLE')),
            last_donation_date TEXT,
            medical_notes TEXT DEFAULT '',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS blood_requests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            requester_id INTEGER NOT NULL,
            patient_name TEXT,
            blood_group TEXT NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
            units_required INTEGER NOT NULL CHECK (units_required >= 1 AND units_required <= 20),
            hospital_name TEXT NOT NULL,
            hospital_address TEXT NOT NULL,
            city TEXT NOT NULL,
            locality TEXT DEFAULT '',
            urgency TEXT NOT NULL DEFAULT 'URGENT' CHECK (urgency IN ('CRITICAL', 'URGENT', 'NORMAL')),
            required_date TEXT NOT NULL,
            description TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RESPONDED', 'FULFILLED', 'CANCELLED', 'EXPIRED')),
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS donor_responses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            request_id INTEGER NOT NULL,
            donor_id INTEGER NOT NULL,
            response_status TEXT NOT NULL CHECK (response_status IN ('ACCEPTED', 'DECLINED')),
            message TEXT DEFAULT '',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE (request_id, donor_id),
            FOREIGN KEY (request_id) REFERENCES blood_requests(id) ON DELETE CASCADE,
            FOREIGN KEY (donor_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS hospitals (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER UNIQUE,
            name TEXT NOT NULL,
            address TEXT NOT NULL,
            city TEXT NOT NULL,
            contact_number TEXT NOT NULL,
            email TEXT DEFAULT '',
            blood_bank_details TEXT DEFAULT '',
            latitude REAL,
            longitude REAL,
            verification_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
            is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS hospital_inventory (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            hospital_id INTEGER NOT NULL,
            blood_group TEXT NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
            units_available INTEGER NOT NULL DEFAULT 0 CHECK (units_available >= 0),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE (hospital_id, blood_group),
            FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS wallet_nonces (
            wallet_address TEXT PRIMARY KEY COLLATE NOCASE,
            nonce TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
        CREATE INDEX IF NOT EXISTS idx_donor_profiles_blood_city ON donor_profiles(blood_group, city, availability_status);
        CREATE INDEX IF NOT EXISTS idx_blood_requests_status_blood_city ON blood_requests(status, blood_group, city);
        CREATE INDEX IF NOT EXISTS idx_blood_requests_requester ON blood_requests(requester_id);
        CREATE INDEX IF NOT EXISTS idx_donor_responses_request ON donor_responses(request_id);
        CREATE INDEX IF NOT EXISTS idx_donor_responses_donor ON donor_responses(donor_id);
        CREATE INDEX IF NOT EXISTS idx_hospitals_city_status ON hospitals(city, verification_status);
    `);
}
