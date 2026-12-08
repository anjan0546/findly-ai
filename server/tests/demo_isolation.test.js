import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Item } from '../src/models/Item.js';
import { Match } from '../src/models/Match.js';
import { Claim } from '../src/models/Claim.js';

const PORT = 5075;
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
  const createdUsers = [];

  try {
    const orgsRes = await reqJson(`${BASE}/v1/orgs/public`);
    const nxtOrg = orgsRes.data.data.find((o) => o.slug === 'nxtwave');
    assert.ok(nxtOrg);

    const suffix = Date.now();
    const reg = async (name, email, role) => {
      const r = await reqJson(`${BASE}/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: nxtOrg._id,
          name,
          email,
          password: 'password123',
          role,
        }),
      });
      assert.equal(r.status, 201);
      createdUsers.push(r.data.data.user.id);
      return r.data.data;
    };

    const accountA = await reg('Account A', `demo_a_${suffix}@nxtwave.edu`, 'student');
    const accountB = await reg('Account B (Staff)', `demo_b_${suffix}@nxtwave.edu`, 'staff');

    // Account A seeds personal demo data
    const seedRes = await reqJson(`${BASE}/demo/seed`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accountA.token}` },
    });
    if (seedRes.status !== 201) console.error('SEED ERR:', seedRes.data);
    assert.equal(seedRes.status, 201);
    assert.equal(seedRes.data.data.counts.items, 10);
    assert.equal(seedRes.data.data.counts.matches, 4);
    assert.equal(seedRes.data.data.counts.claims, 4);

    // Repeated seed must NOT duplicate
    const seedAgain = await reqJson(`${BASE}/demo/seed`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accountA.token}` },
    });
    assert.equal(seedAgain.status, 200);
    assert.equal(seedAgain.data.data.alreadySeeded, true);

    // Account A sees its 10 demo items
    const itemsA = await reqJson(`${BASE}/items`, {
      headers: { Authorization: `Bearer ${accountA.token}` },
    });
    assert.equal(itemsA.data.data.filter((i) => i.isDemo).length, 10);

    // Account B (even as staff!) must see ZERO of Account A's demo items, matches, or claims
    const demoItemIdsA = new Set(
      itemsA.data.data.filter((i) => i.isDemo).map((i) => i.id)
    );

    const itemsB = await reqJson(`${BASE}/items`, {
      headers: { Authorization: `Bearer ${accountB.token}` },
    });
    assert.equal(itemsB.data.data.filter((i) => i.isDemo).length, 0);

    const matchesB = await reqJson(`${BASE}/matches`, {
      headers: { Authorization: `Bearer ${accountB.token}` },
    });
    const leakedMatches = matchesB.data.data.filter(
      (m) => demoItemIdsA.has(m.lostItem?.id) || demoItemIdsA.has(m.foundItem?.id)
    );
    assert.equal(leakedMatches.length, 0);

    const claimsB = await reqJson(`${BASE}/claims`, {
      headers: { Authorization: `Bearer ${accountB.token}` },
    });
    const leakedClaims = claimsB.data.data.filter(
      (c) => demoItemIdsA.has(c.lostItem?.id) || demoItemIdsA.has(c.foundItem?.id)
    );
    assert.equal(leakedClaims.length, 0);

    // Clear demo data for Account A
    const clearRes = await reqJson(`${BASE}/demo`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accountA.token}` },
    });
    assert.equal(clearRes.status, 200);
    assert.equal(clearRes.data.data.deleted.items, 10);

    console.log('ALL DEMO ISOLATION TESTS PASSED!');
  } finally {
    if (createdUsers.length) {
      await Claim.deleteMany({ demoOwnerId: { $in: createdUsers } });
      await Match.deleteMany({ demoOwnerId: { $in: createdUsers } });
      await Item.deleteMany({ reportedBy: { $in: createdUsers } });
      await User.deleteMany({ _id: { $in: createdUsers } });
    }
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('DEMO ISOLATION TEST FAILED:', err);
  process.exit(1);
});
