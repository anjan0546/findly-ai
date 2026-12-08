import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { Organization } from '../src/models/Organization.js';
import { User } from '../src/models/User.js';
import { Item } from '../src/models/Item.js';
import { Match } from '../src/models/Match.js';
import { Claim } from '../src/models/Claim.js';
import { Recovery } from '../src/models/Recovery.js';
import { Notification } from '../src/models/Notification.js';
import { AgentJob } from '../src/models/AgentJob.js';
import { runIntakeAgent } from '../src/agents/intakeAgent.js';
import { validateAiAnalysisResponse, validateComparisonResponse } from '../src/services/geminiService.js';

const PORT = 5078;
const BASE = `http://127.0.0.1:${PORT}/api`;

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

const results = [];
async function check(phase, name, fn) {
  try {
    await fn();
    results.push({ phase, name, status: 'PASS' });
    console.log(`[PASS] ${phase}: ${name}`);
  } catch (err) {
    results.push({ phase, name, status: 'FAIL', error: err.message });
    console.error(`[FAIL] ${phase}: ${name} -> ${err.message}`);
  }
}

async function reqJson(url, options = {}) {
  const res = await fetch(url, options);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function runAudit() {
  await connectDB();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(PORT, resolve));

  const created = { users: [], items: [], orgs: [] };

  try {
    const orgsRes = await reqJson(`${BASE}/v1/orgs/public`);
    const nxtOrg = orgsRes.data.data.find((o) => o.slug === 'nxtwave');
    assert.ok(nxtOrg, 'NXTWave organization must exist');

    const suffix = Date.now();
    const emailA = `qa_a_${suffix}@nxtwave.edu`;
    const emailB = `qa_b_${suffix}@nxtwave.edu`;
    const emailStaff = `qa_staff_${suffix}@nxtwave.edu`;
    let userA, userB, staffUser, orgB, orgBUser;

    // --- PHASE 2: AUTHENTICATION ---
    await check('Phase 2', 'User registration', async () => {
      const r = await reqJson(`${BASE}/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: nxtOrg._id,
          name: 'QA User A',
          email: emailA,
          password: 'password123',
          role: 'student',
        }),
      });
      assert.equal(r.status, 201);
      userA = r.data.data;
      created.users.push(userA.user.id);
    });

    await check('Phase 2', 'Duplicate email registration rejected', async () => {
      const r = await reqJson(`${BASE}/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: nxtOrg._id,
          name: 'QA Dup',
          email: emailA,
          password: 'password123',
        }),
      });
      assert.equal(r.status, 409);
    });

    await check('Phase 2', 'Login with correct credentials', async () => {
      const r = await reqJson(`${BASE}/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: nxtOrg._id,
          email: emailA,
          password: 'password123',
        }),
      });
      assert.equal(r.status, 200);
      assert.ok(r.data.data.token);
    });

    await check('Phase 2', 'Login with incorrect credentials rejected', async () => {
      const r = await reqJson(`${BASE}/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: nxtOrg._id,
          email: emailA,
          password: 'wrongpassword',
        }),
      });
      assert.equal(r.status, 401);
    });

    await check('Phase 2', 'Invalid JWT rejected', async () => {
      const r = await reqJson(`${BASE}/v1/auth/me`, {
        headers: { Authorization: 'Bearer invalid.jwt.token' },
      });
      assert.equal(r.status, 401);
    });

    await check('Phase 2', 'Expired JWT rejected', async () => {
      const expired = jwt.sign(
        { userId: userA.user.id, organizationId: nxtOrg._id, role: 'student' },
        env.jwtSecret,
        { expiresIn: '-1s' }
      );
      const r = await reqJson(`${BASE}/v1/auth/me`, {
        headers: { Authorization: `Bearer ${expired}` },
      });
      assert.equal(r.status, 401);
    });

    await check('Phase 2', 'Protected route blocks unauthenticated access', async () => {
      const r = await reqJson(`${BASE}/items`);
      assert.equal(r.status, 401);
    });

    // Register User B, Staff, and Org B user
    const rB = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: nxtOrg._id,
        name: 'QA User B',
        email: emailB,
        password: 'password123',
        role: 'student',
      }),
    });
    userB = rB.data.data;
    created.users.push(userB.user.id);

    const rStaff = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: nxtOrg._id,
        name: 'QA Staff',
        email: emailStaff,
        password: 'password123',
        role: 'staff',
      }),
    });
    staffUser = rStaff.data.data;
    created.users.push(staffUser.user.id);

    orgB = await Organization.create({
      name: `QA Org B ${suffix}`,
      slug: `qa-org-b-${suffix}`,
      campusZones: ['Main'],
      dropoffLocations: ['Desk'],
    });
    created.orgs.push(orgB._id);

    const rOrgB = await reqJson(`${BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: orgB._id,
        name: 'QA Org B User',
        email: `qa_orgb_${suffix}@orgb.edu`,
        password: 'password123',
        role: 'student',
      }),
    });
    orgBUser = rOrgB.data.data;
    created.users.push(orgBUser.user.id);

    // --- PHASE 3 & 4: ITEM REPORTING & GEMINI AI ---
    let lostId, foundId;

    await check('Phase 3', 'Missing required fields rejected', async () => {
      const r = await reqJson(`${BASE}/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.token}`,
        },
        body: JSON.stringify({ type: 'lost', title: 'Ab' }),
      });
      assert.equal(r.status, 400);
    });

    await check('Phase 3', 'Reject invalid image format', async () => {
      const f = new FormData();
      f.append('type', 'lost');
      f.append('title', 'Bad File Test');
      f.append('description', 'Testing invalid mime type upload');
      f.append('locationZone', 'Central Library');
      f.append('date', '2026-12-08');
      f.append('image', new Blob(['hello'], { type: 'text/plain' }), 'bad.txt');
      const r = await reqJson(`${BASE}/items`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${userA.token}` },
        body: f,
      });
      assert.equal(r.status, 400);
    });

    await check('Phase 3', 'Reject oversized image (>5 MB)', async () => {
      const bigBuf = Buffer.alloc(5 * 1024 * 1024 + 1024, 0);
      const f = new FormData();
      f.append('type', 'lost');
      f.append('title', 'Oversized Image Test');
      f.append('description', 'Testing >5MB upload rejection');
      f.append('locationZone', 'Central Library');
      f.append('date', '2026-12-08');
      f.append('image', new Blob([bigBuf], { type: 'image/png' }), 'big.png');
      const r = await reqJson(`${BASE}/items`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${userA.token}` },
        body: f,
      });
      assert.equal(r.status, 400);
      assert.equal(r.data.error.code, 'FILE_TOO_LARGE');
    });

    await check('Phase 3 & 4', 'Create lost item (missing image) + Gemini description analysis', async () => {
      const r = await reqJson(`${BASE}/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.token}`,
        },
        body: JSON.stringify({
          type: 'lost',
          title: 'Lost Silver Dell Inspiron Laptop',
          description: 'Silver Dell Inspiron 15 laptop with black neoprene sleeve left in Innovation Lab.',
          category: 'Electronics',
          locationZone: 'Innovation Lab',
          date: '2026-12-08',
        }),
      });
      assert.equal(r.status, 201);
      lostId = r.data.data.id;
      created.items.push(lostId);
      assert.equal(r.data.data.analysisStatus, 'completed');
      assert.equal(r.data.data.aiAnalysis.brand, 'Dell');
    });

    await check('Phase 3 & 4', 'Create found item with PNG upload + privateEvidence + Gemini image analysis', async () => {
      const f = new FormData();
      f.append('type', 'found');
      f.append('title', 'Found Silver Dell Laptop');
      f.append(
        'description',
        'Silver Dell Inspiron laptop in black sleeve found on workbench in Innovation Lab.'
      );
      f.append('category', 'Electronics');
      f.append('locationZone', 'Innovation Lab');
      f.append('date', '2026-12-08');
      f.append('image', new Blob([TINY_PNG], { type: 'image/png' }), 'dell.png');
      f.append(
        'privateEvidence',
        JSON.stringify([
          { label: 'Sticker on bottom', type: 'exact_text', expectedValue: 'QA-9988' },
        ])
      );
      const r = await reqJson(`${BASE}/items`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${userB.token}` },
        body: f,
      });
      assert.equal(r.status, 201);
      foundId = r.data.data.id;
      created.items.push(foundId);
      assert.ok(r.data.data.image.url.startsWith('/uploads/'));
      assert.equal(r.data.data.analysisStatus, 'completed');
    });

    await check('Phase 3 & 9', 'Private evidence redacted in public list & non-finder detail', async () => {
      const listR = await reqJson(`${BASE}/items`, {
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      const itemInList = listR.data.data.find((i) => i.id === foundId);
      assert.equal(itemInList.privateEvidence, undefined);

      const detA = await reqJson(`${BASE}/items/${foundId}`, {
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      assert.equal(detA.data.data.privateEvidence, undefined);

      const detStaff = await reqJson(`${BASE}/items/${foundId}`, {
        headers: { Authorization: `Bearer ${staffUser.token}` },
      });
      assert.equal(detStaff.data.data.privateEvidence.length, 1);
    });

    await check('Phase 3 & 9', 'Cross-organization item access denied', async () => {
      const r = await reqJson(`${BASE}/items/${foundId}`, {
        headers: { Authorization: `Bearer ${orgBUser.token}` },
      });
      assert.equal(r.status, 404);
    });

    await check('Phase 4', 'Invalid AI response rejected by validator & Gemini failure fallback + retry', async () => {
      assert.throws(() => validateAiAnalysisResponse('not-an-object'));
      assert.throws(() => validateComparisonResponse({ similarityScore: 'NaN' }));

      const doc = await Item.findById(lostId);
      await runIntakeAgent(doc, { path: 'Z:\\missing\\no-file.png', mimetype: 'image/png' });
      assert.equal(doc.analysisStatus, 'failed');

      const retryR = await reqJson(`${BASE}/items/${lostId}/retry-analysis`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      assert.equal(retryR.status, 200);
      assert.equal(retryR.data.data.analysisStatus, 'completed');
    });

    // --- PHASE 5: INTELLIGENT MATCHING ---
    let matchId;
    await check('Phase 5', 'Lost vs compatible Found item creates Match with heuristic score', async () => {
      const mRes = await reqJson(`${BASE}/matches`, {
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      assert.equal(mRes.status, 200);
      const match = mRes.data.data.find(
        (m) => m.lostItem?.id === lostId && m.foundItem?.id === foundId
      );
      assert.ok(match, 'Compatible lost and found items must produce a match');
      matchId = match.id;
      assert.equal(match.foundItem.privateEvidence, undefined);
    });

    // --- PHASE 6: OWNERSHIP VERIFICATION ---
    let claimId;
    await check('Phase 6', 'Start claim generates questions from privateEvidence without leaking answers', async () => {
      const cRes = await reqJson(`${BASE}/claims`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.token}`,
        },
        body: JSON.stringify({ matchId }),
      });
      assert.equal(cRes.status, 201);
      claimId = cRes.data.data.id;
      assert.equal(cRes.data.data.questions.length, 1);
      assert.equal(JSON.stringify(cRes.data).includes('QA-9988'), false);
    });

    await check('Phase 6 & 9', 'Claimant cannot access review endpoint or approve own claim', async () => {
      const g = await reqJson(`${BASE}/claims/${claimId}/review`, {
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      assert.equal(g.status, 403);

      const p = await reqJson(`${BASE}/claims/${claimId}/review`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.token}`,
        },
        body: JSON.stringify({ decision: 'approved', reason: 'self' }),
      });
      assert.equal(p.status, 403);
    });

    await check('Phase 6', 'Submit correct answers routes to ready_for_review, then human approves', async () => {
      const claimDoc = await Claim.findById(claimId);
      const ansR = await reqJson(`${BASE}/claims/${claimId}/answers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.token}`,
        },
        body: JSON.stringify({
          answers: [{ questionId: claimDoc.questions[0].questionId, answer: 'QA-9988' }],
        }),
      });
      assert.equal(ansR.status, 200);
      assert.equal(ansR.data.data.status, 'ready_for_review');

      const appR = await reqJson(`${BASE}/claims/${claimId}/review`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userB.token}`,
        },
        body: JSON.stringify({ decision: 'approved', reason: 'Verified sticker' }),
      });
      assert.equal(appR.status, 200);
      assert.equal(appR.data.data.status, 'approved');
    });

    // --- PHASE 7: SECURE QR HANDOVER ---
    await check('Phase 7 & 9', 'Full QR handover, single-use, mutual confirmation & no secrets leaked', async () => {
      const credsR = await reqJson(`${BASE}/recovery/claim/${claimId}/credentials`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      assert.equal(credsR.status, 200);
      const { recoveryId, qrToken } = credsR.data.data;

      const verR = await reqJson(`${BASE}/recovery/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userB.token}`,
        },
        body: JSON.stringify({ recoveryId, qrToken }),
      });
      assert.equal(verR.status, 200);
      assert.equal(verR.data.data.status, 'verified_awaiting_confirmation');

      // Item must NOT be recovered yet
      const midItem = await Item.findById(foundId);
      assert.notEqual(midItem.status, 'recovered');

      // Reuse must fail
      const reuseR = await reqJson(`${BASE}/recovery/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userB.token}`,
        },
        body: JSON.stringify({ recoveryId, qrToken }),
      });
      assert.equal(reuseR.status, 400);

      // Mutual confirmation
      const c1 = await reqJson(`${BASE}/recovery/${recoveryId}/confirm`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${userB.token}` },
      });
      assert.equal(c1.status, 200);
      const c2 = await reqJson(`${BASE}/recovery/${recoveryId}/confirm`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      assert.equal(c2.status, 200);
      assert.equal(c2.data.data.status, 'completed');

      const finalItem = await Item.findById(foundId);
      assert.equal(finalItem.status, 'recovered');
    });

    // Check Notifications endpoint availability
    await check('Phase 7/8', 'Notifications GET API endpoint exists', async () => {
      const nR = await reqJson(`${BASE}/notifications`, {
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      assert.equal(nR.status, 200);
    });

    console.log('\n--- SUMMARY ---');
    const passed = results.filter((r) => r.status === 'PASS').length;
    const failed = results.filter((r) => r.status === 'FAIL').length;
    console.log(`Total: ${results.length}, Passed: ${passed}, Failed: ${failed}`);
    if (failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    if (created.items.length) {
      await Recovery.deleteMany({ foundItemId: { $in: created.items } });
      await Claim.deleteMany({ foundItemId: { $in: created.items } });
      await Match.deleteMany({ foundItemId: { $in: created.items } });
      await AgentJob.deleteMany({ targetItemId: { $in: created.items } });
      await Item.deleteMany({ _id: { $in: created.items } });
    }
    if (created.users.length) {
      await Notification.deleteMany({ userId: { $in: created.users } });
      await User.deleteMany({ _id: { $in: created.users } });
    }
    if (created.orgs.length) await Organization.deleteMany({ _id: { $in: created.orgs } });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
}

runAudit().catch((err) => {
  console.error('QA AUDIT CRASHED:', err);
  process.exit(1);
});
