'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { createAppServer } = require('../server');

async function runTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rvce-cp-test-'));
  const rootDir = path.resolve(__dirname, '..');
  const { server } = createAppServer({
    rootDir,
    dataDir: tmpDir,
    defaultCampusPath: path.join(rootDir, 'data', 'campus-data.default.json')
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Health & static HTML serving
    const healthRes = await fetch(`${base}/api/health`);
    assert.strictEqual(healthRes.status, 200);
    const health = await healthRes.json();
    assert.strictEqual(health.ok, true);
    assert.strictEqual(health.locations, 24);
    assert.strictEqual(health.paths, 34);
    assert.strictEqual(health.issues, 9);

    const htmlRes = await fetch(`${base}/`);
    assert.strictEqual(htmlRes.status, 200);
    const htmlText = await htmlRes.text();
    assert(htmlText.includes('DISCLAIMER: This is a simplified model of the RVCE campus'));
    assert(htmlText.includes('leaflet'));

    // 2. Bootstrap returns updated buildings, hostels & Google Maps/OSM coordinates
    const boot = await (await fetch(`${base}/api/bootstrap`)).json();
    assert.strictEqual(boot.db.bld.length, 23);
    assert.deepStrictEqual(boot.db.hl, ['Krishna Hostel', 'Cauvery Hostel', 'MV Hostel', 'Chamundi Hostel', 'DJ Hostel']);
    assert.strictEqual(boot.db.pos['Civil Department'].lat, 12.92447);
    assert.strictEqual(boot.db.pos['Main Gate'].lat, 12.92466);
    assert(htmlText.includes('RVCE_GEO_POLYGONS'), 'HTML must embed building block polygons');

    // 3. Route comparison API (all 6 Section 6 scenarios)
    const cmp = async (startId, destId, policy) => {
      const r = await fetch(`${base}/api/routes/compare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startId, destId, policy })
      });
      assert.strictEqual(r.status, 200);
      return r.json();
    };

    const s1 = await cmp('cse_dept', 'eee_dept', 'AVOID_KNOWN_NO');
    assert.strictEqual(s1.shortest.totalDistance, 150);
    assert.strictEqual(s1.accessible.totalDistance, 380);
    assert.strictEqual(s1.accessible.confidence, 'CONFIRMED_STEP_FREE');

    const s2 = await cmp('main_gate', 'civil_dept', 'AVOID_KNOWN_NO');
    assert(s2.comparison.includes('IDENTICAL'));

    const s3 = await cmp('cse_dept', 'health_centre', 'AVOID_KNOWN_NO');
    assert.strictEqual(s3.accessible.confidence, 'POSSIBLY_STEP_FREE');

    const s5 = await cmp('mech_dept', 'mv_hostel', 'CONFIRMED_ONLY');
    assert.strictEqual(s5.accessible.status, 'BLOCKED_BY_ACCESSIBILITY');

    const s6 = await cmp('main_gate', 'demo_isolated', 'NONE');
    assert.strictEqual(s6.shortest.status, 'NO_CONNECTION');

    // 4. Path closure & atomic .bak backup persistence
    const close1 = await fetch(`${base}/api/paths/path_001`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isClosed: true })
    });
    assert.strictEqual(close1.status, 200);
    assert(fs.existsSync(path.join(tmpDir, 'campus-data.json.bak')), '.bak backup must be created');

    const detour = await cmp('main_gate', 'civil_dept', 'NONE');
    assert.strictEqual(detour.shortest.status, 'FOUND');
    assert(detour.shortest.totalDistance > 50);

    await fetch(`${base}/api/paths/path_032`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isClosed: true })
    });
    const blocked = await cmp('main_gate', 'civil_dept', 'NONE');
    assert.strictEqual(blocked.shortest.status, 'BLOCKED_BY_CLOSURES');

    // 5. Validation rejects invalid distance or self-loop
    const badPath = await fetch(`${base}/api/paths`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'path_bad', from: 'main_gate', to: 'main_gate', distanceMeters: -10, stepFree: 'YES' })
    });
    assert.strictEqual(badPath.status, 400);

    // 6. Add valid path & reset back to default
    const addOk = await fetch(`${base}/api/paths`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'path_035', from: 'main_gate', to: 'library', distanceMeters: 420, stepFree: 'YES' })
    });
    assert.strictEqual(addOk.status, 201);

    const resetRes = await fetch(`${base}/api/campus-data/reset`, { method: 'POST' });
    assert.strictEqual(resetRes.status, 200);
    const afterReset = await resetRes.json();
    assert.strictEqual(afterReset.campusData.paths.length, 34);
    assert.strictEqual(afterReset.campusData.paths.find(p => p.id === 'path_001').isClosed, false);

    // 7. Update building pin coordinates on map
    const locPatch = await fetch(`${base}/api/locations/library`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: 12.9239, lng: 77.5001, posVerified: true, verified: true })
    });
    assert.strictEqual(locPatch.status, 200);
    const locData = await locPatch.json();
    assert.strictEqual(locData.pos.lat, 12.9239);
    assert.strictEqual(locData.location.verified, true);

    // 8. Auth, AI Analyze, Auto-Routing, Community Voting, Resolution Proof & Predictive Maintenance
    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student@rvce.edu.in', password: 'student123', portal: 'student' })
    });
    assert.strictEqual(loginRes.status, 200);

    const aiRes = await fetch(`${base}/api/ai/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Wifi weak in reading hall',
        desc: 'Wifi signal keeps dropping near library reading hall',
        b: 'Library',
        room: 'Reading Hall',
        aff: 30
      })
    });
    assert.strictEqual(aiRes.status, 200);
    const aiData = await aiRes.json();
    assert.strictEqual(aiData.detection.category, 'Wi-Fi / Network');
    assert.strictEqual(aiData.detection.building, 'Library');
    assert(aiData.duplicates.length >= 1, 'Duplicate detection should match CP-1001/CP-1007');
    assert.strictEqual(aiData.routing.assignedStaffId, 'u2', 'Auto-routing should route Wi-Fi to Ravi Kumar (u2)');

    const issueRes = await fetch(`${base}/api/issues`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Ramp handrail loose',
        desc: 'Handrail near entrance ramp at Quadrangle needs tightening',
        cat: 'Accessibility',
        b: 'Quadrangle (AIML & Biotech)',
        fl: 0,
        room: 'Entrance',
        pri: 'Low',
        aff: 20,
        by: 'u1',
        tl: []
      })
    });
    assert.strictEqual(issueRes.status, 201);
    const created = await issueRes.json();
    assert.strictEqual(created.issue.id, 'CP-1010');
    assert.strictEqual(created.issue.dept, 'aiml', 'Quadrangle auto-routes to aiml department');
    assert.strictEqual(created.issue.asg, 'u2', 'Accessibility auto-routes to u2');
    assert.strictEqual(created.issue.st, 'Assigned');

    // Community voting & automatic priority escalation at 3 votes
    for (const uid of ['u1', 'uf1', 'u3']) {
      const vRes = await fetch(`${base}/api/issues/CP-1010/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: uid })
      });
      assert.strictEqual(vRes.status, 200);
    }
    const afterVotes = await (await fetch(`${base}/api/issues`)).json();
    const votedIssue = afterVotes.issues.find(i => i.id === 'CP-1010');
    assert.strictEqual(votedIssue.up.length, 3);
    assert.strictEqual(votedIssue.pri, 'Medium', '3 community votes should escalate Low -> Medium');

    // Resolution Proof & Reporter Sign-off
    const resolveRes = await fetch(`${base}/api/issues/CP-1010/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'u2',
        action: 'resolve',
        note: 'Replaced loose anchor bolts and tightened ramp handrail',
        rootCause: 'Loose masonry anchors',
        verifiedWorking: true
      })
    });
    assert.strictEqual(resolveRes.status, 200);
    const resolvedData = await resolveRes.json();
    assert.strictEqual(resolvedData.issue.st, 'Resolved');
    assert.strictEqual(resolvedData.issue.proof.verifiedWorking, true);
    assert.strictEqual(resolvedData.issue.proof.rootCause, 'Loose masonry anchors');

    // Predictive Maintenance endpoint
    const predRes = await fetch(`${base}/api/analytics/predictive`);
    assert.strictEqual(predRes.status, 200);
    const pred = await predRes.json();
    assert(Array.isArray(pred.predictions) && pred.predictions.length > 0);
    assert(pred.predictions.some(p => p.building === 'Library' && p.category === 'Wi-Fi / Network'));

    // Campus Problem Heatmap endpoint
    const heatRes = await fetch(`${base}/api/analytics/heatmap`);
    assert.strictEqual(heatRes.status, 200);
    const heat = await heatRes.json();
    assert(heat.summary && heat.summary.totalMatching > 0);
    assert(Array.isArray(heat.buildings) && heat.buildings.some(b => b.name === 'Library' && b.count > 0));
    assert(Array.isArray(heat.points) && heat.points.length === heat.summary.totalMatching);

    const persistedDb = JSON.parse(fs.readFileSync(path.join(tmpDir, 'campuspulse-db.json'), 'utf8'));
    assert.strictEqual(persistedDb.issues[0].id, 'CP-1010');

    console.log('ALL BACKEND & INTEGRATION TESTS PASSED!');
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
