'use strict';

const VALID_LOCATION_TYPES = new Set(['BUILDING', 'GATE']);
const VALID_AVAIL = new Set(['YES', 'NO', 'UNKNOWN', 'NOT_APPLICABLE']);
const VALID_DATA_SOURCES = new Set(['STUDENT_KNOWLEDGE', 'DEMO_PLACEHOLDER']);
const VALID_STEP_FREE = new Set(['YES', 'NO', 'UNKNOWN']);
const VALID_POLICIES = new Set(['NONE', 'AVOID_KNOWN_NO', 'CONFIRMED_ONLY']);

const POLICY_LABELS = {
  NONE: 'Shortest distance, no step-free filtering',
  AVOID_KNOWN_NO: 'Avoid known non-step-free paths',
  CONFIRMED_ONLY: 'Confirmed step-free paths only'
};

const CONFIDENCE_LABELS = {
  CONFIRMED_STEP_FREE: 'Confirmed step-free (all segments verified YES)',
  POSSIBLY_STEP_FREE: 'Possibly step-free (no confirmed obstacles, but some segments unknown)',
  NOT_STEP_FREE: 'Not step-free (at least one segment confirmed NO)'
};

function flagLabel(status) {
  if (status === 'YES') return 'Yes';
  if (status === 'NO') return 'No';
  if (status === 'UNKNOWN') return 'Unknown';
  return 'N/A';
}

function validateCampusData(data) {
  const errors = [];
  if (!data || typeof data !== 'object') {
    errors.push('Campus data is null or invalid.');
    return errors;
  }
  if (!Array.isArray(data.locations)) errors.push('Locations list is missing.');
  if (!Array.isArray(data.paths)) errors.push('Paths list is missing.');
  if (errors.length) return errors;

  const locationIds = new Set();
  data.locations.forEach((loc, i) => {
    const p = `Location[${i}]: `;
    if (!loc || typeof loc.id !== 'string' || !loc.id.trim()) {
      errors.push(`${p}id is null or blank.`);
      return;
    }
    if (locationIds.has(loc.id)) errors.push(`${p}duplicate id '${loc.id}'.`);
    locationIds.add(loc.id);
    if (typeof loc.name !== 'string' || !loc.name.trim()) errors.push(`${p}name is null or blank.`);
    if (!VALID_LOCATION_TYPES.has(loc.type)) errors.push(`${p}invalid type '${loc.type}'.`);
    if (!VALID_DATA_SOURCES.has(loc.dataSource)) errors.push(`${p}invalid dataSource '${loc.dataSource}'.`);
    for (const field of ['rampAvailable', 'stairsAvailable', 'liftAvailable']) {
      if (!VALID_AVAIL.has(loc[field])) {
        errors.push(`${p}${field} is invalid ('${loc[field]}').`);
      } else if (loc.type === 'GATE' && loc[field] !== 'NOT_APPLICABLE') {
        errors.push(`${p}GATE node must use NOT_APPLICABLE for ${field}, got ${loc[field]}.`);
      } else if (loc.type === 'BUILDING' && loc[field] === 'NOT_APPLICABLE') {
        errors.push(`${p}BUILDING node must not use NOT_APPLICABLE for ${field}.`);
      }
    }
  });

  const pathIds = new Set();
  data.paths.forEach((path, i) => {
    const p = `Path[${i}]: `;
    if (!path || typeof path.id !== 'string' || !path.id.trim()) {
      errors.push(`${p}id is null or blank.`);
      return;
    }
    if (pathIds.has(path.id)) errors.push(`${p}duplicate id '${path.id}'.`);
    pathIds.add(path.id);
    if (typeof path.from !== 'string' || !path.from.trim()) errors.push(`${p}from is null or blank.`);
    else if (!locationIds.has(path.from)) errors.push(`${p}from references unknown location '${path.from}'.`);
    if (typeof path.to !== 'string' || !path.to.trim()) errors.push(`${p}to is null or blank.`);
    else if (!locationIds.has(path.to)) errors.push(`${p}to references unknown location '${path.to}'.`);
    if (path.from && path.from === path.to) errors.push(`${p}self-loop (from == to = '${path.from}').`);
    if (typeof path.distanceMeters !== 'number' || !Number.isFinite(path.distanceMeters) || path.distanceMeters <= 0) {
      errors.push(`${p}distanceMeters must be positive, got ${path.distanceMeters}.`);
    }
    if (!VALID_STEP_FREE.has(path.stepFree)) errors.push(`${p}invalid stepFree '${path.stepFree}'.`);
  });

  return errors;
}

