'use strict';
/**
 * GDGC MSIT — zero-dependency server (Node >= 22.5)
 *  - Database : SQLite via built-in node:sqlite  (file: data/gdgc.db)
 *  - Passwords: scrypt + per-user salt, constant-time compare
 *  - Sessions : random 256-bit token, only its SHA-256 stored in DB, httpOnly SameSite=Lax cookie
 *  - Roles    : "member" and "admin" use separate cookies, tables and API prefixes
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DB_PATH = process.env.DB_PATH || path.join(ROOT, 'data', 'gdgc.db');
const SESSION_DAYS = 7;
const IS_PROD = process.env.NODE_ENV === 'production';

/* ---------- database ---------- */
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  phone         TEXT NOT NULL,
  roll_no       TEXT NOT NULL,
  department    TEXT NOT NULL,
  year          INTEGER NOT NULL,
  domain        TEXT NOT NULL,
  skills        TEXT DEFAULT '',
  github        TEXT DEFAULT '',
  linkedin      TEXT DEFAULT '',
  motivation    TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS admins (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  role       TEXT NOT NULL CHECK (role IN ('member','admin')),
  subject_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_created ON users(created_at);
`);

/* ---------- crypto helpers ---------- */
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
function verifyPassword(pw, stored) {
  const [alg, saltHex, hashHex] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const DUMMY_HASH = hashPassword('dummy-password-for-timing'); // equalises timing for unknown users

/* ---------- admin bootstrap ---------- */
(function seedAdmin() {
  const username = process.env.ADMIN_USERNAME || 'admin';
  let password = process.env.ADMIN_PASSWORD;
  const exists = db.prepare('SELECT id FROM admins WHERE username = ?').get(username);
  if (exists) return;
  let generated = false;
  if (!password) { password = 'Admin@GDGC2026'; generated = true; }
  db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)').run(username, hashPassword(password));
  console.log(`\n[setup] Admin account created -> username: ${username}`);
  if (generated) console.log(`[setup] Default password: ${password}\n[setup] CHANGE IT: set ADMIN_USERNAME / ADMIN_PASSWORD env vars (delete data/gdgc.db first).\n`);
})();

/* ---------- sessions ---------- */
const COOKIE = { member: 'gdgc_member', admin: 'gdgc_admin' };
function createSession(res, role, subjectId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + SESSION_DAYS * 864e5;
  db.prepare('INSERT INTO sessions (token_hash, role, subject_id, expires_at) VALUES (?,?,?,?)').run(sha256(token), role, subjectId, expires);
  const cookie = `${COOKIE[role]}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${IS_PROD ? '; Secure' : ''}`;
  appendCookie(res, cookie);
}
function appendCookie(res, c) {
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', prev ? [].concat(prev, c) : c);
}
function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function getSession(req, role) {
  const token = parseCookies(req)[COOKIE[role]];
  if (!token) return null;
  const row = db.prepare('SELECT * FROM sessions WHERE token_hash = ? AND role = ?').get(sha256(token), role);
  if (!row) return null;
  if (row.expires_at < Date.now()) { db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(row.token_hash); return null; }
  return row;
}
function destroySession(req, res, role) {
  const token = parseCookies(req)[COOKIE[role]];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  appendCookie(res, `${COOKIE[role]}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}
setInterval(() => db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now()), 36e5).unref();

/* ---------- rate limiting (in memory) ---------- */
const hits = new Map();
function limited(req, key, max, windowMs) {
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;
const k = `${key}:${ip}`;
  const now = Date.now();
  const arr = (hits.get(k) || []).filter((t) => now - t < windowMs);
  arr.push(now); hits.set(k, arr);
  return arr.length > max;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some((t) => now - t < 36e5)) hits.delete(k); }, 6e5).unref();

/* ---------- http helpers ---------- */
function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  const data = isObj ? JSON.stringify(body) : body;
  res.writeHead(status, { 'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(data);
}
const fail = (res, status, message, fields) => send(res, status, { error: message, fields });
function readJson(req) {
  return new Promise((resolve, reject) => {
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) return reject({ status: 415, message: 'Content-Type must be application/json' });
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 20_000) { reject({ status: 413, message: 'Request too large' }); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}')); } catch { reject({ status: 400, message: 'Invalid JSON' }); } });
    req.on('error', () => reject({ status: 400, message: 'Bad request' }));
  });
}

