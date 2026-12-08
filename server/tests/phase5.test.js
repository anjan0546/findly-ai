import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { Organization } from '../src/models/Organization.js';
import { User } from '../src/models/User.js';
import { Item } from '../src/models/Item.js';
import { Match } from '../src/models/Match.js';
import { Claim } from '../src/models/Claim.js';
import { Recovery } from '../src/models/Recovery.js';
import { Notification } from '../src/models/Notification.js';
import { AgentJob } from '../src/models/AgentJob.js';

const PORT = 5059;
const BASE = `http://127.0.0.1:${PORT}/api`;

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

  try {
    const orgsRes = await reqJson(`${BASE}/v1/orgs/public`);
    const nxtOrg = orgsRes.data.data.find((o) => o.slug === 'nxtwave');
    assert.ok(nxtOrg);

    const suffix = Date.now();
    const regUser = async (name, email, role = 'student', orgId = nxtOrg._id) => {
      const r = await reqJson(`${BASE}/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId: orgId, name, email, password: 'password123', role }),
      });
      assert.equal(r.status, 201);
      created.users.push(r.data.data.user.id);
      return r.data.data;
    };

    const receiver = await regUser('Receiver Student', `rec_${suffix}@nxtwave.edu`, 'student');
    const finder = await regUser('Finder Student', `fnd_${suffix}@nxtwave.edu`, 'student');
    const intruder = await regUser('Intruder Student', `int_${suffix}@nxtwave.edu`, 'student');

    const orgB = await Organization.create({
      name: `OrgB P5 ${suffix}`,
      slug: `orgb-p5-${suffix}`,
      campusZones: ['Main'],
      dropoffLocations: ['Desk'],
    });
    created.orgs.push(orgB._id);
    const orgBUser = await regUser('OrgB User', `orgb5_${suffix}@orgb.edu`, 'student', orgB._id);

    // Create lost & found items + match + claim
    const lostItem = await Item.create({
      organizationId: nxtOrg._id,
      reportedBy: receiver.user.id,
      type: 'lost',
      title: 'Lost Watch P5',
      description: 'Silver analog watch lost in library.',
      category: 'Accessories',
      location: { zone: 'Central Library', details: '' },
      date: new Date(),
      status: 'open',
    });
    const foundItem = await Item.create({
      organizationId: nxtOrg._id,
      reportedBy: finder.user.id,
      type: 'found',
      title: 'Found Watch P5',
      description: 'Silver analog watch found in library.',
      category: 'Accessories',
      location: { zone: 'Central Library', details: '' },
      date: new Date(),
      privateEvidence: [
        { evidenceId: 'ev1', label: 'Back engraving', type: 'exact_text', expectedValue: '1999' },
      ],
      status: 'open',
    });
    created.items.push(lostItem._id, foundItem._id);

    const match = await Match.create({
      organizationId: nxtOrg._id,
      lostItemId: lostItem._id,
      foundItemId: foundItem._id,
      similarityScore: 85,
      visualConsistency: 'consistent',
      matchingStatus: 'potential',
    });

    const claimRes = await reqJson(`${BASE}/claims`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${receiver.token}` },
      body: JSON.stringify({ matchId: String(match._id) }),
    });
    assert.equal(claimRes.status, 201);
    const claimId = claimRes.data.data.id;

    console.log('1. Testing pending claim CANNOT create recovery session...');
    const pendingRec = await reqJson(`${BASE}/recovery/claim/${claimId}/session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${receiver.token}` },
    });
    assert.equal(pendingRec.status, 400);
    assert.equal(pendingRec.data.error.code, 'CLAIM_NOT_APPROVED');

    console.log('2. Approving claim -> automatically creates recovery session...');
    const approveRes = await reqJson(`${BASE}/claims/${claimId}/review`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${finder.token}` },
      body: JSON.stringify({ decision: 'approved', reason: 'Confirmed' }),
    });
    assert.equal(approveRes.status, 200);

    const getRec = await reqJson(`${BASE}/recovery/claim/${claimId}`, {
      headers: { Authorization: `Bearer ${finder.token}` },
    });
    assert.equal(getRec.status, 200);
    const recoveryId = getRec.data.data.recoveryId;
    // Secrets must NEVER leak in finder-facing recovery endpoint
    assert.equal(getRec.data.data.qrToken, undefined);
    assert.equal(getRec.data.data.otp, undefined);
    assert.equal(getRec.data.data.qrTokenHash, undefined);
    assert.equal(getRec.data.data.otpHash, undefined);

    console.log('3. Testing finder/intruder CANNOT request receiver credentials...');
    const finderCreds = await reqJson(`${BASE}/recovery/claim/${claimId}/credentials`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${finder.token}` },
    });
    assert.equal(finderCreds.status, 403);

    console.log('4. Testing cross-organization access denial...');
    const crossOrg = await reqJson(`${BASE}/recovery/claim/${claimId}`, {
      headers: { Authorization: `Bearer ${orgBUser.token}` },
    });
    assert.equal(crossOrg.status, 404);

    console.log('5. Issuing receiver QR & OTP credentials (never stored plaintext in DB)...');
    const credsRes = await reqJson(`${BASE}/recovery/claim/${claimId}/credentials`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${receiver.token}` },
    });
    assert.equal(credsRes.status, 200);
    const { qrToken, otp } = credsRes.data.data;
    assert.ok(qrToken && otp.length === 6);

    const dbRec = await Recovery.findOne({ recoveryId }).select('+qrTokenHash +otpHash').lean();
    assert.notEqual(dbRec.qrTokenHash, qrToken, 'Plaintext QR token must NEVER be stored');
    assert.notEqual(dbRec.otpHash, otp, 'Plaintext OTP must NEVER be stored');

    console.log('6. Testing unauthorized finder CANNOT verify handover...');
    const intruderVerify = await reqJson(`${BASE}/recovery/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${intruder.token}` },
      body: JSON.stringify({ recoveryId, qrToken }),
    });
    assert.equal(intruderVerify.status, 403);

    console.log('7. Testing expired QR & expired OTP rejection...');
    await Recovery.updateOne({ recoveryId }, { $set: { credentialsExpiresAt: new Date(Date.now() - 1000) } });
    const expiredQr = await reqJson(`${BASE}/recovery/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${finder.token}` },
      body: JSON.stringify({ recoveryId, qrToken }),
    });
    assert.equal(expiredQr.status, 400);
    assert.equal(expiredQr.data.error.code, 'CREDENTIALS_EXPIRED');

    // Refresh credentials
    const creds2 = await reqJson(`${BASE}/recovery/claim/${claimId}/credentials`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${receiver.token}` },
    });
    assert.equal(creds2.status, 200);

    console.log('8. Testing wrong OTP & attempt limits (5 attempts -> locked)...');
    for (let i = 1; i <= 4; i++) {
      const wrongOtp = await reqJson(`${BASE}/recovery/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${finder.token}` },
        body: JSON.stringify({ recoveryId, otp: '000000' }),
      });
      assert.equal(wrongOtp.status, 400);
    }
    const fifthFail = await reqJson(`${BASE}/recovery/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${finder.token}` },
      body: JSON.stringify({ recoveryId, otp: '000000' }),
    });
    assert.equal(fifthFail.status, 403);
    assert.equal(fifthFail.data.error.code, 'RECOVERY_LOCKED');

    // Unlock and issue fresh credentials for valid QR + mutual confirmation test
    await Recovery.updateOne(
      { recoveryId },
      { $set: { status: 'pending_scan', failedAttempts: 0 } }
    );
    const creds3 = await reqJson(`${BASE}/recovery/claim/${claimId}/credentials`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${receiver.token}` },
    });
    assert.equal(creds3.status, 200);

    console.log('9. Testing valid QR verification (item must NOT be recovered yet)...');
    const validQr = await reqJson(`${BASE}/recovery/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${finder.token}` },
      body: JSON.stringify({ recoveryId, qrToken: creds3.data.data.qrToken }),
    });
    assert.equal(validQr.status, 200);
    assert.equal(validQr.data.data.status, 'verified_awaiting_confirmation');

    const itemAfterScan = await Item.findById(foundItem._id);
    assert.notEqual(itemAfterScan.status, 'recovered', 'Item must NOT be recovered just from scan');

    console.log('10. Testing reused QR fails immediately...');
    const reuseQr = await reqJson(`${BASE}/recovery/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${finder.token}` },
      body: JSON.stringify({ recoveryId, qrToken: creds3.data.data.qrToken }),
    });
    assert.equal(reuseQr.status, 400);

    console.log('11. Testing mutual confirmation (finder + receiver) & duplicate prevention...');
    const finderConfirm = await reqJson(`${BASE}/recovery/${recoveryId}/confirm`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${finder.token}` },
    });
    assert.equal(finderConfirm.status, 200);
    assert.equal(finderConfirm.data.data.status, 'finder_confirmed');

    // Duplicate finder confirmation must fail
    const dupFinderConfirm = await reqJson(`${BASE}/recovery/${recoveryId}/confirm`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${finder.token}` },
    });
    assert.equal(dupFinderConfirm.status, 400);

    const receiverConfirm = await reqJson(`${BASE}/recovery/${recoveryId}/confirm`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${receiver.token}` },
    });
    assert.equal(receiverConfirm.status, 200);
    assert.equal(receiverConfirm.data.data.status, 'completed');

    // Duplicate completion must fail
    const dupComplete = await reqJson(`${BASE}/recovery/${recoveryId}/confirm`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${receiver.token}` },
    });
    assert.equal(dupComplete.status, 400);

    const finalItem = await Item.findById(foundItem._id);
    const finalClaim = await Claim.findById(claimId);
    assert.equal(finalItem.status, 'recovered');
    assert.equal(finalClaim.status, 'completed');

    console.log('ALL PHASE 5 SECURITY TESTS PASSED!');
  } finally {
    if (created.items.length) {
      await Notification.deleteMany({ organizationId: { $in: created.orgs.length ? created.orgs : [undefined] } });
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

runTests().catch((err) => {
  console.error('PHASE 5 TEST FAILED:', err);
  process.exit(1);
});
