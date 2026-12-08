'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { URL } = require('url');
const routeEngine = require('./lib/route-engine');
const { RVCE_GEO_COORDS } = require('./lib/rvce-geo');
const aiEngine = require('./lib/ai-engine');

const H = 36e5;
const CATS = [
  'Wi-Fi / Network', 'Classroom Equipment', 'Furniture', 'Electrical',
  'Plumbing', 'Elevator / Accessibility', 'Cleanliness', 'Lab Equipment',
  'Hostel Maintenance', 'Library / Study Space', 'Safety', 'Parking & Outdoor',
  'Accessibility', 'Other'
];
const HOSTELS = ['Krishna Hostel', 'Cauvery Hostel', 'MV Hostel', 'Chamundi Hostel', 'DJ Hostel'];
const DEPTS = [
  ['ae', 'Aerospace Engineering', 'AE'], ['aiml', 'Artificial Intelligence and Machine Learning', 'AIML'],
  ['bt', 'Biotechnology', 'BT'], ['ch', 'Chemical Engineering', 'CH'], ['cv', 'Civil Engineering', 'CV'],
  ['cse', 'Computer Science and Engineering', 'CSE'], ['eee', 'Electrical and Electronics Engineering', 'EEE'],
  ['ece', 'Electronics and Communication Engineering', 'ECE'], ['eie', 'Electronics and Instrumentation Engineering', 'EIE'],
  ['ete', 'Electronics and Telecommunication Engineering', 'ETE'], ['iem', 'Industrial Engineering and Management', 'IEM'],
  ['ise', 'Information Science and Engineering', 'ISE'], ['me', 'Mechanical Engineering', 'ME'],
  ['mca', 'Master of Computer Applications', 'MCA'], ['bs', 'Basic Sciences', 'BS']
];
const DEFAULT_ROOMS = {
  'Library|0': ['Lift B', 'Entrance Lobby', 'Issue Counter'],
  'Library|2': ['Reading Hall', 'Reference Section'],
  'CSE Department|1': ['CSE Lab 1', 'Seminar Hall'],
  'CSE Department|3': ['Room 305', 'Project Lab'],
  'Chemical Engineering Department|1': ['Lab 12', 'Physics Lab'],
  'ECE Department|1': ['Lab 12', 'Analog Lab'],
  'Quadrangle (AIML & Biotech)|1': ['AIML Lab', 'Biotech Lab', 'E&I Lab', 'MCA Lab'],
  'IEM Department|0': ['IEM Auditorium'],
  'Main Canteen|0': ['Mingos Cafe', 'Dining Hall'],
  'Cauvery Hostel|0': ['Campus Mess', 'Ground Corridor'],
  'MV Hostel|0': ['Ground Washroom', 'Common Room'],
  'Admin Block|3': ['Room 305', 'Dean Office']
};

function hp(p) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  const t = 'rvce-cp|' + p;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

function getLanUrls(port) {
  const urls = [`http://127.0.0.1:${port}`];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const iface of (list || [])) {
      if (iface.family === 'IPv4' && !iface.internal) {
        urls.push(`http://${iface.address}:${port}`);
      }
    }
  }
  return urls;
}

function layoutToLatLng(loc) {
  if (RVCE_GEO_COORDS[loc.id]) {
    return { lat: RVCE_GEO_COORDS[loc.id].lat, lng: RVCE_GEO_COORDS[loc.id].lng, ver: false };
  }
  const center = { lat: 12.9234, lng: 77.5005 };
  return {
    lat: +(center.lat + (300 - loc.layoutY) * 0.0000055).toFixed(6),
    lng: +(center.lng + (loc.layoutX - 470) * 0.0000055).toFixed(6),
    ver: false
  };
}

function defaultPositions(campusData) {
  const pos = {};
  for (const l of campusData.locations) {
    if (l.dataSource !== 'DEMO_PLACEHOLDER') pos[l.name] = layoutToLatLng(l);
  }
  return pos;
}

