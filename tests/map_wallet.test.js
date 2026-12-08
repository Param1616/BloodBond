import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { Wallet } from 'ethers';
import { createApp } from '../server/app.js';
import { getDatabase } from '../server/db/database.js';
import { seedDatabase } from '../server/db/seed.js';

function createTestContext() {
    process.env.NODE_ENV = 'test';
    const db = getDatabase(':memory:');
    const app = createApp({ db });
    seedDatabase(db);
    return { app, db };
}

test('Map geocode validates input, formats Nominatim results, and handles upstream failure', async () => {
    const { app } = createTestContext();

    // Too short
    const badRes = await request(app).get('/api/map/geocode?q=a');
    assert.equal(badRes.status, 400);

    // Mock fetch for deterministic Nominatim response
    const originalFetch = globalThis.fetch;
    try {
        globalThis.fetch = async () => new Response(JSON.stringify([
            {
                place_id: 101,
                lat: '25.4358',
                lon: '81.8463',
                boundingbox: ['25.2758', '25.5958', '81.6863', '82.0063'],
                addresstype: 'city',
                address: { city: 'Prayagraj', state: 'Uttar Pradesh', country: 'India' }
            }
        ]), { status: 200, headers: { 'Content-Type': 'application/json' } });

        const okRes = await request(app).get('/api/map/geocode?q=Prayagraj');
        assert.equal(okRes.status, 200);
        assert.equal(okRes.body.results.length, 1);
        assert.equal(okRes.body.results[0].name, 'Prayagraj');
        assert.equal(okRes.body.results[0].display_name, 'Prayagraj, Uttar Pradesh, India');
        assert.deepEqual(okRes.body.results[0].boundingbox, [25.2758, 25.5958, 81.6863, 82.0063]);

        // Upstream 500 -> 503
        globalThis.fetch = async () => new Response('upstream error', { status: 500 });
        const errRes = await request(app).get('/api/map/geocode?q=Gurugram');
        assert.equal(errRes.status, 503);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('Map entities returns privacy-safe donors, hospitals, and open requests', async () => {
    const { app } = createTestContext();

    // Register a donor in Gurugram with sensitive phone & email
    await request(app).post('/api/auth/register').send({
        full_name: 'Riya Kapoor',
        email: 'riya.secret@example.com',
        password: 'Password123',
        role: 'donor',
        phone: '+91 9876543210',
        blood_group: 'O-',
        city: 'Gurugram',
        locality: 'DLF Phase 3'
    });

    const res = await request(app).get('/api/map/entities?city=Gurugram&blood_group=A%2B');
    assert.equal(res.status, 200);
    assert.ok(res.body.hospitals.length >= 2);
    assert.equal(res.body.donors.length, 1);

    const donor = res.body.donors[0];
    assert.equal(donor.display_name, 'Riya K.');
    assert.equal(donor.blood_group, 'O-');
    assert.equal(donor.phone, undefined);
    assert.equal(donor.email, undefined);
    assert.equal(donor.medical_notes, undefined);
});

test('Wallet nonce & signature authentication verifies valid signatures and prevents replay', async () => {
    const { app } = createTestContext();
    const wallet = Wallet.createRandom();

    // Reject invalid address
    const badAddr = await request(app).post('/api/auth/wallet/nonce').send({ wallet_address: 'not-an-address' });
    assert.equal(badAddr.status, 400);

    // Request nonce
    const nonceRes = await request(app).post('/api/auth/wallet/nonce').send({ wallet_address: wallet.address });
    assert.equal(nonceRes.status, 200);
    assert.ok(nonceRes.body.nonce);
    assert.ok(nonceRes.body.message.includes(wallet.address));

    // Reject forged signature from another wallet
    const attacker = Wallet.createRandom();
    const forgedSig = await attacker.signMessage(nonceRes.body.message);
    const forgedRes = await request(app).post('/api/auth/wallet/verify').send({
        wallet_address: wallet.address,
        message: nonceRes.body.message,
        signature: forgedSig
    });
    assert.equal(forgedRes.status, 401);

    // Verify valid signature
    const validSig = await wallet.signMessage(nonceRes.body.message);
    const verifyRes = await request(app).post('/api/auth/wallet/verify').send({
        wallet_address: wallet.address,
        message: nonceRes.body.message,
        signature: validSig
    });
    assert.equal(verifyRes.status, 200);
    assert.ok(verifyRes.body.token);
    assert.equal(verifyRes.body.user.wallet_address, wallet.address);

    // Replay with the same nonce & signature must fail
    const replayRes = await request(app).post('/api/auth/wallet/verify').send({
        wallet_address: wallet.address,
        message: nonceRes.body.message,
        signature: validSig
    });
    assert.equal(replayRes.status, 401);
});
