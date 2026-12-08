import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { Organization } from '../src/models/Organization.js';
import { User } from '../src/models/User.js';
import { Item } from '../src/models/Item.js';
import { validateAiAnalysisResponse } from '../src/services/ai/geminiService.js';

const PORT = 5055;
const BASE = `http://127.0.0.1:${PORT}/api`;

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

async function reqJson(url, options = {}) {
  const res = await fetch(url, options);
  const data = await res.json();
  return { status: res.status, data };
}

async function runTests() {
  await connectDB();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(PORT, resolve));

  const createdIds = { users: [], items: [], orgs: [] };

  try {
    console.log('1. Testing Phase 1 regression (health, orgs, register, login, me)...');
    const health = await reqJson(`${BASE}/v1/health`);
    assert.equal(health.status, 200);
    assert.equal(health.data.data.status, 'ok');

    const orgsRes = await reqJson(`${BASE}/v1/orgs/public`);
    assert.equal(orgsRes.status, 200);
    const nxtOrg = orgsRes.data.data.find((o) => o.slug === 'nxtwave');
    assert.ok(nxtOrg, 'NXTWave org must exist');

    const suffix = Date.now();
    const finderReg = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: nxtOrg._id,
        name: 'Finder Student',
        email: `finder_${suffix}@nxtwave.edu`,
        password: 'password123',
        role: 'student',
      }),
    });
    assert.equal(finderReg.status, 201);
    const finderToken = finderReg.data.data.token;
    createdIds.users.push(finderReg.data.data.user.id);

    const otherReg = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: nxtOrg._id,
        name: 'Other Student',
        email: `other_${suffix}@nxtwave.edu`,
        password: 'password123',
        role: 'student',
      }),
    });
    assert.equal(otherReg.status, 201);
    const otherToken = otherReg.data.data.token;
    createdIds.users.push(otherReg.data.data.user.id);

    const staffReg = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: nxtOrg._id,
        name: 'Campus Staff',
        email: `staff_${suffix}@nxtwave.edu`,
        password: 'password123',
        role: 'staff',
      }),
    });
    assert.equal(staffReg.status, 201);
    const staffToken = staffReg.data.data.token;
    createdIds.users.push(staffReg.data.data.user.id);

    const orgB = await Organization.create({
      name: `Test Org B ${suffix}`,
      slug: `test-org-b-${suffix}`,
      campusZones: ['Block 1'],
      dropoffLocations: ['Desk 1'],
    });
    createdIds.orgs.push(orgB._id);

    const orgBReg = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: orgB._id,
        name: 'Org B User',
        email: `userb_${suffix}@orgb.edu`,
        password: 'password123',
        role: 'student',
      }),
    });
    assert.equal(orgBReg.status, 201);
    const orgBToken = orgBReg.data.data.token;
    createdIds.users.push(orgBReg.data.data.user.id);

    console.log('2. Testing unauthorized access (no JWT)...');
    const unauth = await reqJson(`${BASE}/items`);
    assert.equal(unauth.status, 401);

    console.log('3. Testing lost-item creation & Gemini failure fallback...');
    const lostRes = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${otherToken}`,
      },
      body: JSON.stringify({
        type: 'lost',
        title: 'Lost Silver MacBook Charger',
        description: 'USB-C 67W Apple charger left near study table',
        category: 'Electronics',
        locationZone: 'Central Library',
        date: '2026-12-08',
      }),
    });
    assert.equal(lostRes.status, 201);
    assert.equal(lostRes.data.data.type, 'lost');
    assert.equal(lostRes.data.data.status, 'open');
    assert.equal(lostRes.data.data.analysisStatus, 'failed');
    assert.equal(lostRes.data.data.aiAnalysis.brand, null);
    createdIds.items.push(lostRes.data.data.id);

    console.log('4. Testing image upload validation (invalid file type rejected)...');
    const badForm = new FormData();
    badForm.append('type', 'found');
    badForm.append('title', 'Invalid Upload Item');
    badForm.append('description', 'Should fail upload validation');
    badForm.append('locationZone', 'Central Library');
    badForm.append('date', '2026-12-08');
    badForm.append('image', new Blob(['not an image'], { type: 'text/plain' }), 'notes.txt');

    const badUploadRes = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${finderToken}` },
      body: badForm,
    });
    assert.equal(badUploadRes.status, 400);
    assert.equal(badUploadRes.data.error.code, 'INVALID_FILE_TYPE');

    console.log('5. Testing found-item creation with valid PNG + privateEvidence...');
    const foundForm = new FormData();
    foundForm.append('type', 'found');
    foundForm.append('title', 'Found Blue Water Bottle');
    foundForm.append('description', 'Insulated bottle found under bench');
    foundForm.append('category', 'Other');
    foundForm.append('locationZone', 'Cafeteria & Food Court');
    foundForm.append('date', '2026-12-08');
    foundForm.append('image', new Blob([TINY_PNG], { type: 'image/png' }), 'bottle.png');
    foundForm.append(
      'privateEvidence',
      JSON.stringify([
        {
          label: 'Sticker on bottom',
          type: 'exact_text',
          expectedValue: 'NXTWAVE-2026',
        },
      ])
    );

    const foundRes = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${finderToken}` },
      body: foundForm,
    });
    assert.equal(foundRes.status, 201);
    const foundId = foundRes.data.data.id;
    createdIds.items.push(foundId);
    assert.ok(foundRes.data.data.image.url.startsWith('/uploads/item-'));
    assert.equal(foundRes.data.data.privateEvidence.length, 1);

    console.log('6. Testing public list & detail privateEvidence redaction...');
    const listRes = await reqJson(`${BASE}/items`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    assert.equal(listRes.status, 200);
    const listedFound = listRes.data.data.find((i) => i.id === foundId);
    assert.ok(listedFound);
    assert.equal(listedFound.privateEvidence, undefined);

    const detailOther = await reqJson(`${BASE}/items/${foundId}`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    assert.equal(detailOther.status, 200);
    assert.equal(detailOther.data.data.privateEvidence, undefined);

    const detailStaff = await reqJson(`${BASE}/items/${foundId}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(detailStaff.status, 200);
    assert.equal(detailStaff.data.data.privateEvidence.length, 1);

    console.log('7. Testing cross-organization isolation...');
    const crossOrgGet = await reqJson(`${BASE}/items/${foundId}`, {
      headers: { Authorization: `Bearer ${orgBToken}` },
    });
    assert.equal(crossOrgGet.status, 404);

    const crossOrgPatch = await reqJson(`${BASE}/items/${foundId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgBToken}`,
      },
      body: JSON.stringify({ status: 'closed' }),
    });
    assert.equal(crossOrgPatch.status, 404);

    console.log('8. Testing PATCH /api/items/:id by authorized owner...');
    const patchRes = await reqJson(`${BASE}/items/${foundId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${finderToken}`,
      },
      body: JSON.stringify({ status: 'closed' }),
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.data.data.status, 'closed');

    console.log('9. Testing Gemini response schema validator...');
    const validated = validateAiAnalysisResponse({
      category: 'Electronics',
      brand: 'unknown',
      color: ['Black', 'Silver'],
      distinctiveFeatures: ['Scratched corner'],
      extractedText: null,
      tags: ['Charger', 'USB-C'],
    });
    assert.equal(validated.brand, null);
    assert.deepEqual(validated.tags, ['charger', 'usb-c']);

    console.log('ALL PHASE 2 BACKEND TESTS PASSED!');
  } finally {
    if (createdIds.items.length) await Item.deleteMany({ _id: { $in: createdIds.items } });
    if (createdIds.users.length) await User.deleteMany({ _id: { $in: createdIds.users } });
    if (createdIds.orgs.length) await Organization.deleteMany({ _id: { $in: createdIds.orgs } });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