function seedDb(campusData) {
  const now = Date.now();
  const t = h => now - h * H;
  const ev = (type, user, text, ts, img = null) => ({ type, user, text, ts, img });
  const mk = (n, title, desc, cat, b, fl, room, pri, aff, st, age, by, asg, dept = '') => {
    const i = {
      id: 'CP-' + n, title, desc, cat, b, fl, room, pri, aff, st, by, asg: asg || null,
      dept, pathId: '', created: t(age), up: [], fol: [by], rel: [], imgs: [], anon: false,
      pin: null, resolvedAt: null, tl: [ev('reported', by, 'Issue reported', t(age))]
    };
    if (asg) i.tl.push(ev('assigned', 'u4', 'Auto-routed to ' + (asg === 'u2' ? 'Ravi Kumar' : 'Meena Iyer'), t(age - 1)));
    if (st === 'In Progress') i.tl.push(ev('progress', asg, 'Work started', t(Math.max(age - 3, 0))));
    if (st === 'Resolved') {
      i.resolvedAt = t(age - 30);
      i.tl.push(ev('resolved', asg, 'Resolved: replaced faulty part and tested', i.resolvedAt));
    }
    return i;
  };
  const realBld = campusData.locations.filter(l => l.dataSource !== 'DEMO_PLACEHOLDER').map(l => l.name);
  return {
    v: 5,
    users: [
      { id: 'u1', name: 'Asha Verma', email: 'student@rvce.edu.in', ph: hp('student123'), role: 'student' },
      { id: 'uf1', name: 'Demo Faculty', email: 'faculty@rvce.edu.in', ph: hp('faculty123'), role: 'faculty', dept: 'cse' },
      { id: 'u2', name: 'Ravi Kumar', email: 'staff@rvce.edu.in', ph: hp('staff123'), role: 'staff' },
      { id: 'u3', name: 'Meena Iyer', email: 'meena@rvce.edu.in', ph: hp('staff123'), role: 'staff' },
      { id: 'u4', name: 'Dr. Nair', email: 'admin@rvce.edu.in', ph: hp('admin123'), role: 'admin' }
    ],
    issues: [
      mk(1001, 'Wi-Fi down on 2nd floor', 'Wifi not connecting in the reading hall, many students cannot access the network', 'Wi-Fi / Network', 'Library', 2, 'Reading Hall', 'High', 60, 'In Progress', 30, 'u1', 'u2'),
      mk(1002, 'Projector flickers during class', 'Projector in room 305 flickers and turns off every few minutes', 'Classroom Equipment', 'CSE Department', 3, 'Room 305', 'Medium', 40, 'Assigned', 20, 'u1', 'u3', 'cse'),
      mk(1003, 'Exposed wire near socket', 'Exposed wire sparking near the power socket in lab 12, risk of shock', 'Electrical', 'Chemical Engineering Department', 1, 'Lab 12', 'Critical', 25, 'Reported', 2, 'u1', null, 'ch'),
      mk(1004, 'Water leakage in washroom', 'Pipe leaking in ground floor washroom, water on floor', 'Plumbing', 'MV Hostel', 0, 'Ground washroom', 'High', 30, 'Assigned', 50, 'u1', 'u2'),
      mk(1005, 'Broken desks', 'Three desks have broken legs in classroom 305', 'Furniture', 'Admin Block', 3, 'Room 305', 'Low', 10, 'Reported', 100, 'u1'),
      mk(1006, 'Elevator stuck between floors', 'Lift B stops between floors intermittently', 'Elevator / Accessibility', 'Library', 0, 'Lift B', 'High', 50, 'Resolved', 200, 'u1', 'u2'),
      mk(1007, 'Weak wifi signal', 'Wifi signal very weak in reading hall, keeps dropping', 'Wi-Fi / Network', 'Library', 2, 'Reading Hall', 'Medium', 15, 'Reported', 8, 'u1'),
      mk(1008, 'Dirty tables in dining hall', 'Tables not cleaned after lunch', 'Cleanliness', 'Main Canteen', 0, 'Dining Hall', 'Low', 20, 'Resolved', 120, 'u1', 'u3'),
      mk(1009, 'Oscilloscope not powering on', 'Oscilloscope on bench 4 is dead, practical session blocked', 'Lab Equipment', 'ECE Department', 1, 'Lab 12', 'Medium', 20, 'In Progress', 70, 'u1', 'u3', 'ece')
    ],
    notes: [],
    seq: 1010,
    sla: { Critical: 4, High: 24, Medium: 72, Low: 168 },
    cats: [...CATS],
    bld: realBld,
    hl: [...HOSTELS],
    depts: DEPTS.map(([id, name, abbr]) => ({ id, name, abbr, on: true })),
    rooms: JSON.parse(JSON.stringify(DEFAULT_ROOMS)),
    ver: {},
    pos: defaultPositions(campusData),
    map: { c: { lat: 12.9234, lng: 77.5005 }, r: 500, gkey: '' }
  };
}

