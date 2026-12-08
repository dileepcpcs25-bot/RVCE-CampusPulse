'use strict';

const H = 36e5;
const D = 24 * H;

const STOP = new Set(
  'the and for with not are was has have this that from near very into its is in on at of to a an my our there here been being'.split(' ')
);

const SYNONYMS = {
  wifi: 'network', 'wi-fi': 'network', internet: 'network', lan: 'network', router: 'network', signal: 'network', hotspot: 'network',
  elevator: 'lift', lifts: 'lift', ramp: 'accessibility', wheelchair: 'accessibility', stairs: 'accessibility', handrail: 'accessibility',
  pipe: 'plumbing', tap: 'plumbing', water: 'plumbing', leak: 'plumbing', leakage: 'plumbing', washroom: 'plumbing', toilet: 'plumbing', drain: 'plumbing',
  wire: 'electrical', socket: 'electrical', switch: 'electrical', power: 'electrical', light: 'electrical', fan: 'electrical', ac: 'electrical', shock: 'electrical', spark: 'electrical',
  projector: 'classroom', mic: 'classroom', microphone: 'classroom', speaker: 'classroom', board: 'classroom', screen: 'classroom',
  desk: 'furniture', chair: 'furniture', bench: 'furniture', table: 'furniture', door: 'furniture', window: 'furniture',
  oscilloscope: 'lab', multimeter: 'lab', apparatus: 'lab', equipment: 'lab', computer: 'lab', pc: 'lab', printer: 'lab',
  dirty: 'cleanliness', trash: 'cleanliness', garbage: 'cleanliness', dust: 'cleanliness', smell: 'cleanliness', clean: 'cleanliness',
  path: 'outdoor', road: 'outdoor', walkway: 'outdoor', street: 'outdoor', streetlight: 'outdoor', parking: 'outdoor', pothole: 'outdoor'
};

const CAT_KEYWORDS = {
  'Wi-Fi / Network': ['wifi', 'wi-fi', 'network', 'internet', 'lan', 'ethernet', 'router', 'hotspot', 'signal', 'disconnect', 'slow connection'],
  'Classroom Equipment': ['projector', 'smartboard', 'microphone', 'mic', 'speaker', 'podium', 'screen', 'hdmi', 'audio', 'chalkboard'],
  'Furniture': ['desk', 'chair', 'bench', 'table', 'broken leg', 'cupboard', 'locker', 'door hinge', 'window latch', 'seat'],
  'Electrical': ['wire', 'socket', 'switch', 'spark', 'shock', 'short circuit', 'power', 'blackout', 'voltage', 'light', 'tube light', 'fan', 'ac', 'air conditioner', 'mcb'],
  'Plumbing': ['pipe', 'leak', 'leakage', 'tap', 'water', 'washroom', 'toilet', 'sink', 'drain', 'clogged', 'flush', 'overflow'],
  'Elevator / Accessibility': ['elevator', 'lift', 'ramp', 'wheelchair', 'step-free', 'stuck between', 'handrail', 'braille', 'tactile'],
  'Cleanliness': ['dirty', 'clean', 'trash', 'garbage', 'spill', 'dust', 'hygiene', 'smell', 'pest', 'sanitation', 'dining'],
  'Lab Equipment': ['oscilloscope', 'multimeter', 'microscope', 'centrifuge', 'burner', 'lab bench', 'soldering', 'workstation', 'pc', 'server', 'instrument'],
  'Hostel Maintenance': ['hostel', 'mess', 'dorm', 'roommate', 'mattress', 'geyser', 'wardrobe', 'balcony'],
  'Library / Study Space': ['library', 'reading hall', 'book', 'study', 'quiet zone', 'reference section'],
  'Safety': ['fire', 'smoke', 'gas leak', 'hazard', 'unsafe', 'injured', 'collapse', 'stray', 'slippery', 'dark corridor', 'security', 'gate'],
  'Parking & Outdoor': ['parking', 'walkway', 'path', 'pavement', 'pothole', 'tree', 'branch', 'drainage', 'footpath', 'cycle stand'],
  'Accessibility': ['accessible', 'disabled', 'mobility', 'curb', 'steep', 'steps blocking', 'pathway blocked']
};