/* ---------- validation ---------- */
const DOMAINS = ['Web Development', 'App Development', 'AI / Machine Learning', 'Cloud & DevOps', 'UI/UX Design', 'Content & Outreach'];
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
function validateProfile(b, { withPassword }) {
  const e = {};
  const d = {
    name: str(b.name, 80), email: str(b.email, 120).toLowerCase(), phone: str(b.phone, 20).replace(/[\s-]/g, ''),
    roll_no: str(b.roll_no, 30), department: str(b.department, 60), year: parseInt(b.year, 10),
    domain: str(b.domain, 40), skills: str(b.skills, 200), github: str(b.github, 150), linkedin: str(b.linkedin, 150),
    motivation: str(b.motivation, 600),
  };
  if (d.name.length < 2) e.name = 'Enter your full name';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) e.email = 'Enter a valid email';
  if (!/^\+?\d{10,13}$/.test(d.phone)) e.phone = 'Enter a valid phone number (10–13 digits)';
  if (d.roll_no.length < 3) e.roll_no = 'Enter your college roll number';
  if (d.department.length < 2) e.department = 'Enter your department';
  if (![1, 2, 3, 4].includes(d.year)) e.year = 'Select your year of study';
  if (!DOMAINS.includes(d.domain)) e.domain = 'Choose a domain';
  if (d.motivation.length < 20) e.motivation = 'Tell us a little more (min 20 characters)';
  for (const k of ['github', 'linkedin']) if (d[k] && !/^https?:\/\/[^\s]+$/i.test(d[k])) e[k] = 'Must be a full URL starting with http(s)://';
  if (withPassword) {
    const pw = typeof b.password === 'string' ? b.password : '';
    if (pw.length < 8 || pw.length > 100 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) e.password = 'Min 8 characters with a letter and a number';
    d.password = pw;
  }
  return { data: d, errors: e };
}
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, roll_no: u.roll_no, department: u.department, year: u.year, domain: u.domain, skills: u.skills, github: u.github, linkedin: u.linkedin, motivation: u.motivation, created_at: u.created_at });