function isEdgeEligible(edge, policy) {
  if (policy === 'NONE') return true;
  if (policy === 'AVOID_KNOWN_NO') return edge.stepFree !== 'NO';
  if (policy === 'CONFIRMED_ONLY') return edge.stepFree === 'YES';
  return true;
}

function comparePathIdLists(a, b) {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return a.length - b.length;
}

function computeConfidence(paths) {
  if (!paths.length) return 'CONFIRMED_STEP_FREE';
  if (paths.some(p => p.stepFree === 'NO')) return 'NOT_STEP_FREE';
  if (paths.some(p => p.stepFree === 'UNKNOWN')) return 'POSSIBLY_STEP_FREE';
  return 'CONFIRMED_STEP_FREE';
}

function dijkstra(campusData, startId, destId, policy, ignoreClosures = false) {
  const adj = new Map();
  for (const loc of campusData.locations) adj.set(loc.id, []);
  for (const p of campusData.paths) {
    if (adj.has(p.from)) adj.get(p.from).push(p);
    if (adj.has(p.to)) adj.get(p.to).push(p);
  }

  const dist = new Map();
  const segCount = new Map();
  const pathIdSeq = new Map();
  const prev = new Map();
  const visited = new Set();

  const queue = [{ distance: 0, segments: 0, pathIds: [], nodeId: startId }];
  dist.set(startId, 0);
  segCount.set(startId, 0);
  pathIdSeq.set(startId, []);

  const cmp = (a, b) => {
    if (a.distance !== b.distance) return a.distance - b.distance;
    if (a.segments !== b.segments) return a.segments - b.segments;
    return comparePathIdLists(a.pathIds, b.pathIds);
  };

  while (queue.length) {
    queue.sort(cmp);
    const cur = queue.shift();
    if (visited.has(cur.nodeId)) continue;
    visited.add(cur.nodeId);

    if (cur.nodeId === destId) {
      const locationIds = [];
      const paths = [];
      let c = destId;
      while (c !== startId) {
        locationIds.push(c);
        const entry = prev.get(c);
        if (!entry) return null;
        paths.push(entry.path);
        c = entry.prevNode;
      }
      locationIds.push(startId);
      locationIds.reverse();
      paths.reverse();
      return {
        locationIds,
        paths,
        totalDistance: paths.reduce((sum, p) => sum + p.distanceMeters, 0)
      };
    }

    for (const edge of (adj.get(cur.nodeId) || [])) {
      if (!ignoreClosures && edge.isClosed) continue;
      if (!ignoreClosures && !isEdgeEligible(edge, policy)) continue;
      const nb = edge.from === cur.nodeId ? edge.to : edge.to === cur.nodeId ? edge.from : null;
      if (!nb || visited.has(nb)) continue;

      const nd = cur.distance + edge.distanceMeters;
      const ns = cur.segments + 1;
      const np = [...cur.pathIds, edge.id];

      let better = false;
      if (!dist.has(nb)) {
        better = true;
      } else {
        const ed = dist.get(nb);
        const es = segCount.get(nb);
        const ep = pathIdSeq.get(nb);
        if (nd < ed) better = true;
        else if (nd === ed && (ns < es || (ns === es && comparePathIdLists(np, ep) < 0))) better = true;
      }

      if (better) {
        dist.set(nb, nd);
        segCount.set(nb, ns);
        pathIdSeq.set(nb, np);
        prev.set(nb, { prevNode: cur.nodeId, path: edge });
        queue.push({ distance: nd, segments: ns, pathIds: np, nodeId: nb });
      }
    }
  }
  return null;
}

