// End-to-end API test. Uses a throwaway DB. Run: npm test
process.env.DB_PATH = require('node:path').join(require('node:os').tmpdir(), `gdgc-test-${Date.now()}.db`);
process.env.ADMIN_USERNAME = 'testadmin'; process.env.ADMIN_PASSWORD = 'Sup3rSecret!';
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const server = require('./server.js');

let pass = 0;
const ok = (name) => { pass++; console.log('  ✓', name); };
(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`;
  const jar = (name) => { let c = ''; return { get: () => c, set(res) { for (const s of res.headers.getSetCookie()) { const [kv] = s.split(';'); const [k, v] = kv.split('='); c = c.split('; ').filter((x) => x && !x.startsWith(k + '=')).concat(v ? [kv] : []).join('; '); } } }; };
  const member = jar(), admin = jar(), anon = jar();
  const call = async (j, method, path, body) => { const res = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), cookie: j.get() }, body: body && JSON.stringify(body) }); j.set(res); const t = await res.text(); let json; try { json = JSON.parse(t); } catch { json = t; } return { status: res.status, json, res }; };
  const good = { name: 'Asha Roy', email: 'Asha@Example.com', phone: '9876543210', roll_no: '12345', department: 'CSE', year: 2, domain: 'Web Development', skills: 'JS', github: 'https://github.com/asha', linkedin: '', motivation: 'I want to build real projects with a team.', password: 'hunter2hunter2' };

  console.log('Registration');
  let r = await call(anon, 'POST', '/api/register', { ...good, password: 'short' }); assert.equal(r.status, 422); assert.ok(r.json.fields.password); ok('weak password rejected');
  r = await call(anon, 'POST', '/api/register', { ...good, domain: 'Hacking' }); assert.equal(r.status, 422); ok('invalid domain rejected');
  r = await call(member, 'POST', '/api/register', good); assert.equal(r.status, 201); assert.equal(r.json.user.email, 'asha@example.com'); assert.ok(!('password_hash' in r.json.user)); ok('valid registration → 201, no hash leaked');
  r = await call(anon, 'POST', '/api/register', good); assert.equal(r.status, 409); ok('duplicate email → 409');
  const raw = new DatabaseSync(process.env.DB_PATH);
  const row = raw.prepare('SELECT * FROM users WHERE email=?').get('asha@example.com');
  assert.ok(row && row.password_hash.startsWith('scrypt$') && !row.password_hash.includes('hunter2')); ok('row stored in SQLite with scrypt hash (no plaintext)');
  const sess = raw.prepare('SELECT token_hash FROM sessions').all();
  assert.ok(sess.length && !member.get().includes(sess[0].token_hash)); ok('session token stored only as hash');

  console.log('Member login');
  r = await call(member, 'GET', '/api/me'); assert.equal(r.status, 200); ok('session cookie from registration works');
  await call(member, 'POST', '/api/logout'); r = await call(member, 'GET', '/api/me'); assert.equal(r.status, 401); ok('logout invalidates session');
  r = await call(member, 'POST', '/api/login', { email: 'asha@example.com', password: 'wrongpass1' }); assert.equal(r.status, 401); ok('wrong password → 401');
  r = await call(member, 'POST', '/api/login', { email: 'nobody@example.com', password: 'whatever12' }); assert.equal(r.status, 401); assert.equal(r.json.error, 'Incorrect email or password'); ok('unknown user → same generic 401');
  r = await call(member, 'POST', '/api/login', { email: 'ASHA@example.com', password: good.password }); assert.equal(r.status, 200); ok('correct login (case-insensitive email)');
  r = await call(member, 'PUT', '/api/me', { ...good, name: 'Asha R. Roy', email: 'hacker@x.com' }); assert.equal(r.status, 200); assert.equal(r.json.user.name, 'Asha R. Roy'); assert.equal(r.json.user.email, 'asha@example.com'); ok('profile update works, email immutable');

  console.log('Authorization');
  for (const [m, p] of [['GET', '/api/admin/members'], ['GET', '/api/admin/stats'], ['GET', '/api/admin/export.csv'], ['DELETE', '/api/admin/members/1'], ['GET', '/api/admin/me']]) {
    r = await call(anon, m, p); assert.equal(r.status, 401, p);
    r = await call(member, m, p); assert.equal(r.status, 401, p + ' (as member)');
  }
  ok('admin API rejects anonymous AND logged-in members (5 endpoints)');
  r = await call(admin, 'POST', '/api/admin/login', { username: 'testadmin', password: 'nope' }); assert.equal(r.status, 401); ok('bad admin password → 401');
  r = await call(admin, 'POST', '/api/admin/login', { username: 'asha@example.com', password: good.password }); assert.equal(r.status, 401); ok('member credentials do not work as admin');

  console.log('Admin dashboard');
  r = await call(admin, 'POST', '/api/admin/login', { username: 'testadmin', password: 'Sup3rSecret!' }); assert.equal(r.status, 200); ok('admin login');
  await call(anon, 'POST', '/api/register', { ...good, name: 'Ben Das', email: 'ben@example.com', year: 3, domain: 'AI / Machine Learning', roll_no: '999' });
  r = await call(admin, 'GET', '/api/admin/members'); assert.equal(r.status, 200); assert.equal(r.json.total, 2); assert.ok(r.json.members[0].motivation && r.json.members[0].phone); assert.ok(!JSON.stringify(r.json).includes('password')); ok('lists all members with full submitted details, no password data');
  r = await call(admin, 'GET', '/api/admin/members?q=ben'); assert.equal(r.json.total, 1); ok('search');
  r = await call(admin, 'GET', '/api/admin/members?year=2&sort=name&dir=asc'); assert.equal(r.json.total, 1); ok('filter + sort');
  r = await call(admin, 'GET', '/api/admin/members?q=%25'); assert.equal(r.json.total, 0); ok('LIKE wildcard is escaped');
  r = await call(admin, 'GET', '/api/admin/members?sort=password_hash;DROP'); assert.equal(r.status, 200); ok('sort column is whitelisted');
  r = await call(admin, 'GET', '/api/admin/stats'); assert.equal(r.json.total, 2); assert.equal(r.json.byDomain.length, 2); ok('stats');
  await call(anon, 'POST', '/api/register', { ...good, name: '=HYPERLINK("x")', email: 'csv@example.com' });
  r = await call(admin, 'GET', '/api/admin/export.csv'); assert.match(r.res.headers.get('content-type'), /text\/csv/); assert.ok(r.json.includes("\"'=HYPERLINK")); ok('CSV export neutralises formula injection');
  r = await call(admin, 'DELETE', `/api/admin/members/${row.id}`); assert.equal(r.status, 200); assert.equal(raw.prepare('SELECT COUNT(*) c FROM users WHERE id=?').get(row.id).c, 0); ok('delete removes DB row');
  r = await call(member, 'GET', '/api/me'); assert.equal(r.status, 401); ok('deleted member\'s session is revoked');
  await call(admin, 'POST', '/api/admin/logout'); r = await call(admin, 'GET', '/api/admin/members'); assert.equal(r.status, 401); ok('admin logout');

  console.log('Security hygiene');
  r = await call(anon, 'GET', '/..%2f..%2fserver.js'); assert.notEqual(r.status, 200); ok('path traversal blocked');
  r = await call(anon, 'GET', '/%2e%2e/server.js'); assert.notEqual(r.status, 200); ok('encoded traversal blocked');
  r = await fetch(base + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: '{}' }); assert.equal(r.status, 403); ok('cross-origin POST blocked');
  r = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' }); assert.equal(r.status, 415); ok('non-JSON content-type rejected');
  let last; for (let i = 0; i < 12; i++) last = await call(anon, 'POST', '/api/login', { email: 'x@y.zz', password: 'abcdefgh1' }); assert.equal(last.status, 429); ok('login rate-limited');
  r = await fetch(base + '/'); assert.equal(r.status, 200); assert.ok((await r.text()).includes('GDGC')); r = await fetch(base + '/admin'); assert.equal(r.status, 200); ok('pages served');

  console.log(`\nAll ${pass} checks passed`); server.close(); process.exit(0);
})().catch((e) => { console.error('\nFAILED:', e); process.exit(1); });
