import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { Organization } from '../src/models/Organization.js';
import { User } from '../src/models/User.js';
import { Item } from '../src/models/Item.js';
import { Match } from '../src/models/Match.js';
import { AgentJob } from '../src/models/AgentJob.js';
import { orchestrator } from '../src/orchestrator/orchestrator.js';

const PORT = 5057;
const BASE = `http://127.0.0.1:${PORT}/api`;

// Two distinct valid 1x1 PNG buffers (simulating two different photos)
const PNG_A = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);
const PNG_B = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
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

  const created = { users: [], items: [], orgs: [] };
  const hasGemini = Boolean(env.geminiApiKey && env.geminiApiKey.trim());

  try {
    const orgsRes = await reqJson(`${BASE}/v1/orgs/public`);
    assert.equal(orgsRes.status, 200);
    const nxtOrg = orgsRes.data.data.find((o) => o.slug === 'nxtwave');
    assert.ok(nxtOrg);

    const suffix = Date.now();
    const loserReg = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: nxtOrg._id,
        name: 'Loser Student',
        email: `loser_${suffix}@nxtwave.edu`,
        password: 'password123',
        role: 'student',
      }),
    });
    assert.equal(loserReg.status, 201);
    const loserToken = loserReg.data.data.token;
    created.users.push(loserReg.data.data.user.id);

    const finderReg = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: nxtOrg._id,
        name: 'Finder Student',
        email: `finder3_${suffix}@nxtwave.edu`,
        password: 'password123',
        role: 'student',
      }),
    });
    assert.equal(finderReg.status, 201);
    const finderToken = finderReg.data.data.token;
    created.users.push(finderReg.data.data.user.id);

    // Org B for cross-org isolation test
    const orgB = await Organization.create({
      name: `OrgB Phase3 ${suffix}`,
      slug: `orgb-p3-${suffix}`,
      campusZones: ['Central Library'],
      dropoffLocations: ['Desk'],
    });
    created.orgs.push(orgB._id);

    const orgBReg = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: orgB._id,
        name: 'OrgB User',
        email: `orgb3_${suffix}@orgb.edu`,
        password: 'password123',
      }),
    });
    assert.equal(orgBReg.status, 201);
    const orgBToken = orgBReg.data.data.token;
    created.users.push(orgBReg.data.data.user.id);

    console.log('1. Reporting Lost Item #1 (Dell Laptop Charger with Photo A)...');
    const lostForm = new FormData();
    lostForm.append('type', 'lost');
    lostForm.append('title', 'Lost Black Dell 65W Laptop Charger');
    lostForm.append(
      'description',
      'Black Dell 65W USB-C charger with blue velcro strap lost in Central Library.'
    );
    lostForm.append('category', 'Electronics');
    lostForm.append('locationZone', 'Central Library');
    lostForm.append('date', '2026-12-08');
    lostForm.append('image', new Blob([PNG_A], { type: 'image/png' }), 'lost-charger.png');

    const lostRes = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${loserToken}` },
      body: lostForm,
    });
    assert.equal(lostRes.status, 201);
    const lostId = lostRes.data.data.id;
    created.items.push(lostId);

    console.log('2. Reporting incompatible category Found Item (Clothing) -> should NOT match...');
    const clothingRes = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${finderToken}`,
      },
      body: JSON.stringify({
        type: 'found',
        title: 'Found Red Hoodie',
        description: 'Red cotton hoodie found in Central Library.',
        category: 'Clothing',
        locationZone: 'Central Library',
        date: '2026-12-08',
      }),
    });
    assert.equal(clothingRes.status, 201);
    created.items.push(clothingRes.data.data.id);

    console.log('3. Reporting same-type Lost Item #2 -> should NOT match Lost Item #1...');
    const lost2Res = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${finderToken}`,
      },
      body: JSON.stringify({
        type: 'lost',
        title: 'Lost Black Dell 65W Laptop Charger Copy',
        description: 'Black Dell 65W USB-C charger lost in Central Library.',
        category: 'Electronics',
        locationZone: 'Central Library',
        date: '2026-12-08',
      }),
    });
    assert.equal(lost2Res.status, 201);
    created.items.push(lost2Res.data.data.id);

    console.log('4. Reporting Found Item in Org B -> should NEVER match Org A Lost Item...');
    const orgBFound = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgBToken}`,
      },
      body: JSON.stringify({
        type: 'found',
        title: 'Found Black Dell 65W Laptop Charger',
        description: 'Black Dell 65W USB-C charger with blue velcro strap found in Central Library.',
        category: 'Electronics',
        locationZone: 'Central Library',
        date: '2026-12-08',
      }),
    });
    assert.equal(orgBFound.status, 201);
    created.items.push(orgBFound.data.data.id);

    console.log('5. Reporting compatible Found Item in NXTWave (Two-Photo Challenge with Photo B + privateEvidence)...');
    const foundForm = new FormData();
    foundForm.append('type', 'found');
    foundForm.append('title', 'Found Dell 65W USB-C Charger');
    foundForm.append(
      'description',
      'Black Dell laptop charger with a blue velcro cable tie found on library desk.'
    );
    foundForm.append('category', 'Electronics');
    foundForm.append('locationZone', 'Central Library');
    foundForm.append('date', '2026-12-08');
    foundForm.append('image', new Blob([PNG_B], { type: 'image/png' }), 'found-charger.png');
    foundForm.append(
      'privateEvidence',
      JSON.stringify([
        { label: 'Initials on plug', type: 'exact_text', expectedValue: 'AR-2026' },
      ])
    );

    const foundRes = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${finderToken}` },
      body: foundForm,
    });
    assert.equal(foundRes.status, 201);
    const foundId = foundRes.data.data.id;
    created.items.push(foundId);

    console.log('6. Checking GET /api/matches...');
    const matchesRes = await reqJson(`${BASE}/matches`, {
      headers: { Authorization: `Bearer ${loserToken}` },
    });
    assert.equal(matchesRes.status, 200);
    assert.ok(matchesRes.data.pagination, 'Pagination metadata must be present');

    const targetMatch = matchesRes.data.data.find(
      (m) => m.lostItem?.id === lostId && m.foundItem?.id === foundId
    );
    assert.ok(targetMatch, 'Compatible lost and found items must produce a Match');
    console.log(
      `Matched! score=${targetMatch.similarityScore}, breakdown=${JSON.stringify(targetMatch.scoreBreakdown)}`
    );
    assert.ok(targetMatch.similarityScore >= 40 && targetMatch.similarityScore <= 100);
    if (hasGemini) {
      assert.notEqual(targetMatch.scoreBreakdown.aiComparisonScore, null);
    }

    // Ensure incompatible, same-type, and cross-org items were NOT matched with lostId
    const badMatches = matchesRes.data.data.filter(
      (m) =>
        m.foundItem?.id === clothingRes.data.data.id ||
        m.foundItem?.id === orgBFound.data.data.id ||
        m.foundItem?.id === lost2Res.data.data.id
    );
    assert.equal(badMatches.length, 0);

    // Ensure privateEvidence NEVER appears in Match API responses
    assert.equal(targetMatch.foundItem.privateEvidence, undefined);

    console.log('7. Testing GET /api/matches/:id & cross-org forbidden...');
    const detailRes = await reqJson(`${BASE}/matches/${targetMatch.id}`, {
      headers: { Authorization: `Bearer ${finderToken}` },
    });
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.data.data.foundItem.privateEvidence, undefined);

    const crossOrgMatch = await reqJson(`${BASE}/matches/${targetMatch.id}`, {
      headers: { Authorization: `Bearer ${orgBToken}` },
    });
    assert.equal(crossOrgMatch.status, 404);

    console.log('8. Testing duplicate event prevention & rematch endpoint...');
    const lostDoc = await Item.findById(lostId);
    const dupRun = await orchestrator.onItemReported(lostDoc);
    assert.equal(dupRun.skipped, true, 'Duplicate onItemReported event must be skipped');

    const rematchRes = await reqJson(`${BASE}/matches/rematch/${lostId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${loserToken}` },
    });
    assert.equal(rematchRes.status, 200);

    const matchCount = await Match.countDocuments({ lostItemId: lostId, foundItemId: foundId });
    assert.equal(matchCount, 1, 'Duplicate Match records must never be created');

    console.log('9. Testing missing image handling...');
    const noImgLost = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loserToken}`,
      },
      body: JSON.stringify({
        type: 'lost',
        title: 'Lost Dell 65W Charger (No Photo)',
        description: 'Black Dell 65W USB-C charger with blue velcro tie lost in Central Library.',
        category: 'Electronics',
        locationZone: 'Central Library',
        date: '2026-12-08',
      }),
    });
    assert.equal(noImgLost.status, 201);
    created.items.push(noImgLost.data.data.id);

    console.log('10. Testing match dismissal (must NOT delete original items)...');
    const dismissRes = await reqJson(`${BASE}/matches/${targetMatch.id}/dismiss`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${loserToken}` },
    });
    assert.equal(dismissRes.status, 200);
    assert.equal(dismissRes.data.data.matchingStatus, 'dismissed');

    const lostStillExists = await Item.findById(lostId);
    const foundStillExists = await Item.findById(foundId);
    assert.ok(lostStillExists && foundStillExists, 'Original items must remain intact after dismiss');

    console.log('ALL PHASE 3 TESTS PASSED!');
  } finally {
    if (created.items.length) {
      await Match.deleteMany({
        $or: [{ lostItemId: { $in: created.items } }, { foundItemId: { $in: created.items } }],
      });
      await AgentJob.deleteMany({ targetItemId: { $in: created.items } });
      await Item.deleteMany({ _id: { $in: created.items } });
    }
    if (created.users.length) await User.deleteMany({ _id: { $in: created.users } });
    if (created.orgs.length) await Organization.deleteMany({ _id: { $in: created.orgs } });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('PHASE 3 TEST FAILED:', err);
  process.exit(1);
});