const BLD_ALIASES = [
  ['Main Canteen', ['mingo', 'mingos', 'canteen', 'cafe', 'cafeteria', 'food court', 'dining']],
  ['Library', ['library', 'reading hall', 'rvu library', 'central library']],
  ['Quadrangle (AIML & Biotech)', ['quadrangle', 'aiml', 'biotech', 'mca', 'e&i', 'eie']],
  ['AS and ISE Department', ['aerospace', 'ise', 'applied science']],
  ['Chemical Engineering Department', ['chemical', 'chemistry', 'physics']],
  ['Digital Thinking Hub', ['dth', 'digital thinking']],
  ['Health Centre', ['health', 'medical', 'clinic', 'dispensary', 'doctor']],
  ['CSE Department', ['cse', 'computer science']],
  ['ECE Department', ['ece', 'electronics and communication']],
  ['EEE Department', ['eee', 'electrical']],
  ['Mechanical Department', ['mechanical', 'mech', 'workshop']],
  ['Civil Department', ['civil']],
  ['IEM Department', ['iem', 'industrial engineering', 'auditorium']],
  ['ET Department', ['et dept', 'telecommunication', 'ete']],
  ['Maths Department', ['maths', 'mathematics']],
  ['Admin Block', ['admin', 'placement', 'principal', 'office']],
  ['Cauvery Hostel', ['cauvery', 'mess']],
  ['Krishna Hostel', ['krishna']],
  ['MV Hostel', ['mv hostel', 'sir mv', 'visvesvaraya']],
  ['Chamundi Hostel', ['chamundi']],
  ['DJ Hostel', ['dj hostel', 'diamond jubilee', 'jubli']],
  ['Main Gate', ['main gate', 'mysuru road gate', 'front gate']],
  ['Back Gate', ['back gate', 'rear gate', 'pattanagere gate']]
];

const BLD_DEFAULT_DEPT = {
  'CSE Department': 'cse',
  'ECE Department': 'ece',
  'EEE Department': 'eee',
  'Mechanical Department': 'me',
  'Civil Department': 'cv',
  'Chemical Engineering Department': 'ch',
  'IEM Department': 'iem',
  'ET Department': 'ete',
  'AS and ISE Department': 'ise',
  'Quadrangle (AIML & Biotech)': 'aiml',
  'Maths Department': 'bs'
};

const STAFF_SPECIALTY = {
  'Wi-Fi / Network': ['u2'],
  'Electrical': ['u2'],
  'Plumbing': ['u2'],
  'Elevator / Accessibility': ['u2'],
  'Accessibility': ['u2'],
  'Safety': ['u2'],
  'Parking & Outdoor': ['u2'],
  'Hostel Maintenance': ['u2'],
  'Classroom Equipment': ['u3'],
  'Lab Equipment': ['u3'],
  'Cleanliness': ['u3'],
  'Furniture': ['u3'],
  'Library / Study Space': ['u3'],
  'Other': ['u2', 'u3']
};

const CATW = {
  'Electrical': 3, 'Elevator / Accessibility': 3, 'Accessibility': 3, 'Safety': 3,
  'Plumbing': 2, 'Wi-Fi / Network': 2, 'Lab Equipment': 2
};
const PR = ['Low', 'Medium', 'High', 'Critical'];
const SEV = ['Minor inconvenience', 'Moderate disruption', 'Major disruption', 'Safety hazard'];
const HAZ = /spark|fire|smoke|shock|exposed wire|bare wire|flood|gas leak|trapped|injur|collapse|burning|live wire|short circuit/i;
const CRITICAL_BLDS = new Set(['Health Centre', 'Main Gate', 'Back Gate', 'MV Hostel', 'Cauvery Hostel', 'Krishna Hostel', 'Chamundi Hostel', 'DJ Hostel']);

