import bcrypt from 'bcryptjs';
import { getDatabase, closeDatabase } from './database.js';
import { runMigrations } from './migrations.js';
import { VALID_BLOOD_GROUPS } from '../utils/bloodCompatibility.js';

export function seedDatabase(db) {
    runMigrations(db);

    const hospitalCount = db.prepare('SELECT COUNT(*) as cnt FROM hospitals').get().cnt;
    if (hospitalCount === 0) {
        const insertHospital = db.prepare(`
            INSERT INTO hospitals (name, address, city, contact_number, email, blood_bank_details, latitude, longitude, verification_status, is_demo)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED', 1)
        `);
        const insertInventory = db.prepare(`
            INSERT OR IGNORE INTO hospital_inventory (hospital_id, blood_group, units_available)
            VALUES (?, ?, ?)
        `);

        const demoHospitals = [
            {
                name: 'Medanta - The Medicity (Demo)',
                address: 'CH Baktawar Singh Rd, Sector 38, Gurugram',
                city: 'Gurugram',
                contact_number: '+91 124 414 1414',
                email: 'bloodbank@demo-medanta.org',
                blood_bank_details: '24/7 Blood Bank & Component Separation Unit (Demo Record)',
                lat: 28.4395,
                lng: 77.0402
            },
            {
                name: 'Artemis Hospital (Demo)',
                address: 'Sector 51, Gurugram, Haryana',
                city: 'Gurugram',
                contact_number: '+91 124 451 1111',
                email: 'bloodbank@demo-artemis.org',
                blood_bank_details: 'NABH Accredited Blood Centre (Demo Record)',
                lat: 28.4320,
                lng: 77.0725
            },
            {
                name: 'AIIMS Blood Bank (Demo)',
                address: 'Sri Aurobindo Marg, Ansari Nagar, New Delhi',
                city: 'Delhi',
                contact_number: '+91 11 2658 8500',
                email: 'bloodbank@demo-aiims.org',
                blood_bank_details: 'Regional Blood Transfusion Centre (Demo Record)',
                lat: 28.5672,
                lng: 77.2100
            },
            {
                name: 'KEM Hospital Blood Bank (Demo)',
                address: 'Acharya Donde Marg, Parel, Mumbai',
                city: 'Mumbai',
                contact_number: '+91 22 2410 7000',
                email: 'bloodbank@demo-kem.org',
                blood_bank_details: '24/7 Emergency Blood Bank (Demo Record)',
                lat: 19.0022,
                lng: 72.8414
            }
        ];

        for (const h of demoHospitals) {
            const res = insertHospital.run(
                h.name, h.address, h.city, h.contact_number, h.email,
                h.blood_bank_details, h.lat, h.lng
            );
            const hospitalId = Number(res.lastInsertRowid);
            for (const bg of VALID_BLOOD_GROUPS) {
                insertInventory.run(hospitalId, bg, 5);
            }
        }
    }

    // Seed admin only if ADMIN_EMAIL and ADMIN_PASSWORD are explicitly provided in env
    if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
        const existingAdmin = db.prepare('SELECT id FROM users WHERE email = ?').get(process.env.ADMIN_EMAIL);
        if (!existingAdmin) {
            const hash = bcrypt.hashSync(process.env.ADMIN_PASSWORD, 10);
            db.prepare(`
                INSERT INTO users (full_name, email, password_hash, role, phone)
                VALUES (?, ?, ?, 'admin', ?)
            `).run('Platform Administrator', process.env.ADMIN_EMAIL, hash, '');
        }
    }
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const db = getDatabase();
    seedDatabase(db);
    console.log('BloodBond demo hospitals seeded.');
    closeDatabase();
}