function buildExplanation(campusData, res, policy, startId, destId, conf, issues = []) {
  const byId = new Map(campusData.locations.map(l => [l.id, l]));
  const startLoc = byId.get(startId);
  const destLoc = byId.get(destId);
  const mins = Math.max(1, Math.round(res.totalDistance / 70));

  const lines = [
    `📍 ROUTE: ${startLoc.name} ➔ ${destLoc.name}`,
    `🎯 Policy: ${POLICY_LABELS[policy]}`,
    ``,
    `📊 Summary: ${Math.round(res.totalDistance)} m total distance · ~${mins} min walk · ${res.paths.length} path segment(s)`,
    `♿ Step-Free Status: ${CONFIDENCE_LABELS[conf]}`,
    ``,
    `🗺️ Step-by-Step Directions:`
  ];

  res.paths.forEach((p, idx) => {
    const fn = byId.get(res.locationIds[idx]).name;
    const tn = byId.get(res.locationIds[idx + 1]).name;
    const sf = p.stepFree === 'YES'
      ? '✓ Step-free paved path'
      : p.stepFree === 'NO'
        ? '✗ Steps / stairs present (NOT step-free)'
        : '⚠ Unverified step-free status';
    lines.push(`  Leg ${idx + 1}: Walk ${Math.round(p.distanceMeters)} m from ${fn} to ${tn}`);
    lines.push(`        [${sf} · Path ID: ${p.id}]`);
  });

  if (conf === 'POSSIBLY_STEP_FREE') {
    const uc = res.paths.filter(p => p.stepFree === 'UNKNOWN').length;
    lines.push(`\n⚠️ Note: ${uc} segment(s) on this route have UNKNOWN accessibility. Surface has not been formally surveyed; exercise caution.`);
  } else if (conf === 'NOT_STEP_FREE') {
    const nc = res.paths.filter(p => p.stepFree === 'NO').length;
    lines.push(`\n⛔ Warning: ${nc} segment(s) contain confirmed steps/curbs. Not suitable for unassisted wheelchair users.`);
  }

  for (const [lid, label] of [[startId, 'Start'], [destId, 'Destination']]) {
    const loc = byId.get(lid);
    if (!loc || loc.type === 'GATE') continue;
    lines.push(`\n🏛️ ${label} building notes (${loc.name}):`);
    lines.push(`  • Entrance ramp: ${flagLabel(loc.rampAvailable)}${loc.rampAvailable === 'YES' ? ' (Ramp available for entry)' : loc.rampAvailable === 'NO' ? ' (Steps required to enter)' : ''}`);
    lines.push(`  • Stairs to floors: ${flagLabel(loc.stairsAvailable)}`);
    lines.push(`  • Lift to floors: ${flagLabel(loc.liftAvailable)}${loc.liftAvailable === 'YES' ? ' (Elevator available for upper floors)' : loc.liftAvailable === 'NO' ? ' (No elevator; stairs only)' : ''}`);
    const alerts = issues.filter(i => i.st !== 'Resolved' && i.b === loc.name && (i.cat === 'Elevator / Accessibility' || i.cat === 'Accessibility'));
    if (alerts.length) {
      lines.push(`  ⚠ Live CampusPulse alert: ${alerts.length} open accessibility/elevator issue(s) (${alerts.map(x => x.id).join(', ')})`);
    }
  }
  return lines.join('\n');
}

function findRoute(campusData, startId, destId, policy = 'AVOID_KNOWN_NO', issues = []) {
  if (!VALID_POLICIES.has(policy)) policy = 'AVOID_KNOWN_NO';
  const byId = new Map(campusData.locations.map(l => [l.id, l]));
  if (!startId || !destId || !byId.has(startId) || !byId.has(destId)) {
    return {
      found: false,
      status: 'INVALID_INPUT',
      policy,
      locationIds: [],
      paths: [],
      totalDistance: 0,
      confidence: 'NOT_STEP_FREE',
      explanation: 'Start and destination location IDs must be valid.'
    };
  }
  if (startId === destId) {
    const name = byId.get(startId).name;
    return {
      found: true,
      status: 'FOUND',
      policy,
      locationIds: [startId],
      paths: [],
      totalDistance: 0,
      confidence: 'CONFIRMED_STEP_FREE',
      explanation: `📍 ROUTE: ${name} ➔ ${name}\n🎯 Policy: ${POLICY_LABELS[policy]}\n\n📊 Summary: 0 m total distance · 0 path segment(s)\nStart and destination are the same location.`
    };
  }
  const res = dijkstra(campusData, startId, destId, policy, false);
  if (res) {
    const confidence = computeConfidence(res.paths);
    return {
      found: true,
      status: 'FOUND',
      policy,
      locationIds: res.locationIds,
      paths: res.paths,
      totalDistance: res.totalDistance,
      confidence,
      explanation: buildExplanation(campusData, res, policy, startId, destId, confidence, issues)
    };
  }

  const startName = byId.get(startId).name;
  const destName = byId.get(destId).name;
  const withNone = dijkstra(campusData, startId, destId, 'NONE', false);
  if (!withNone) {
    const ignoringClosures = dijkstra(campusData, startId, destId, 'NONE', true);
    if (ignoringClosures) {
      return {
        found: false,
        status: 'BLOCKED_BY_CLOSURES',
        policy,
        locationIds: [],
        paths: [],
        totalDistance: 0,
        confidence: 'NOT_STEP_FREE',
        explanation: `No route from '${startName}' to '${destName}' is available. All routes are blocked by path closures.`
      };
    }
    return {
      found: false,
      status: 'NO_CONNECTION',
      policy,
      locationIds: [],
      paths: [],
      totalDistance: 0,
      confidence: 'NOT_STEP_FREE',
      explanation: `'${startName}' and '${destName}' are not connected in the campus graph.`
    };
  }
  return {
    found: false,
    status: 'BLOCKED_BY_ACCESSIBILITY',
    policy,
    locationIds: [],
    paths: [],
    totalDistance: 0,
    confidence: 'NOT_STEP_FREE',
    explanation: `A route exists from '${startName}' to '${destName}', but no route satisfies the '${POLICY_LABELS[policy]}' step-free requirement.`
  };
}