function tokenize(text) {
  const words = String(text || '').toLowerCase().match(/[a-z0-9-]{3,}/g) || [];
  const out = new Set();
  for (const w of words) {
    if (STOP.has(w)) continue;
    out.add(SYNONYMS[w] || w);
    out.add(w);
  }
  return out;
}

function findDuplicates(form, issues = []) {
  const A = tokenize((form.title || '') + ' ' + (form.desc || ''));
  if (!A.size) return [];
  return issues
    .filter(i => i.st !== 'Resolved')
    .map(i => {
      const B = tokenize((i.title || '') + ' ' + (i.desc || ''));
      let n = 0;
      A.forEach(w => { if (B.has(w)) n++; });
      const jaccard = n / (A.size + B.size - n || 1);
      let score = jaccard;
      const reasons = [Math.round(jaccard * 100) + '% semantic overlap'];
      if (i.b === form.b) { score += 0.25; reasons.push('same building'); }
      if (i.cat === form.cat) { score += 0.15; reasons.push('same category'); }
      if (form.room && i.room && i.room.toLowerCase() === form.room.toLowerCase()) {
        score += 0.12;
        reasons.push('same room');
      }
      if (form.pathId && i.pathId && i.pathId === form.pathId) {
        score += 0.18;
        reasons.push('same walkway');
      }
      return { issue: i, score, jaccard, reasons };
    })
    .filter(x => x.score >= 0.36 && x.jaccard > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

function computePriority(form, issues = [], sla = { Critical: 4, High: 24, Medium: 72, Low: 168 }, votes = 0) {
  let score = CATW[form.cat] || 1;
  const reasons = [`Category “${form.cat || 'Other'}” base +${score}`];
  const sv = Number(form.sev) || 1;
  if (sv > 1) {
    score += sv - 1;
    reasons.push(`Severity “${SEV[sv - 1] || sv}” +${sv - 1}`);
  }
  const aff = Number(form.aff) || 1;
  const ap = aff >= 50 ? 3 : aff >= 20 ? 2 : aff >= 5 ? 1 : 0;
  if (ap) {
    score += ap;
    reasons.push(`${aff} people affected +${ap}`);
  }
  if (CRITICAL_BLDS.has(form.b)) {
    score += 1;
    reasons.push(`Essential facility / hostel (${form.b}) +1`);
  }
  if (votes >= 3) {
    const vb = votes >= 10 ? 2 : 1;
    score += vb;
    reasons.push(`Community voting (${votes} upvotes) +${vb}`);
  }
  const safety = HAZ.test((form.title || '') + ' ' + (form.desc || '')) || sv === 4;
  if (safety) reasons.push('Hazard keywords or safety severity detected: Critical minimum');

  const now = Date.now();
  const rec = issues.filter(
    i => i.b === form.b && i.cat === form.cat && (now - i.created < 60 * D) &&
      (!form.room || (i.room || '').toLowerCase() === form.room.toLowerCase())
  ).length;
  if (rec) {
    score += 1;
    reasons.push(`Recurring: ${rec} similar report(s) here in 60 days +1`);
  }
  const dups = findDuplicates(form, issues);
  if (dups.length) {
    score += 1;
    reasons.push(`${dups.length} similar unresolved report(s) exist +1`);
  }

  let lv = score >= 7 ? 3 : score >= 5 ? 2 : score >= 3 ? 1 : 0;
  if (safety) lv = 3;
  const level = PR[lv];
  return { level, score, safety, slaHours: sla[level] || 72, reasons };
}

function detectIssueAI(input, issues = [], validBuildings = []) {
  const text = ((input.title || '') + ' ' + (input.desc || '')).trim();
  const lower = text.toLowerCase();

  // Category classification (fault categories weighted higher than location-context categories)
  const CONTEXT_CATS = new Set(['Library / Study Space', 'Hostel Maintenance']);
  const catScores = {};
  for (const [cat, kws] of Object.entries(CAT_KEYWORDS)) {
    let s = 0;
    const baseW = CONTEXT_CATS.has(cat) ? 0.8 : 1.5;
    for (const kw of kws) {
      if (lower.includes(kw)) s += kw.includes(' ') ? baseW * 1.5 : baseW;
    }
    if (s > 0) catScores[cat] = s;
  }
  const sortedCats = Object.entries(catScores).sort((a, b) => b[1] - a[1]);
  const detectedCategory = sortedCats.length ? sortedCats[0][0] : (input.cat || 'Other');
  const topScore = sortedCats.length ? sortedCats[0][1] : 0;
  const confidence = Math.min(96, Math.max(45, Math.round(50 + topScore * 12)));

  // Building inference from text
  let detectedBuilding = null;
  for (const [bld, aliases] of BLD_ALIASES) {
    if (validBuildings.length && !validBuildings.includes(bld)) continue;
    if (aliases.some(a => lower.includes(a))) {
      detectedBuilding = bld;
      break;
    }
  }

  // Room / Floor hint extraction
  let detectedRoom = null;
  const roomMatch = text.match(/\b(?:room|lab|hall|lift|floor)\s*[-#:]?\s*([a-z0-9]+)/i);
  if (roomMatch) detectedRoom = roomMatch[0].trim();

  let detectedFloor = null;
  const flMatch = lower.match(/\b(?:(\d)(?:st|nd|rd|th)?\s*floor|floor\s*(\d))\b/);
  if (flMatch) detectedFloor = Number(flMatch[1] || flMatch[2]);
  else if (/\bground\s*floor\b/.test(lower)) detectedFloor = 0;

  const safetyHazard = HAZ.test(text);
  const suggestedSeverity = safetyHazard ? 4
    : /\b(blocked|down|dead|broken|stuck|flooded|no power|cannot|outage)\b/.test(lower) ? 3
      : /\b(flicker|weak|slow|intermittent|leaking|dirty)\b/.test(lower) ? 2 : 1;

  const signals = [];
  if (sortedCats.length) signals.push(`Category '${detectedCategory}' matched keywords (${confidence}% confidence)`);
  if (detectedBuilding) signals.push(`Location mention mapped to '${detectedBuilding}'`);
  if (detectedRoom) signals.push(`Room/spot extracted: '${detectedRoom}'`);
  if (detectedFloor !== null) signals.push(`Floor extracted: ${detectedFloor}`);
  if (safetyHazard) signals.push('Safety hazard trigger words detected');
  if (!signals.length) signals.push('Type more details (e.g. room, symptom, equipment) for higher AI detection confidence.');

  return {
    category: detectedCategory,
    confidence,
    building: detectedBuilding,
    room: detectedRoom,
    floor: detectedFloor,
    severity: suggestedSeverity,
    safetyHazard,
    signals
  };
}

function routeDepartmentAndStaff(issue, users = [], depts = [], existingIssues = []) {
  const deptId = issue.dept || BLD_DEFAULT_DEPT[issue.b] || '';
  const deptObj = depts.find(d => d.id === deptId);
  const candidateIds = STAFF_SPECIALTY[issue.cat] || ['u2', 'u3'];
  const activeStaff = users.filter(u => u.role === 'staff' && !u.off);

  // Pick matching specialty staff with lowest open workload
  let pool = activeStaff.filter(u => candidateIds.includes(u.id));
  if (!pool.length) pool = activeStaff;

  let chosen = null;
  if (pool.length) {
    const loadMap = new Map();
    for (const u of pool) {
      loadMap.set(u.id, existingIssues.filter(i => i.st !== 'Resolved' && i.asg === u.id).length);
    }
    pool.sort((a, b) => (loadMap.get(a.id) - loadMap.get(b.id)) || a.id.localeCompare(b.id));
    chosen = pool[0];
  }

  return {
    deptId,
    deptName: deptObj ? deptObj.name : '',
    assignedStaffId: chosen ? chosen.id : null,
    assignedStaffName: chosen ? chosen.name : null,
    reason: chosen
      ? `Auto-routed '${issue.cat}'${deptObj ? ` (${deptObj.abbr})` : ''} to ${chosen.name} (lowest active workload in specialty)`
      : 'Queued for admin assignment'
  };
}

function computePredictiveMaintenance(issues = [], campusData = { locations: [], paths: [] }) {
  const now = Date.now();
  const groups = new Map();

  for (const i of issues) {
    const key = `${i.b}|${i.cat}`;
    if (!groups.has(key)) groups.set(key, { b: i.b, cat: i.cat, items: [], rooms: new Set() });
    const g = groups.get(key);
    g.items.push(i);
    if (i.room) g.rooms.add(i.room);
  }

  const predictions = [];
  for (const g of groups.values()) {
    const sorted = [...g.items].sort((a, b) => a.created - b.created);
    const total = sorted.length;
    const recent30 = sorted.filter(i => now - i.created <= 30 * D).length;
    const openCount = sorted.filter(i => i.st !== 'Resolved').length;
    const reopenedCount = sorted.reduce((s, i) => s + (i.rc || 0), 0);
    const highCritCount = sorted.filter(i => i.pri === 'High' || i.pri === 'Critical').length;

    let avgIntervalDays = null;
    if (sorted.length >= 2) {
      const span = sorted[sorted.length - 1].created - sorted[0].created;
      avgIntervalDays = Math.max(1, Math.round(span / (sorted.length - 1) / D));
    }

    const rawScore = Math.min(
      98,
      Math.round(
        recent30 * 24 +
        openCount * 16 +
        reopenedCount * 14 +
        highCritCount * 10 +
        (total >= 2 ? 12 : 0)
      )
    );
    const riskLevel = rawScore >= 75 ? 'Critical Risk' : rawScore >= 50 ? 'High Risk' : rawScore >= 30 ? 'Watch' : 'Low Risk';
    const nextWindow = openCount > 0 && rawScore >= 60
      ? 'Active / Imminent'
      : avgIntervalDays
        ? `~${avgIntervalDays} day cycle`
        : 'Monitor (single occurrence)';

    const action = g.cat === 'Wi-Fi / Network'
      ? `Audit AP firmware & switch load in ${g.b}`
      : g.cat === 'Electrical'
        ? `Schedule thermal & wiring safety inspection in ${g.b}`
        : g.cat === 'Elevator / Accessibility' || g.cat === 'Accessibility'
          ? `Perform preventive lift & ramp calibration at ${g.b}`
          : g.cat === 'Plumbing'
            ? `Inspect pipe joints & pressure valves in ${g.b}`
            : `Schedule preventive maintenance check for ${g.cat} at ${g.b}`;

    predictions.push({
      building: g.b,
      category: g.cat,
      rooms: [...g.rooms],
      totalReports: total,
      recent30Days: recent30,
      openCount,
      reopenedCount,
      riskScore: rawScore,
      riskLevel,
      avgIntervalDays,
      nextWindow,
      recommendedAction: action
    });
  }

  predictions.sort((a, b) => b.riskScore - a.riskScore || b.totalReports - a.totalReports);

  // Walkway risk indicators
  const pathRisks = (campusData.paths || []).map(p => {
    const linked = issues.filter(i => i.pathId === p.id);
    const open = linked.filter(i => i.st !== 'Resolved').length;
    const score = Math.min(95, open * 30 + (p.stepFree === 'NO' ? 20 : 0) + (p.isClosed ? 35 : 0));
    return { pathId: p.id, from: p.from, to: p.to, isClosed: p.isClosed, stepFree: p.stepFree, openIssues: open, riskScore: score };
  }).filter(x => x.riskScore >= 30).sort((a, b) => b.riskScore - a.riskScore);

  return {
    generatedAt: now,
    summary: {
      highRiskHotspots: predictions.filter(p => p.riskScore >= 50).length,
      watchSpots: predictions.filter(p => p.riskScore >= 30 && p.riskScore < 50).length,
      walkwaysAtRisk: pathRisks.length
    },
    predictions,
    pathRisks
  };
}

/**
 * Computes weighted campus problem heatmap data across buildings and coordinates.
 */
function computeHeatmap(issues, campusData, opts = {}, posMap = {}) {
  const now = Date.now();
  const WT = { Low: 1, Medium: 2, High: 4, Critical: 8 };
  const cutoff = opts.days ? now - Number(opts.days) * D : 0;
  const locs = (campusData && campusData.locations) || [];
  const paths = (campusData && campusData.paths) || [];
  const byName = new Map(locs.map(l => [l.name, l]));
  const byId = new Map(locs.map(l => [l.id, l]));
  const byPath = new Map(paths.map(p => [p.id, p]));
  const coordFor = l => {
    if (!l) return null;
    if (l.lat != null && l.lng != null) return { lat: l.lat, lng: l.lng };
    const p = posMap && posMap[l.name];
    return p && p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null;
  };

  const filtered = (issues || []).filter(i =>
    (!opts.cat || i.cat === opts.cat) &&
    (!cutoff || i.created >= cutoff) &&
    (!opts.st ? i.st !== 'Resolved' : i.st === opts.st)
  );

  const buildings = locs
    .filter(l => l.dataSource !== 'DEMO_PLACEHOLDER')
    .map(l => {
      const list = filtered.filter(i => i.b === l.name);
      const weight = list.reduce((s, i) => s + (WT[i.pri] || 1), 0);
      const criticalCount = list.filter(i => i.pri === 'Critical').length;
      const highCount = list.filter(i => i.pri === 'High').length;
      const level = criticalCount || weight >= 16 ? 'Critical' : weight >= 8 ? 'High' : weight >= 4 ? 'Watch' : 'Normal';
      const color = level === 'Critical' ? '#dc2626' : level === 'High' ? '#f97316' : level === 'Watch' ? '#eab308' : '#16a34a';
      const c = coordFor(l);
      return {
        id: l.id,
        name: l.name,
        type: l.type,
        lat: c ? c.lat : null,
        lng: c ? c.lng : null,
        count: list.length,
        weight,
        criticalCount,
        highCount,
        level,
        color
      };
    })
    .sort((a, b) => b.weight - a.weight || b.count - a.count);

  const points = filtered.map(i => {
    let pt = i.pin || null;
    if (!pt && i.pathId && byPath.has(i.pathId)) {
      const p = byPath.get(i.pathId);
      const a = coordFor(byId.get(p.from)), b = coordFor(byId.get(p.to));
      if (a && b) pt = { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 };
    }
    if (!pt && byName.has(i.b)) pt = coordFor(byName.get(i.b));
    return pt ? { id: i.id, b: i.b, cat: i.cat, pri: i.pri, lat: pt.lat, lng: pt.lng, weight: WT[i.pri] || 1 } : null;
  }).filter(Boolean);

  return {
    generatedAt: now,
    summary: {
      totalMatching: filtered.length,
      activeBuildings: buildings.filter(b => b.count > 0).length,
      criticalHotspots: buildings.filter(b => b.level === 'Critical').length,
      topHotspot: buildings[0] && buildings[0].count > 0 ? buildings[0].name : null
    },
    buildings,
    points
  };
}

module.exports = {
  tokenize,
  findDuplicates,
  computePriority,
  detectIssueAI,
  routeDepartmentAndStaff,
  computePredictiveMaintenance,
  computeHeatmap
};
