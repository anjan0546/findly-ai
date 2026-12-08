import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { Organization } from '../src/models/Organization.js';
import { User } from '../src/models/User.js';
import { Item } from '../src/models/Item.js';
import { runIntakeAgent } from '../src/agents/intakeAgent.js';

const PORT = 5056;
const BASE = `http://127.0.0.1:${PORT}/api`;

// Valid 1x1 PNG buffer for upload & Gemini image test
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
  const hasGeminiKey = Boolean(env.geminiApiKey && env.geminiApiKey.trim());
  console.log(`Gemini API key configured: ${hasGeminiKey ? 'YES' : 'NO'}`);

  try {
    const orgsRes = await reqJson(`${BASE}/v1/orgs/public`);
    assert.equal(orgsRes.status, 200);
    const nxtOrg = orgsRes.data.data.find((o) => o.slug === 'nxtwave');
    assert.ok(nxtOrg, 'NXTWave org must exist in MongoDB Atlas');

    const suffix = Date.now();
    const email = `atlas_test_${suffix}@nxtwave.edu`;
    const reg = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: nxtOrg._id,
        name: 'Atlas Tester',
        email,
        password: 'password123',
        role: 'student',
      }),
    });
    assert.equal(reg.status, 201);
    createdIds.users.push(reg.data.data.user.id);

    const loginRes = await reqJson(`${BASE}/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: nxtOrg._id,
        email,
        password: 'password123',
      }),
    });
    assert.equal(loginRes.status, 200);
    const token = loginRes.data.data.token;

    const otherReg = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: nxtOrg._id,
        name: 'Other Student',
        email: `other_atlas_${suffix}@nxtwave.edu`,
        password: 'password123',
        role: 'student',
      }),
    });
    assert.equal(otherReg.status, 201);
    const otherToken = otherReg.data.data.token;
    createdIds.users.push(otherReg.data.data.user.id);

    console.log('1. Creating lost item & invoking Gemini...');
    const lostRes = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        type: 'lost',
        title: 'Lost Black Dell 65W USB-C Laptop Charger',
        description: 'Black Dell USB-C laptop charger with a blue velcro cable tie, left in Central Library.',
        category: 'Electronics',
        locationZone: 'Central Library',
        date: '2026-12-08',
      }),
    });
    assert.equal(lostRes.status, 201);
    const lostId = lostRes.data.data.id;
    createdIds.items.push(lostId);
    console.log('Lost item analysisStatus:', lostRes.data.data.analysisStatus);
    console.log('Lost item aiAnalysis:', JSON.stringify(lostRes.data.data.aiAnalysis));

    if (hasGeminiKey) {
      assert.equal(lostRes.data.data.analysisStatus, 'completed');
      assert.ok(lostRes.data.data.aiAnalysis.tags.length > 0);
    }

    console.log('2. Creating found item with image upload + privateEvidence + Gemini image analysis...');
    const foundForm = new FormData();
    foundForm.append('type', 'found');
    foundForm.append('title', 'Found Sony Wireless Headphones');
    foundForm.append(
      'description',
      'Matte black over-ear Sony headphones found near Innovation Lab entrance.'
    );
    foundForm.append('category', 'Electronics');
    foundForm.append('locationZone', 'Innovation Lab');
    foundForm.append('date', '2026-12-08');
    foundForm.append('image', new Blob([TINY_PNG], { type: 'image/png' }), 'headphones.png');
    foundForm.append(
      'privateEvidence',
      JSON.stringify([
        {
          label: 'Sticker inside earcup',
          type: 'exact_text',
          expectedValue: 'NXT-9921',
        },
      ])
    );

    const foundRes = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: foundForm,
    });
    assert.equal(foundRes.status, 201);
    const foundId = foundRes.data.data.id;
    createdIds.items.push(foundId);
    console.log('Found item analysisStatus:', foundRes.data.data.analysisStatus);
    console.log('Found item aiAnalysis:', JSON.stringify(foundRes.data.data.aiAnalysis));

    if (hasGeminiKey) {
      assert.equal(foundRes.data.data.analysisStatus, 'completed');
    }

    // Verify persistence directly in MongoDB Atlas
    const persisted = await Item.findById(foundId).select('+privateEvidence').lean();
    assert.ok(persisted);
    assert.equal(persisted.privateEvidence.length, 1);
    assert.equal(persisted.analysisStatus, foundRes.data.data.analysisStatus);

    console.log('3. Testing privateEvidence redaction & cross-org isolation...');
    const otherDetail = await reqJson(`${BASE}/items/${foundId}`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    assert.equal(otherDetail.status, 200);
    assert.equal(otherDetail.data.data.privateEvidence, undefined);

    const orgB = await Organization.create({
      name: `Org B ${suffix}`,
      slug: `org-b-${suffix}`,
      campusZones: ['Main'],
      dropoffLocations: ['Desk'],
    });
    createdIds.orgs.push(orgB._id);

    const orgBReg = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: orgB._id,
        name: 'Org B Tester',
        email: `orgb_${suffix}@orgb.edu`,
        password: 'password123',
      }),
    });
    assert.equal(orgBReg.status, 201);
    createdIds.users.push(orgBReg.data.data.user.id);

    const crossOrgRes = await reqJson(`${BASE}/items/${foundId}`, {
      headers: { Authorization: `Bearer ${orgBReg.data.data.token}` },
    });
    assert.equal(crossOrgRes.status, 404);

    console.log('4. Testing Gemini failure fallback & retry-analysis endpoint...');
    const itemDoc = await Item.findById(foundId);
    await runIntakeAgent(itemDoc, {
      path: 'Z:\\nonexistent\\missing-file.png',
      mimetype: 'image/png',
    });
    assert.equal(itemDoc.analysisStatus, 'failed');

    const retryRes = await reqJson(`${BASE}/items/${foundId}/retry-analysis`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(retryRes.status, 200);
    if (hasGeminiKey) {
      assert.equal(retryRes.data.data.analysisStatus, 'completed');
    }

    console.log('ALL ATLAS & GEMINI INTEGRATION TESTS PASSED!');
  } finally {
    if (createdIds.items.length) await Item.deleteMany({ _id: { $in: createdIds.items } });
    if (createdIds.users.length) await User.deleteMany({ _id: { $in: createdIds.users } });
    if (createdIds.orgs.length) await Organization.deleteMany({ _id: { $in: createdIds.orgs } });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('ATLAS/GEMINI TEST FAILED:', err);
  process.exit(1);
});