function routesIdentical(a, b) {
  if (!a.found || !b.found || a.paths.length !== b.paths.length) return false;
  return a.paths.every((p, i) => p.id === b.paths[i].id);
}

function generateComparison(shortest, accessible) {
  const lines = ['📋 ROUTE COMPARISON & ADVISORY', '─────────────────────────────────────────────────────────────'];
  if (shortest.found && accessible.found) {
    if (routesIdentical(shortest, accessible)) {
      lines.push('✨ Result: Both the shortest and accessible routes are IDENTICAL.\n');
      lines.push(`• Walking Distance: ${Math.round(shortest.totalDistance)} m across ${shortest.paths.length} segment(s)`);
      lines.push(`• Step-Free Confidence: ${shortest.confidence}\n`);
      lines.push('💡 Decision: The shortest path already meets your selected accessibility policy. You can take the direct route!');
    } else {
      const diff = accessible.totalDistance - shortest.totalDistance;
      const extraMin = Math.round(diff / 70);
      lines.push(`Shortest route: ${Math.round(shortest.totalDistance)} m (${shortest.paths.length} segments)`);
      lines.push(`Accessible route: ${Math.round(accessible.totalDistance)} m (${accessible.paths.length} segments)`);
      if (diff > 0) lines.push(`The accessible route is ${Math.round(diff)} m longer${extraMin > 0 ? ` (~${extraMin} min extra walking)` : ''}.\n`);
      else if (diff < 0) lines.push(`The accessible route is ${Math.round(-diff)} m shorter.\n`);
      else lines.push('Both routes have equal distance but use different segments.\n');
      lines.push(`• Shortest route step-free confidence: ${shortest.confidence}`);
      lines.push(`• Accessible route step-free confidence: ${accessible.confidence}\n`);
      lines.push('💡 Decision: ' + (shortest.confidence === 'NOT_STEP_FREE'
        ? 'The shortest path contains stairs or steps. Wheelchair users, individuals with strollers, or anyone avoiding stairs should follow the Accessible Route detour.'
        : 'The accessible route prioritizes verified paths. Choose the accessible route for maximum comfort and reliability.'));
    }
  } else {
    if (!shortest.found) lines.push(`• Shortest route: ${shortest.status} — ${shortest.explanation}`);
    if (!accessible.found) {
      lines.push(`• Accessible route: ${accessible.status} — ${accessible.explanation}`);
      if (accessible.status === 'BLOCKED_BY_ACCESSIBILITY') {
        lines.push('\n💡 Decision: A physical route exists (shown on the left), but it contains steps or unverified paths. If assistance is available, the shortest path may be navigated with help.');
      } else if (accessible.status === 'BLOCKED_BY_CLOSURES') {
        lines.push('\n💡 Decision: Paths connecting these buildings are currently marked as CLOSED (e.g. maintenance). Check the Path Network tab to inspect closures.');
      }
    }
  }
  return lines.join('\n');
}

module.exports = {
  VALID_STEP_FREE,
  VALID_POLICIES,
  validateCampusData,
  findRoute,
  generateComparison,
  computeConfidence
};
