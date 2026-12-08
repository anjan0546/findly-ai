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
import { AgentJob } from '../src/models/AgentJob.js';
import { validateComparisonResponse } from '../src/services/geminiService.js';
import { areCategoriesCompatible } from '../src/services/matchingService.js';
import { verifyClaimAnswersDeterministically } from '../src/services/verificationService.js';

const PORT = 5058;
const BASE = `http://127.0.0.1:${PORT}/api`;

const PNG_A = Buffer.from(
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

  const created = { users: [], items: [], orgs: [] };

  try {
    console.log('--- PART A: Phase 3 Visual Contradiction & Category Checks ---');
    const validatedContradiction = validateComparisonResponse({
      similarityScore: 12,
      visualConsistency: 'contradictory',
      matchReason: 'Description states LAPTOP but uploaded image shows a sword.',
      matchingFeatures: [],
      differences: ['Object in image is a sword, not a laptop'],
      recommendation: 'unlikely_match',
    });
    assert.equal(validatedContradiction.visualConsistency, 'contradictory');
    assert.equal(validatedContradiction.recommendation, 'unlikely_match');

    assert.equal(
      areCategoriesCompatible(
        { category: 'Electronics', aiAnalysis: { category: 'Laptop' } },
        { category: 'Other', aiAnalysis: { category: 'Smartphone' } }
      ),
      true // 'Other' is allowed into scoring, then Gemini checks visualConsistency
    );
    assert.equal(
      areCategoriesCompatible(
        { category: 'Electronics' },
        { category: 'Clothing' }
      ),
      false
    );

    console.log('--- PART B: Phase 4 Verification & Regression Setup ---');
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

    const loser = await regUser('Claimant Student', `claimant_${suffix}@nxtwave.edu`, 'student');
    const finder = await regUser('Finder Student', `finder4_${suffix}@nxtwave.edu`, 'student');
    const otherStudent = await regUser('Unrelated Student', `other4_${suffix}@nxtwave.edu`, 'student');
    const staff = await regUser('Campus Staff', `staff4_${suffix}@nxtwave.edu`, 'staff');

    const orgB = await Organization.create({
      name: `OrgB P4 ${suffix}`,
      slug: `orgb-p4-${suffix}`,
      campusZones: ['Main'],
      dropoffLocations: ['Desk'],
    });
    created.orgs.push(orgB._id);
    const orgBUser = await regUser('OrgB User', `orgb4_${suffix}@orgb.edu`, 'student', orgB._id);

    // 1. Report Lost Laptop
    const lostRes = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loser.token}`,
      },
      body: JSON.stringify({
        type: 'lost',
        title: 'Lost Silver HP Laptop 12th Gen',
        description: 'Silver HP Pavilion 12th Gen laptop lost in Central Library.',
        category: 'Electronics',
        locationZone: 'Central Library',
        date: '2026-12-08',
      }),
    });
    assert.equal(lostRes.status, 201);
    const lostId = lostRes.data.data.id;
    created.items.push(lostId);

    // 2. Report Found Laptop with privateEvidence
    const foundForm = new FormData();
    foundForm.append('type', 'found');
    foundForm.append('title', 'Found Silver HP Laptop');
    foundForm.append('description', 'Silver HP laptop 12th Gen found on Central Library desk.');
    foundForm.append('category', 'Electronics');
    foundForm.append('locationZone', 'Central Library');
    foundForm.append('date', '2026-12-08');
    foundForm.append('image', new Blob([PNG_A], { type: 'image/png' }), 'hp-laptop.png');
    foundForm.append(
      'privateEvidence',
      JSON.stringify([
        { label: 'Sticker on bottom lid', type: 'exact_text', expectedValue: 'NXT-DEV-42' },
        { label: 'Lockscreen wallpaper', type: 'descriptive_fact', expectedValue: 'blue mountain sunset' },
      ])
    );

    const foundRes = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${finder.token}` },
      body: foundForm,
    });
    assert.equal(foundRes.status, 201);
    const foundId = foundRes.data.data.id;
    created.items.push(foundId);

    // Ensure match exists (create via Match listing or fallback if Gemini rated 1x1 PNG uncertain)
    let matchesRes = await reqJson(`${BASE}/matches`, {
      headers: { Authorization: `Bearer ${loser.token}` },
    });
    assert.equal(matchesRes.status, 200);
    let match = matchesRes.data.data.find(
      (m) => m.lostItem?.id === lostId && m.foundItem?.id === foundId
    );
    if (!match) {
      // If 1x1 blank PNG lowered Gemini visual score, verify match model directly for claim testing
      const createdMatch = await Match.create({
        organizationId: nxtOrg._id,
        lostItemId: lostId,
        foundItemId: foundId,
        similarityScore: 78,
        scoreBreakdown: { attributeScore: 85, locationTimeScore: 100, aiComparisonScore: 50 },
        visualConsistency: 'uncertain',
        matchReason: 'Test match for verification suite',
      });
      match = { id: String(createdMatch._id) };
    }

    console.log('1. Testing claim initiation & private evidence protection...');
    const claimRes = await reqJson(`${BASE}/claims`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loser.token}`,
      },
      body: JSON.stringify({ matchId: match.id }),
    });
    assert.equal(claimRes.status, 201);
    const claim = claimRes.data.data;
    assert.equal(claim.status, 'pending_answers');
    assert.equal(claim.questions.length, 2);
    // Expected answers must NEVER appear in claimant response
    assert.equal(claim.privateEvidence, undefined);
    assert.equal(JSON.stringify(claim).includes('NXT-DEV-42'), false);
    assert.equal(JSON.stringify(claim).includes('blue mountain sunset'), false);

    console.log('2. Testing duplicate active claim prevention...');
    const dupClaimRes = await reqJson(`${BASE}/claims`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loser.token}`,
      },
      body: JSON.stringify({ matchId: match.id }),
    });
    assert.equal(dupClaimRes.status, 200);
    assert.equal(dupClaimRes.data.data.id, claim.id);

    console.log('3. Testing cross-org claim access rejection...');
    const crossOrgClaim = await reqJson(`${BASE}/claims/${claim.id}`, {
      headers: { Authorization: `Bearer ${orgBUser.token}` },
    });
    assert.equal(crossOrgClaim.status, 404);

    console.log('4. Testing unauthorized review access & claimant self-approval prevention...');
    const claimantReviewGet = await reqJson(`${BASE}/claims/${claim.id}/review`, {
      headers: { Authorization: `Bearer ${loser.token}` },
    });
    assert.equal(claimantReviewGet.status, 403);

    const otherReviewGet = await reqJson(`${BASE}/claims/${claim.id}/review`, {
      headers: { Authorization: `Bearer ${otherStudent.token}` },
    });
    assert.equal(otherReviewGet.status, 403);

    const selfApprove = await reqJson(`${BASE}/claims/${claim.id}/review`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loser.token}`,
      },
      body: JSON.stringify({ decision: 'approved', reason: 'Self approve attempt' }),
    });
    assert.equal(selfApprove.status, 403);

    console.log('5. Testing correct answer submission (must route to ready_for_review, NOT auto-approve)...');
    const answersPayload = claim.questions.map((q) => ({
      questionId: q.questionId,
      answer: q.answerType === 'exact_text' ? 'nxt-dev-42' : 'A blue mountain sunset photo',
    }));

    const submitAnsRes = await reqJson(`${BASE}/claims/${claim.id}/answers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loser.token}`,
      },
      body: JSON.stringify({ answers: answersPayload }),
    });
    assert.equal(submitAnsRes.status, 200);
    assert.equal(submitAnsRes.data.data.status, 'ready_for_review');
    assert.notEqual(submitAnsRes.data.data.status, 'approved');

    console.log('6. Testing authorized finder/staff review endpoint & human approval...');
    const staffReviewGet = await reqJson(`${BASE}/claims/${claim.id}/review`, {
      headers: { Authorization: `Bearer ${staff.token}` },
    });
    assert.equal(staffReviewGet.status, 200);
    assert.equal(staffReviewGet.data.data.deterministicResult.matchedChecks, 2);
    assert.equal(staffReviewGet.data.data.deterministicResult.totalChecks, 2);
    assert.equal(staffReviewGet.data.data.privateEvidence.length, 2);

    const approveRes = await reqJson(`${BASE}/claims/${claim.id}/review`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${finder.token}`,
      },
      body: JSON.stringify({ decision: 'approved', reason: 'Both private details verified.' }),
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.data.status, 'approved');

    console.log('7. Testing deterministic incorrect answers & missing privateEvidence behavior...');
    const wrongCheck = verifyClaimAnswersDeterministically(
      [{ evidenceId: 'e1', label: 'Sticker', type: 'exact_text', expectedValue: 'NXT-DEV-42' }],
      [{ questionId: 'q1', evidenceId: 'e1', prompt: 'Sticker?' }],
      [{ questionId: 'q1', answer: 'WRONG-CODE' }]
    );
    assert.equal(wrongCheck.matchedChecks, 0);
    assert.equal(wrongCheck.requiresHumanReview, true);

    // Missing privateEvidence item should not fabricate questions
    const noEvFound = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${finder.token}` },
      body: JSON.stringify({
        type: 'found',
        title: 'Found Plain Notebook',
        description: 'Black spiral notebook found in Library.',
        category: 'Books & Notes',
        locationZone: 'Central Library',
        date: '2026-12-08',
      }),
    });
    assert.equal(noEvFound.status, 201);
    created.items.push(noEvFound.data.data.id);

    const noEvLost = await reqJson(`${BASE}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loser.token}` },
      body: JSON.stringify({
        type: 'lost',
        title: 'Lost Plain Notebook',
        description: 'Black spiral notebook lost in Library.',
        category: 'Books & Notes',
        locationZone: 'Central Library',
        date: '2026-12-08',
      }),
    });
    assert.equal(noEvLost.status, 201);
    created.items.push(noEvLost.data.data.id);

    const noEvMatch = await Match.findOneAndUpdate(
      { lostItemId: noEvLost.data.data.id, foundItemId: noEvFound.data.data.id },
      {
        $setOnInsert: {
          organizationId: nxtOrg._id,
          similarityScore: 70,
          visualConsistency: 'uncertain',
          matchingStatus: 'potential',
        },
      },
      { upsert: true, new: true }
    );

    const noEvClaim = await reqJson(`${BASE}/claims`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loser.token}` },
      body: JSON.stringify({ matchId: String(noEvMatch._id) }),
    });
    assert.equal(noEvClaim.status, 201);
    assert.equal(noEvClaim.data.data.questions.length, 0);
    assert.equal(noEvClaim.data.data.hasInsufficientEvidence, true);
    assert.equal(noEvClaim.data.data.status, 'needs_review');

    // Test human rejection
    const rejectRes = await reqJson(`${BASE}/claims/${noEvClaim.data.data.id}/review`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staff.token}` },
      body: JSON.stringify({ decision: 'rejected', reason: 'Insufficient proof provided.' }),
    });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.data.data.status, 'rejected');

    console.log('ALL PHASE 3 FIXES & PHASE 4 VERIFICATION TESTS PASSED!');
  } finally {
    if (created.items.length) {
      await Claim.deleteMany({
        $or: [{ lostItemId: { $in: created.items } }, { foundItemId: { $in: created.items } }],
      });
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
  console.error('PHASE 4 TEST FAILED:', err);
  process.exit(1);
});
