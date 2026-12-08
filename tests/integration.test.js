import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server/app.js';
import { getDatabase } from '../server/db/database.js';
import { seedDatabase } from '../server/db/seed.js';

test('Full-stack React+Vite & Express integration: SPA build serving and end-to-end blood request flow', async () => {
    process.env.NODE_ENV = 'test';
    const db = getDatabase(':memory:');
    seedDatabase(db);
    const app = createApp({ db });

    const server = http.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
        // 1. Verify built Vite SPA index.html is served on / and client routes
        for (const route of ['/', '/find-donors', '/hospitals', '/requests', '/login', '/register']) {
            const res = await fetch(`${baseUrl}${route}`);
            assert.equal(res.status, 200, `Expected 200 for ${route}`);
            const html = await res.text();
            assert.ok(html.includes('id="root"'), 'Expected React root mount');
        }

        // 2. End-to-end blood request flow over real HTTP fetch
        const recRes = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                full_name: 'React Recipient',
                email: 'react-rec@example.com',
                password: 'Password123',
                role: 'recipient',
                phone: '+91 9811111111'
            })
        });
        assert.equal(recRes.status, 201);
        const recData = await recRes.json();

        const reqRes = await fetch(`${baseUrl}/api/requests`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${recData.token}`
            },
            body: JSON.stringify({
                blood_group: 'B+',
                units_required: 1,
                hospital_name: 'Artemis Hospital',
                hospital_address: 'Sector 51',
                city: 'Gurugram',
                urgency: 'URGENT',
                required_date: '2026-12-20'
            })
        });
        assert.equal(reqRes.status, 201);
        const createdReq = (await reqRes.json()).request;

        const donorRes = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                full_name: 'React Donor',
                email: 'react-donor@example.com',
                password: 'Password123',
                role: 'donor',
                phone: '+91 9822222222',
                blood_group: 'O+',
                city: 'Gurugram'
            })
        });
        assert.equal(donorRes.status, 201);
        const donorData = await donorRes.json();

        const listRes = await fetch(`${baseUrl}/api/requests?compatible_for_donor=O+`);
        assert.equal(listRes.status, 200);
        const listData = await listRes.json();
        assert.ok(listData.requests.some(r => r.id === createdReq.id));

        const respondRes = await fetch(`${baseUrl}/api/requests/${createdReq.id}/respond`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${donorData.token}`
            },
            body: JSON.stringify({ response_status: 'ACCEPTED', message: 'Available today' })
        });
        assert.equal(respondRes.status, 201);
    } finally {
        await new Promise(resolve => server.close(resolve));
        db.close();
    }
});
