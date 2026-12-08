import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../server/app.js';
import { getDatabase } from '../server/db/database.js';
import { isDonorCompatible } from '../server/utils/bloodCompatibility.js';

function createTestContext() {
    process.env.NODE_ENV = 'test';
    const db = getDatabase(':memory:');
    const app = createApp({ db });
    return { app, db };
}

test('Blood compatibility mapping is medically accurate for RBCs', () => {
    assert.equal(isDonorCompatible('AB+', 'O-'), true);
    assert.equal(isDonorCompatible('AB+', 'A+'), true);
    assert.equal(isDonorCompatible('O-', 'O-'), true);
    assert.equal(isDonorCompatible('O-', 'O+'), false);
    assert.equal(isDonorCompatible('A-', 'A+'), false);
    assert.equal(isDonorCompatible('B+', 'O-'), true);
    assert.equal(isDonorCompatible('B+', 'A+'), false);
});

test('Auth: registration, duplicate email, public admin block, login, and /me', async () => {
    const { app } = createTestContext();

    // Register donor
    const regRes = await request(app)
        .post('/api/auth/register')
        .send({
            full_name: 'Aarav Sharma',
            email: 'aarav@example.com',
            password: 'Password123',
            role: 'donor',
            phone: '+91 9876543210',
            blood_group: 'O-',
            city: 'Gurugram',
            locality: 'Sector 50'
        });

    assert.equal(regRes.status, 201);
    assert.ok(regRes.body.token);
    assert.equal(regRes.body.user.role, 'donor');
    assert.equal(regRes.body.user.password_hash, undefined);

    // Duplicate registration rejected
    const dupRes = await request(app)
        .post('/api/auth/register')
        .send({
            full_name: 'Aarav Duplicate',
            email: 'aarav@example.com',
            password: 'Password123',
            role: 'donor'
        });
    assert.equal(dupRes.status, 409);

    // Public admin registration rejected
    const adminRegRes = await request(app)
        .post('/api/auth/register')
        .send({
            full_name: 'Fake Admin',
            email: 'fakeadmin@example.com',
            password: 'Password123',
            role: 'admin'
        });
    assert.equal(adminRegRes.status, 400);

    // Invalid login rejected
    const badLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'aarav@example.com', password: 'WrongPassword' });
    assert.equal(badLogin.status, 401);

    // Valid login succeeds
    const goodLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'aarav@example.com', password: 'Password123' });
    assert.equal(goodLogin.status, 200);
    assert.ok(goodLogin.body.token);

    // Protected /me without token rejected
    const unauthMe = await request(app).get('/api/auth/me');
    assert.equal(unauthMe.status, 401);

    // Protected /me with token returns user + donorProfile
    const authMe = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${goodLogin.body.token}`);
    assert.equal(authMe.status, 200);
    assert.equal(authMe.body.donorProfile.blood_group, 'O-');
});

test('Donor profile update, availability toggle, and privacy-safe search', async () => {
    const { app } = createTestContext();

    const reg = await request(app).post('/api/auth/register').send({
        full_name: 'Priya Verma',
        email: 'priya@example.com',
        password: 'Password123',
        role: 'donor',
        phone: '+91 9999988888',
        blood_group: 'A+',
        city: 'Delhi',
        locality: 'Saket'
    });
    const token = reg.body.token;

    // Update profile
    const upd = await request(app)
        .put('/api/donors/me')
        .set('Authorization', `Bearer ${token}`)
        .send({
            blood_group: 'A+',
            city: 'New Delhi',
            locality: 'Hauz Khas',
            availability_status: 'AVAILABLE'
        });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.profile.city, 'New Delhi');

    // Toggle availability
    const avail = await request(app)
        .patch('/api/donors/me/availability')
        .set('Authorization', `Bearer ${token}`)
        .send({ availability_status: 'UNAVAILABLE' });
    assert.equal(avail.status, 200);
    assert.equal(avail.body.availability_status, 'UNAVAILABLE');

    // Public donor search must not leak email, phone, or password_hash
    const search = await request(app).get('/api/donors?blood_group=AB+&city=Delhi');
    assert.equal(search.status, 200);
    assert.equal(search.body.donors.length, 1);
    assert.equal(search.body.donors[0].email, undefined);
    assert.equal(search.body.donors[0].phone, undefined);
    assert.equal(search.body.donors[0].password_hash, undefined);
});

test('Blood Request lifecycle, duplicate response prevention, and ownership restrictions', async () => {
    const { app } = createTestContext();

    const recipientReg = await request(app).post('/api/auth/register').send({
        full_name: 'Rohan Mehta',
        email: 'rohan@example.com',
        password: 'Password123',
        role: 'recipient',
        phone: '+91 9111122222'
    });
    const recipientToken = recipientReg.body.token;

    const otherRecipientReg = await request(app).post('/api/auth/register').send({
        full_name: 'Other User',
        email: 'other@example.com',
        password: 'Password123',
        role: 'recipient'
    });
    const otherToken = otherRecipientReg.body.token;

    const donorReg = await request(app).post('/api/auth/register').send({
        full_name: 'Kabir Donor',
        email: 'kabir@example.com',
        password: 'Password123',
        role: 'donor',
        phone: '+91 9333344444',
        blood_group: 'O+',
        city: 'Gurugram'
    });
    const donorToken = donorReg.body.token;

    // Invalid blood request rejected
    const badReq = await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${recipientToken}`)
        .send({ blood_group: 'INVALID', units_required: 0 });
    assert.equal(badReq.status, 400);

    // Valid blood request created
    const createReq = await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${recipientToken}`)
        .send({
            patient_name: 'Mehta Senior',
            blood_group: 'A+',
            units_required: 2,
            hospital_name: 'Medanta',
            hospital_address: 'Sector 38',
            city: 'Gurugram',
            urgency: 'CRITICAL',
            required_date: '2026-12-15',
            description: 'Surgery requirement'
        });
    assert.equal(createReq.status, 201);
    const reqId = createReq.body.request.id;
    assert.equal(createReq.body.request.status, 'OPEN');

    // Public viewer should not see patient_name
    const pubView = await request(app).get(`/api/requests/${reqId}`);
    assert.equal(pubView.status, 200);
    assert.equal(pubView.body.request.patient_name, undefined);

    // Donor responds -> status becomes RESPONDED (NOT FULFILLED!)
    const resp1 = await request(app)
        .post(`/api/requests/${reqId}/respond`)
        .set('Authorization', `Bearer ${donorToken}`)
        .send({ response_status: 'ACCEPTED', message: 'On my way' });
    assert.equal(resp1.status, 201);

    const afterResp = await request(app).get(`/api/requests/${reqId}`);
    assert.equal(afterResp.body.request.status, 'RESPONDED');

    // Duplicate donor response prevented
    const dupResp = await request(app)
        .post(`/api/requests/${reqId}/respond`)
        .set('Authorization', `Bearer ${donorToken}`)
        .send({ response_status: 'ACCEPTED' });
    assert.equal(dupResp.status, 409);

    // Non-owner cannot view responses or modify/cancel request
    const unauthResponses = await request(app)
        .get(`/api/requests/${reqId}/responses`)
        .set('Authorization', `Bearer ${otherToken}`);
    assert.equal(unauthResponses.status, 403);

    const unauthCancel = await request(app)
        .patch(`/api/requests/${reqId}/status`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ status: 'CANCELLED' });
    assert.equal(unauthCancel.status, 403);

    // Owner views responses and marks request FULFILLED
    const ownerResponses = await request(app)
        .get(`/api/requests/${reqId}/responses`)
        .set('Authorization', `Bearer ${recipientToken}`);
    assert.equal(ownerResponses.status, 200);
    assert.equal(ownerResponses.body.responses.length, 1);

    const fulfillRes = await request(app)
        .patch(`/api/requests/${reqId}/status`)
        .set('Authorization', `Bearer ${recipientToken}`)
        .send({ status: 'FULFILLED' });
    assert.equal(fulfillRes.status, 200);
    assert.equal(fulfillRes.body.request.status, 'FULFILLED');

    // Fulfilled request no longer appears in active requests list
    const activeList = await request(app).get('/api/requests');
    assert.equal(activeList.body.requests.some(r => r.id === reqId), false);
});

test('Admin authorization, hospital verification, and user suspension', async () => {
    const { app, db } = createTestContext();

    // Create normal user & hospital user
    const userReg = await request(app).post('/api/auth/register').send({
        full_name: 'Normal User',
        email: 'normal@example.com',
        password: 'Password123',
        role: 'donor'
    });
    const hospReg = await request(app).post('/api/auth/register').send({
        full_name: 'City Hospital Admin',
        email: 'cityhosp@example.com',
        password: 'Password123',
        role: 'hospital',
        hospital_name: 'City Care Hospital',
        city: 'Mumbai',
        address: 'Andheri West'
    });

    // Non-admin blocked from /api/admin/*
    const forbidden = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${userReg.body.token}`);
    assert.equal(forbidden.status, 403);

    // Insert real admin directly in DB for test
    const hash = bcrypt.hashSync('AdminPass123', 10);
    db.prepare(`INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'admin')`)
        .run('Super Admin', 'admin@bloodbond.org', hash);

    const adminLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@bloodbond.org', password: 'AdminPass123' });
    const adminToken = adminLogin.body.token;

    // Admin verifies hospital
    const hospList = await request(app).get('/api/hospitals');
    const cityHosp = hospList.body.hospitals.find(h => h.name === 'City Care Hospital');
    assert.equal(cityHosp.verification_status, 'PENDING');

    const verifyRes = await request(app)
        .patch(`/api/admin/hospitals/${cityHosp.id}/verify`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ verification_status: 'VERIFIED' });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.hospital.verification_status, 'VERIFIED');

    // Admin suspends normal user -> normal user's token is rejected
    const suspendRes = await request(app)
        .patch(`/api/admin/users/${userReg.body.user.id}/suspend`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ is_suspended: true });
    assert.equal(suspendRes.status, 200);

    const suspendedMe = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${userReg.body.token}`);
    assert.equal(suspendedMe.status, 403);
});