/* ---------- API ---------- */
async function api(req, res, url) {
  const m = req.method, p = url.pathname;

  if (m === 'GET' && p === '/api/content') {
    return send(res, 200, fs.readFileSync(path.join(ROOT, 'data', 'content.json'), 'utf8'), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
  }
  if (m === 'GET' && p === '/api/meta') return send(res, 200, { domains: DOMAINS, members: db.prepare('SELECT COUNT(*) c FROM users').get().c });

  /* ----- member ----- */
  if (m === 'POST' && p === '/api/register') {
    if (limited(req, 'register', 10, 36e5)) return fail(res, 429, 'Too many attempts. Try again later.');
    const { data, errors } = validateProfile(await readJson(req), { withPassword: true });
    if (Object.keys(errors).length) return fail(res, 422, 'Please fix the highlighted fields', errors);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(data.email)) return fail(res, 409, 'This email is already registered', { email: 'Already registered — try logging in' });
    const info = db.prepare(`INSERT INTO users (name,email,password_hash,phone,roll_no,department,year,domain,skills,github,linkedin,motivation) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(data.name, data.email, hashPassword(data.password), data.phone, data.roll_no, data.department, data.year, data.domain, data.skills, data.github, data.linkedin, data.motivation);
    const id = Number(info.lastInsertRowid);
    createSession(res, 'member', id);
    return send(res, 201, { user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)) });
  }
  if (m === 'POST' && p === '/api/login') {
    if (limited(req, 'login', 10, 15 * 60e3)) return fail(res, 429, 'Too many login attempts. Wait 15 minutes.');
    const b = await readJson(req);
    const u = db.prepare('SELECT * FROM users WHERE email = ?').get(str(b.email, 120).toLowerCase());
    const ok = verifyPassword(typeof b.password === 'string' ? b.password : '', u ? u.password_hash : DUMMY_HASH);
    if (!u || !ok) return fail(res, 401, 'Incorrect email or password');
    createSession(res, 'member', u.id);
    return send(res, 200, { user: publicUser(u) });
  }
  if (m === 'POST' && p === '/api/logout') { destroySession(req, res, 'member'); return send(res, 200, { ok: true }); }
  if (p === '/api/me') {
    const s = getSession(req, 'member');
    if (!s) return fail(res, 401, 'Not logged in');
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(s.subject_id);
    if (!u) return fail(res, 401, 'Not logged in');
    if (m === 'GET') return send(res, 200, { user: publicUser(u) });
    if (m === 'PUT') {
      const { data, errors } = validateProfile({ ...(await readJson(req)), email: u.email }, { withPassword: false });
      if (Object.keys(errors).length) return fail(res, 422, 'Please fix the highlighted fields', errors);
      db.prepare('UPDATE users SET name=?,phone=?,roll_no=?,department=?,year=?,domain=?,skills=?,github=?,linkedin=?,motivation=? WHERE id=?')
        .run(data.name, data.phone, data.roll_no, data.department, data.year, data.domain, data.skills, data.github, data.linkedin, data.motivation, u.id);
      return send(res, 200, { user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)) });
    }
  }

  /* ----- admin ----- */
  if (m === 'POST' && p === '/api/admin/login') {
    if (limited(req, 'admin-login', 5, 15 * 60e3)) return fail(res, 429, 'Too many login attempts. Wait 15 minutes.');
    const b = await readJson(req);
    const a = db.prepare('SELECT * FROM admins WHERE username = ?').get(str(b.username, 60));
    const ok = verifyPassword(typeof b.password === 'string' ? b.password : '', a ? a.password_hash : DUMMY_HASH);
    if (!a || !ok) return fail(res, 401, 'Invalid admin credentials');
    createSession(res, 'admin', a.id);
    return send(res, 200, { admin: { username: a.username } });
  }
  if (p.startsWith('/api/admin/')) {
    const s = getSession(req, 'admin');
    if (!s) return fail(res, 401, 'Admin authentication required');
    const admin = db.prepare('SELECT id, username FROM admins WHERE id = ?').get(s.subject_id);
    if (!admin) return fail(res, 401, 'Admin authentication required');

    if (m === 'POST' && p === '/api/admin/logout') { destroySession(req, res, 'admin'); return send(res, 200, { ok: true }); }
    if (m === 'GET' && p === '/api/admin/me') return send(res, 200, { admin });

    if (m === 'GET' && p === '/api/admin/stats') {
      const total = db.prepare('SELECT COUNT(*) c FROM users').get().c;
      const week = db.prepare("SELECT COUNT(*) c FROM users WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-7 days')").get().c;
      const byDomain = db.prepare('SELECT domain label, COUNT(*) n FROM users GROUP BY domain ORDER BY n DESC').all();
      const byYear = db.prepare('SELECT year label, COUNT(*) n FROM users GROUP BY year ORDER BY year').all();
      const daily = db.prepare("SELECT substr(created_at,1,10) day, COUNT(*) n FROM users WHERE created_at >= date('now','-13 days') GROUP BY day ORDER BY day").all();
      return send(res, 200, { total, week, byDomain, byYear, daily });
    }
    if (m === 'GET' && (p === '/api/admin/members' || p === '/api/admin/export.csv')) {
      const q = url.searchParams;
      const where = []; const args = [];
      const term = str(q.get('q') || '', 60);
      if (term) { where.push('(name LIKE ? ESCAPE \'\\\' OR email LIKE ? ESCAPE \'\\\' OR roll_no LIKE ? ESCAPE \'\\\' OR department LIKE ? ESCAPE \'\\\')'); const like = `%${term.replace(/[\\%_]/g, '\\$&')}%`; args.push(like, like, like, like); }
      if (q.get('year')) { where.push('year = ?'); args.push(parseInt(q.get('year'), 10) || 0); }
      if (q.get('domain')) { where.push('domain = ?'); args.push(str(q.get('domain'), 40)); }
      const cols = ['id', 'name', 'email', 'roll_no', 'department', 'year', 'domain', 'created_at'];
      const sort = cols.includes(q.get('sort')) ? q.get('sort') : 'created_at';
      const dir = q.get('dir') === 'asc' ? 'ASC' : 'DESC';
      const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
      if (p.endsWith('.csv')) {
        const rows = db.prepare(`SELECT id,name,email,phone,roll_no,department,year,domain,skills,github,linkedin,motivation,created_at FROM users ${W} ORDER BY ${sort} ${dir}`).all(...args);
        const head = ['id', 'name', 'email', 'phone', 'roll_no', 'department', 'year', 'domain', 'skills', 'github', 'linkedin', 'motivation', 'created_at'];
        const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
        const csv = [head.join(','), ...rows.map((r) => head.map((h) => cell(r[h])).join(','))].join('\r\n');
        return send(res, 200, csv, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="gdgc-msit-members.csv"' });
      }
      const limit = Math.min(Math.max(parseInt(q.get('limit'), 10) || 10, 1), 100);
      const total = db.prepare(`SELECT COUNT(*) c FROM users ${W}`).get(...args).c;
      const pages = Math.max(1, Math.ceil(total / limit));
      const page = Math.min(Math.max(parseInt(q.get('page'), 10) || 1, 1), pages);
      const rows = db.prepare(`SELECT id,name,email,phone,roll_no,department,year,domain,skills,github,linkedin,motivation,created_at FROM users ${W} ORDER BY ${sort} ${dir} LIMIT ? OFFSET ?`).all(...args, limit, (page - 1) * limit);
      return send(res, 200, { members: rows, total, page, pages, limit });
    }
    const del = p.match(/^\/api\/admin\/members\/(\d+)$/);
    if (m === 'DELETE' && del) {
      const id = Number(del[1]);
      db.prepare("DELETE FROM sessions WHERE role='member' AND subject_id = ?").run(id);
      const r = db.prepare('DELETE FROM users WHERE id = ?').run(id);
      return r.changes ? send(res, 200, { ok: true }) : fail(res, 404, 'Member not found');
    }
    return fail(res, 404, 'Not found');
  }
  return fail(res, 404, 'Not found');
}

/* ---------- static files ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  if (rel === '/admin') rel = '/admin.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'Forbidden');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Content-Length': st.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      if (['POST', 'PUT', 'DELETE'].includes(req.method)) {
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) return fail(res, 403, 'Cross-origin request blocked');
      }
      return await api(req, res, url);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    return serveStatic(req, res, url);
  } catch (err) {
    if (err && err.status) return fail(res, err.status, err.message);
    console.error(err);
    return fail(res, 500, 'Something went wrong on our side');
  }
});
if (require.main === module) server.listen(PORT, () => console.log(`GDGC MSIT running → http://localhost:${PORT}   (admin: /admin)`));
module.exports = server;