function safeWriteJson(targetPath, data) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = targetPath + '.tmp';
  const bakPath = targetPath + '.bak';
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  if (fs.existsSync(targetPath)) {
    fs.copyFileSync(targetPath, bakPath);
  }
  fs.renameSync(tmpPath, targetPath);
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function createAppServer(options = {}) {
  const rootDir = options.rootDir || __dirname;
  const dataDir = options.dataDir || path.join(rootDir, 'data');
  const campusDataPath = path.join(dataDir, 'campus-data.json');
  const defaultCampusPath = options.defaultCampusPath || path.join(rootDir, 'data', 'campus-data.default.json');
  const dbPath = path.join(dataDir, 'campuspulse-db.json');

  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(campusDataPath)) {
    if (fs.existsSync(defaultCampusPath)) {
      fs.copyFileSync(defaultCampusPath, campusDataPath);
    } else {
      throw new Error('Missing campus-data.default.json at ' + defaultCampusPath);
    }
  }

  let campusData = JSON.parse(fs.readFileSync(campusDataPath, 'utf8'));
  const initialErrors = routeEngine.validateCampusData(campusData);
  if (initialErrors.length) {
    throw new Error('Invalid campus-data.json: ' + initialErrors.join('; '));
  }

  let db;
  if (fs.existsSync(dbPath)) {
    db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    if ((db.v || 0) < 5) {
      db.pos = db.pos || {};
      for (const l of campusData.locations) {
        if (l.dataSource !== 'DEMO_PLACEHOLDER' && (!db.pos[l.name] || !db.pos[l.name].ver)) {
          db.pos[l.name] = layoutToLatLng(l);
        }
      }
      db.map = { c: { lat: 12.9234, lng: 77.5005 }, r: 500, gkey: (db.map && db.map.gkey) || '' };
      db.v = 5;
      safeWriteJson(dbPath, db);
    }
  } else {
    db = seedDb(campusData);
    safeWriteJson(dbPath, db);
  }

  // Real-time SSE clients for multi-user collaboration
  const sseClients = new Set();
  function broadcast(event, data = {}) {
    const msg = `event: ${event}\ndata: ${JSON.stringify({ ts: Date.now(), activeUsers: sseClients.size, ...data })}\n\n`;
    for (const res of sseClients) {
      try { res.write(msg); } catch { sseClients.delete(res); }
    }
  }

  const notify = (uid, text, iid, actorId) => {
    if (uid && uid !== actorId) {
      db.notes.unshift({
        id: Math.random().toString(36).slice(2, 9),
        uid, text, iid, ts: Date.now(), read: false
      });
    }
  };
  const logTimeline = (issue, type, userId, text, img = null, extra = null) => {
    issue.tl.push({ type, user: userId, text, ts: Date.now(), img, ...(extra ? { extra } : {}) });
  };

  const saveCampusData = next => {
    const errors = routeEngine.validateCampusData(next);
    if (errors.length) return errors;
    safeWriteJson(campusDataPath, next);
    campusData = next;
    return [];
  };

  const saveDb = () => safeWriteJson(dbPath, db);

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost');
    const pathname = u.pathname;

    try {
      // Static web files
      if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html' || pathname === '/RVCE-CampusPulse.html')) {
        const htmlPath = path.join(rootDir, 'index.html');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(htmlPath).pipe(res);
        return;
      }
      if (req.method === 'GET' && pathname === '/data/campus-data.json') {
        return sendJson(res, 200, campusData);
      }

      // Real-time SSE stream for multi-user sync
      if (req.method === 'GET' && pathname === '/api/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive'
        });
        sseClients.add(res);
        res.write(`event: connected\ndata: ${JSON.stringify({ activeUsers: sseClients.size })}\n\n`);
        broadcast('presence', { activeUsers: sseClients.size });
        const hb = setInterval(() => {
          try { res.write(': ping\n\n'); } catch {}
        }, 25000);
        req.on('close', () => {
          clearInterval(hb);
          sseClients.delete(res);
          broadcast('presence', { activeUsers: sseClients.size });
        });
        return;
      }

      // Health & Bootstrap
      if (req.method === 'GET' && pathname === '/api/health') {
        const addr = server.address();
        const port = addr && typeof addr === 'object' ? addr.port : 3000;
        return sendJson(res, 200, {
          ok: true,
          service: 'RVCE CampusPulse + Accessible Route Adviser Backend',
          activeUsers: sseClients.size,
          lanUrls: getLanUrls(port),
          locations: campusData.locations.length,
          paths: campusData.paths.length,
          issues: db.issues.length,
          storage: { campusDataPath, dbPath }
        });
      }
      if (req.method === 'GET' && pathname === '/api/bootstrap') {
        return sendJson(res, 200, { db, campusData, activeUsers: sseClients.size });
      }
      if (req.method === 'GET' && pathname === '/api/campus-data') {
        return sendJson(res, 200, campusData);
      }

      // Auth
      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const pw = String(body.password || '');
        const portal = String(body.portal || '');
        const found = db.users.find(x => x.email === email && x.ph === hp(pw));
        if (!found) return sendJson(res, 401, { error: 'Incorrect email or password.' });
        if (found.off) return sendJson(res, 403, { error: 'This account is disabled. Contact the administrator.' });
        if (portal && found.role !== portal) return sendJson(res, 403, { error: `This account is not a ${portal} account.` });
        return sendJson(res, 200, { user: found });
      }
      if (req.method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const pw = String(body.password || '');
        if (name.length < 2) return sendJson(res, 400, { error: 'Enter your full name.' });
        if (!/^\S+@\S+\.\S+$/.test(email)) return sendJson(res, 400, { error: 'Enter a valid email address.' });
        if (pw.length < 6) return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
        if (db.users.some(x => x.email === email)) return sendJson(res, 409, { error: 'That email is already registered.' });
        const user = { id: 'u' + Math.random().toString(36).slice(2, 9), name, email, ph: hp(pw), role: 'student' };
        db.users.push(user);
        saveDb();
        broadcast('sync', { reason: 'user-registered' });
        return sendJson(res, 201, { user });
      }

      // AI Issue Detection, Duplicate Detection, Smart Priority & Department Routing
      if (req.method === 'POST' && pathname === '/api/ai/analyze') {
        const body = await readJsonBody(req);
        const detection = aiEngine.detectIssueAI(body, db.issues, db.bld);
        const formWithDetected = {
          ...body,
          cat: body.cat || detection.category,
          b: body.b || detection.building || db.bld[0],
          sev: body.sev || detection.severity
        };
        const duplicates = aiEngine.findDuplicates(formWithDetected, db.issues);
        const priority = aiEngine.computePriority(formWithDetected, db.issues, db.sla, 0);
        const routing = aiEngine.routeDepartmentAndStaff(formWithDetected, db.users, db.depts, db.issues);
        return sendJson(res, 200, { detection, duplicates, priority, routing });
      }

      // Predictive Maintenance Analytics
      if (req.method === 'GET' && pathname === '/api/analytics/predictive') {
        return sendJson(res, 200, aiEngine.computePredictiveMaintenance(db.issues, campusData));
      }

      // Campus Problem Heatmap Analytics
      if (req.method === 'GET' && pathname === '/api/analytics/heatmap') {
        return sendJson(res, 200, aiEngine.computeHeatmap(db.issues, campusData, {
          cat: u.searchParams.get('cat') || '',
          days: u.searchParams.get('days') || '',
          st: u.searchParams.get('st') || ''
        }, db.pos));
      }

      // Route Adviser API
      if (req.method === 'POST' && pathname === '/api/routes/compare') {
        const body = await readJsonBody(req);
        const startId = String(body.startId || '');
        const destId = String(body.destId || '');
        const policy = String(body.policy || 'AVOID_KNOWN_NO');
        const shortest = routeEngine.findRoute(campusData, startId, destId, 'NONE', db.issues);
        const accessible = routeEngine.findRoute(campusData, startId, destId, policy, db.issues);
        const comparison = routeEngine.generateComparison(shortest, accessible);
        return sendJson(res, 200, { shortest, accessible, comparison });
      }

      // Path Network Management (validated + .bak + atomic save)
      if (req.method === 'PATCH' && pathname.startsWith('/api/paths/')) {
        const id = decodeURIComponent(pathname.slice('/api/paths/'.length));
        const body = await readJsonBody(req);
        const copy = JSON.parse(JSON.stringify(campusData));
        const p = copy.paths.find(x => x.id === id);
        if (!p) return sendJson(res, 404, { error: `Unknown path '${id}'.` });
        if (body.distanceMeters !== undefined) p.distanceMeters = Number(body.distanceMeters);
        if (body.stepFree !== undefined) p.stepFree = String(body.stepFree);
        if (body.isClosed !== undefined) p.isClosed = Boolean(body.isClosed);
        const errs = saveCampusData(copy);
        if (errs.length) return sendJson(res, 400, { error: errs.join('; ') });
        broadcast('sync', { reason: 'path-updated', pathId: id });
        return sendJson(res, 200, { path: p, campusData });
      }
      if (req.method === 'POST' && pathname === '/api/paths') {
        const body = await readJsonBody(req);
        const copy = JSON.parse(JSON.stringify(campusData));
        const newPath = {
          id: String(body.id || '').trim(),
          from: String(body.from || '').trim(),
          to: String(body.to || '').trim(),
          distanceMeters: Number(body.distanceMeters),
          isClosed: Boolean(body.isClosed),
          stepFree: String(body.stepFree || 'UNKNOWN')
        };
        copy.paths.push(newPath);
        const errs = saveCampusData(copy);
        if (errs.length) return sendJson(res, 400, { error: errs.join('; ') });
        broadcast('sync', { reason: 'path-added', pathId: newPath.id });
        return sendJson(res, 201, { path: newPath, campusData });
      }
      if (req.method === 'POST' && pathname === '/api/campus-data/reset') {
        const def = JSON.parse(fs.readFileSync(defaultCampusPath, 'utf8'));
        const errs = saveCampusData(def);
        if (errs.length) return sendJson(res, 500, { error: errs.join('; ') });
        broadcast('sync', { reason: 'campus-reset' });
        return sendJson(res, 200, { campusData });
      }

      // Location metadata & map pin updates
      if (req.method === 'PATCH' && pathname.startsWith('/api/locations/')) {
        const id = decodeURIComponent(pathname.slice('/api/locations/'.length));
        const body = await readJsonBody(req);
        const copy = JSON.parse(JSON.stringify(campusData));
        const loc = copy.locations.find(l => l.id === id);
        if (!loc) return sendJson(res, 404, { error: `Unknown location '${id}'.` });
        if (body.verified !== undefined) {
          loc.verified = Boolean(body.verified);
          if (loc.verified) db.ver[loc.name] = true;
          else delete db.ver[loc.name];
        }
        if (body.rampAvailable !== undefined) loc.rampAvailable = body.rampAvailable;
        if (body.stairsAvailable !== undefined) loc.stairsAvailable = body.stairsAvailable;
        if (body.liftAvailable !== undefined) loc.liftAvailable = body.liftAvailable;
        if (body.description !== undefined) loc.description = String(body.description);
        const errs = saveCampusData(copy);
        if (errs.length) return sendJson(res, 400, { error: errs.join('; ') });
        if (typeof body.lat === 'number' && typeof body.lng === 'number') {
          db.pos[loc.name] = { lat: body.lat, lng: body.lng, ver: Boolean(body.posVerified) };
        }
        saveDb();
        broadcast('sync', { reason: 'location-updated', locationId: id });
        return sendJson(res, 200, { location: loc, pos: db.pos[loc.name], campusData });
      }

      // Issues CRUD & Atomic Multi-User Operations
      if (req.method === 'GET' && pathname === '/api/issues') {
        return sendJson(res, 200, { issues: db.issues });
      }
      if (req.method === 'POST' && pathname === '/api/issues') {
        const body = await readJsonBody(req);
        if (!body || !body.title || body.title.trim().length < 5) {
          return sendJson(res, 400, { error: 'Title needs at least 5 characters.' });
        }
        const routing = aiEngine.routeDepartmentAndStaff(body, db.users, db.depts, db.issues);
        const autoAssign = body.autoRoute !== false && !body.asg && routing.assignedStaffId;
        const issue = {
          ...body,
          id: body.id || ('CP-' + db.seq++),
          dept: body.dept || routing.deptId || '',
          asg: body.asg || (autoAssign ? routing.assignedStaffId : null),
          st: body.st || (autoAssign ? 'Assigned' : 'Reported'),
          routedNote: routing.reason,
          created: body.created || Date.now(),
          up: Array.isArray(body.up) ? body.up : [],
          fol: Array.isArray(body.fol) ? body.fol : [body.by],
          rel: Array.isArray(body.rel) ? body.rel : [],
          imgs: Array.isArray(body.imgs) ? body.imgs : [],
          tl: Array.isArray(body.tl) && body.tl.length ? body.tl : []
        };
        if (!issue.tl.length) {
          logTimeline(issue, 'reported', issue.by, `Issue reported with priority ${issue.pri}`);
        }
        if (autoAssign) {
          logTimeline(issue, 'assigned', 'u4', routing.reason);
          notify(issue.asg, `Auto-routed ${issue.id} (${issue.cat}): ${issue.title}`, issue.id, issue.by);
        }
        if (body.id && /^CP-(\d+)$/.test(body.id)) {
          const n = Number(RegExp.$1);
          if (n >= db.seq) db.seq = n + 1;
        }
        db.issues.unshift(issue);
        db.users.filter(u => u.role === 'admin').forEach(u => notify(u.id, `New ${issue.pri} issue ${issue.id}: ${issue.title}`, issue.id, issue.by));
        if (body.closePath && issue.pathId) {
          const copy = JSON.parse(JSON.stringify(campusData));
          const p = copy.paths.find(x => x.id === issue.pathId);
          if (p) {
            p.isClosed = true;
            saveCampusData(copy);
          }
        }
        saveDb();
        broadcast('sync', { reason: 'issue-created', issueId: issue.id });
        return sendJson(res, 201, { issue, routing, db, campusData });
      }

      // Atomic Community Vote (+1) with auto-priority escalation
      const voteMatch = pathname.match(/^\/api\/issues\/([^/]+)\/vote$/);
      if (req.method === 'POST' && voteMatch) {
        const id = decodeURIComponent(voteMatch[1]);
        const body = await readJsonBody(req);
        const uid = String(body.userId || '');
        const issue = db.issues.find(i => i.id === id);
        if (!issue) return sendJson(res, 404, { error: 'Issue not found.' });
        if (!uid) return sendJson(res, 400, { error: 'userId required.' });
        const idx = issue.up.indexOf(uid);
        if (idx < 0) issue.up.push(uid);
        else issue.up.splice(idx, 1);
        // Smart priority escalation when community votes surge
        const prOrder = ['Low', 'Medium', 'High', 'Critical'];
        if (issue.up.length >= 3 && issue.pri === 'Low') {
          issue.pri = 'Medium';
          logTimeline(issue, 'priority', uid, `Priority auto-escalated Low → Medium (${issue.up.length} community votes)`);
        } else if (issue.up.length >= 5 && prOrder.indexOf(issue.pri) < 2) {
          const old = issue.pri;
          issue.pri = 'High';
          logTimeline(issue, 'priority', uid, `Priority auto-escalated ${old} → High (${issue.up.length} community votes)`);
        }
        saveDb();
        broadcast('sync', { reason: 'issue-voted', issueId: id });
        return sendJson(res, 200, { issue, db });
      }

      // Atomic Follow toggle
      const folMatch = pathname.match(/^\/api\/issues\/([^/]+)\/follow$/);
      if (req.method === 'POST' && folMatch) {
        const id = decodeURIComponent(folMatch[1]);
        const body = await readJsonBody(req);
        const uid = String(body.userId || '');
        const issue = db.issues.find(i => i.id === id);
        if (!issue) return sendJson(res, 404, { error: 'Issue not found.' });
        const idx = issue.fol.indexOf(uid);
        if (idx < 0) issue.fol.push(uid);
        else issue.fol.splice(idx, 1);
        saveDb();
        broadcast('sync', { reason: 'issue-followed', issueId: id });
        return sendJson(res, 200, { issue, db });
      }

      // Atomic Issue Actions (start, note, resolve with proof, confirm, reopen, assign, priority, edit, linkDup)
      const actMatch = pathname.match(/^\/api\/issues\/([^/]+)\/action$/);
      if (req.method === 'POST' && actMatch) {
        const id = decodeURIComponent(actMatch[1]);
        const body = await readJsonBody(req);
        const issue = db.issues.find(i => i.id === id);
        if (!issue) return sendJson(res, 404, { error: 'Issue not found.' });
        const uid = String(body.userId || '');
        const act = String(body.action || '');
        const watchers = [...new Set([issue.by, ...issue.fol])];

        if (act === 'start') {
          issue.st = 'In Progress';
          logTimeline(issue, 'progress', uid, 'Work started');
          watchers.forEach(w => notify(w, `${issue.id} is now In Progress`, issue.id, uid));
        } else if (act === 'note') {
          logTimeline(issue, 'note', uid, body.note, body.img || null);
        } else if (act === 'resolve') {
          issue.st = 'Resolved';
          issue.resolvedAt = Date.now();
          issue.proof = {
            notes: body.note,
            img: body.img || null,
            verifiedWorking: Boolean(body.verifiedWorking),
            rootCause: body.rootCause || '',
            by: uid,
            ts: issue.resolvedAt
          };
          const rootSuffix = body.rootCause ? ` [Root cause: ${body.rootCause}]` : '';
          logTimeline(issue, 'resolved', uid, `Resolved: ${body.note}${rootSuffix}`, body.img || null);
          watchers.forEach(w => notify(w, `${issue.id} is now Resolved (proof attached)`, issue.id, uid));
        } else if (act === 'confirm') {
          issue.confirmed = true;
          issue.rating = Number(body.rating) || 5;
          logTimeline(issue, 'confirmed', uid, `Reporter confirmed the fix (${issue.rating}/5)${body.comment ? ': ' + body.comment : ''}`);
          notify(issue.asg, `${issue.id} fix confirmed (${issue.rating}/5)`, issue.id, uid);
        } else if (act === 'reopen') {
          issue.confirmed = false;
          issue.rc = (issue.rc || 0) + 1;
          issue.resolvedAt = null;
          issue.st = 'Reopened';
          logTimeline(issue, 'reopened', uid, `Reopened: ${body.note}`, body.img || null);
          notify(issue.asg, `${issue.id} was reopened`, issue.id, uid);
          db.users.filter(u => u.role === 'admin').forEach(u => notify(u.id, `${issue.id} was reopened`, issue.id, uid));
          watchers.forEach(w => notify(w, `${issue.id} is now Reopened`, issue.id, uid));
        } else if (act === 'assign') {
          const staffUser = db.users.find(u => u.id === body.assigneeId);
          if (!staffUser) return sendJson(res, 400, { error: 'Assignee not found.' });
          issue.asg = staffUser.id;
          if (issue.st === 'Reported') issue.st = 'Assigned';
          logTimeline(issue, 'assigned', uid, 'Assigned to ' + staffUser.name);
          notify(staffUser.id, `You were assigned ${issue.id}: ${issue.title}`, issue.id, uid);
          notify(issue.by, `${issue.id} was assigned to ${staffUser.name}`, issue.id, uid);
        } else if (act === 'priority') {
          if (body.priority && body.priority !== issue.pri) {
            logTimeline(issue, 'priority', uid, `Priority changed ${issue.pri} → ${body.priority}`);
            issue.pri = body.priority;
          }
        } else if (act === 'edit') {
          issue.title = body.title;
          issue.desc = body.desc;
        } else if (act === 'linkDup') {
          const primary = db.issues.find(x => x.id === String(body.primaryId || '').toUpperCase());
          if (!primary || primary.id === issue.id) return sendJson(res, 404, { error: 'Primary issue not found.' });
          if (!issue.rel.includes(primary.id)) issue.rel.push(primary.id);
          if (!primary.rel.includes(issue.id)) primary.rel.push(issue.id);
          logTimeline(issue, 'note', uid, 'Linked as duplicate of ' + primary.id);
          logTimeline(primary, 'note', uid, issue.id + ' linked as a duplicate');
        } else {
          return sendJson(res, 400, { error: 'Unknown action: ' + act });
        }

        saveDb();
        broadcast('sync', { reason: 'issue-action', issueId: id, action: act });
        return sendJson(res, 200, { issue, db });
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/issues/')) {
        const id = decodeURIComponent(pathname.slice('/api/issues/'.length));
        db.issues = db.issues.filter(i => i.id !== id);
        saveDb();
        broadcast('sync', { reason: 'issue-deleted', issueId: id });
        return sendJson(res, 200, { ok: true, db });
      }

      // Users & Settings atomic updates
      if (req.method === 'PATCH' && pathname.startsWith('/api/users/')) {
        const id = decodeURIComponent(pathname.slice('/api/users/'.length));
        const body = await readJsonBody(req);
        const uObj = db.users.find(x => x.id === id);
        if (!uObj) return sendJson(res, 404, { error: 'User not found.' });
        if (body.name !== undefined) uObj.name = String(body.name).trim();
        if (body.password) uObj.ph = hp(String(body.password));
        if (body.role !== undefined) uObj.role = body.role;
        if (body.off !== undefined) uObj.off = Boolean(body.off);
        if (body.dept !== undefined) uObj.dept = body.dept;
        saveDb();
        broadcast('sync', { reason: 'user-updated', userId: id });
        return sendJson(res, 200, { user: uObj, db });
      }
      if (req.method === 'PUT' && pathname === '/api/settings') {
        const body = await readJsonBody(req);
        for (const k of ['sla', 'bld', 'cats', 'hl', 'depts', 'rooms', 'ver', 'map']) {
          if (body[k] !== undefined) db[k] = body[k];
        }
        saveDb();
        broadcast('sync', { reason: 'settings-updated' });
        return sendJson(res, 200, { ok: true, db });
      }
      if (req.method === 'POST' && pathname === '/api/notes/read-all') {
        const body = await readJsonBody(req);
        db.notes.forEach(n => { if (n.uid === body.userId) n.read = true; });
        saveDb();
        return sendJson(res, 200, { ok: true, db });
      }
      if (req.method === 'POST' && pathname === '/api/notes/read') {
        const body = await readJsonBody(req);
        const n = db.notes.find(x => x.id === body.noteId);
        if (n) n.read = true;
        saveDb();
        return sendJson(res, 200, { ok: true, db });
      }

      // Legacy full DB sync fallback
      if (req.method === 'PUT' && pathname === '/api/db') {
        const body = await readJsonBody(req);
        if (!body || !Array.isArray(body.users) || !Array.isArray(body.issues)) {
          return sendJson(res, 400, { error: 'Invalid CampusPulse database payload.' });
        }
        db = body;
        saveDb();
        broadcast('sync', { reason: 'db-sync' });
        return sendJson(res, 200, { ok: true, db });
      }

      // Backup export / import
      if (req.method === 'GET' && pathname === '/api/backup') {
        return sendJson(res, 200, { db, campusData });
      }
      if (req.method === 'POST' && pathname === '/api/backup') {
        const body = await readJsonBody(req);
        if (body.campusData) {
          const errs = saveCampusData(body.campusData);
          if (errs.length) return sendJson(res, 400, { error: errs.join('; ') });
        }
        const nextDb = body.db || body;
        if (!Array.isArray(nextDb.users) || !Array.isArray(nextDb.issues)) {
          return sendJson(res, 400, { error: 'Backup payload is invalid.' });
        }
        db = nextDb;
        saveDb();
        broadcast('sync', { reason: 'backup-restored' });
        return sendJson(res, 200, { db, campusData });
      }

      return sendJson(res, 404, { error: 'Not found: ' + pathname });
    } catch (err) {
      return sendJson(res, 500, { error: err.message || 'Internal server error' });
    }
  });

  return { server, getState: () => ({ db, campusData }) };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  const { server } = createAppServer();
  server.listen(port, host, () => {
    console.log(`RVCE CampusPulse + Route Adviser backend running at:`);
    for (const url of getLanUrls(port)) {
      console.log(`  -> ${url}`);
    }
  });
}

module.exports = { createAppServer, hp };
