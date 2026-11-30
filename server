// License server. Run behind HTTPS (Render / Railway / VPS + Caddy). Node 18+, no dependencies.
const http = require('http'), fs = require('fs'), crypto = require('crypto'), path = require('path');
const DB = path.join(__dirname, 'keys.json');
const PRIV = crypto.createPrivateKey(fs.readFileSync(path.join(__dirname, 'private.pem')));
const PUBPEM = crypto.createPublicKey(PRIV).export({ type: 'spki', format: 'pem' });   // served to the app automatically
const DAYS = { W: 7, M: 30, L: 0 };           // 0 = lifetime
const load = () => { try { return JSON.parse(fs.readFileSync(DB)); } catch { return {}; } };
const save = d => { fs.writeFileSync(DB, JSON.stringify(d, null, 2)); backup(); };   // also takes the daily snapshot

function token(k, r, hw) {
  const p = Buffer.from(JSON.stringify({ k, p: r.plan, e: r.exp || 0, h: hw, i: Date.now() })).toString('base64url');
  return p + '.' + crypto.sign(null, Buffer.from(p), PRIV).toString('base64url');
}
function devs(r) { if (!r.devices) { r.devices = r.hwid ? [{ hwid: r.hwid, name: '', at: r.activated || Date.now() }] : []; delete r.hwid; } return r.devices; }
function handle(route, b) {
  const db = load(), k = String(b.key || '').toUpperCase(), r = db[k];
  if (!r) return { ok: false, error: 'המפתח לא קיים' };
  if (r.revoked) return { ok: false, error: 'המפתח בוטל' };
  if (!b.hwid) return { ok: false, error: 'חסר מזהה מחשב' };
  const d = devs(r), me = d.find(x => x.hwid === b.hwid), seats = r.seats || 1;
  if (route === '/deactivate') {                        // the customer moves the licence to another PC
    if (!me) return { ok: true };
    if ((r.resets || 0) >= (r.maxResets ?? 3)) return { ok: false, error: 'הגעת למגבלת ההעברות. פנה לתמיכה' };
    r.devices = d.filter(x => x !== me); r.resets = (r.resets || 0) + 1; save(db); ev('deactivate', k, r, me.name); return { ok: true };
  }
  if (!me) {
    if (route !== '/activate') return { ok: false, error: 'המפתח לא מופעל במחשב הזה' };
    if (d.length >= seats) return { ok: false, error: seats > 1 ? `המפתח כבר פעיל על ${seats} מחשבים` : 'המפתח כבר קשור למחשב אחר' };
    d.push({ hwid: b.hwid, name: String(b.name || '').slice(0, 40), at: Date.now() });
    if (!r.activated) { r.activated = Date.now(); r.exp = DAYS[r.plan] ? r.activated + DAYS[r.plan] * 864e5 : 0; }   // the clock starts once
    save(db); ev('activate', k, r, b.name); notify(k, r, b.name);
  } else if (b.name && me.name !== b.name) { me.name = String(b.name).slice(0, 40); save(db); }
  if (r.exp && r.exp < Date.now()) return { ok: false, error: 'תוקף המפתח פג' };
  return { ok: true, token: token(k, r, b.hwid) };
}

// ---- activity log + automatic daily backups of keys.json ----
const EVF = path.join(__dirname, 'events.json'), BK = path.join(__dirname, 'backups');
function ev(type, k, r, info) { let e = []; try { e = JSON.parse(fs.readFileSync(EVF)); } catch {} e.push({ t: Date.now(), type, k, n: (r && r.note) || '', info: info || '' }); fs.writeFileSync(EVF, JSON.stringify(e.slice(-300))); }
function backup() {
  try {
    if (!fs.existsSync(DB)) return; fs.mkdirSync(BK, { recursive: true });
    const f = path.join(BK, `keys-${new Date().toISOString().slice(0, 10)}.json`); if (!fs.existsSync(f)) fs.copyFileSync(DB, f);
    fs.readdirSync(BK).sort().slice(0, -14).forEach(x => fs.unlinkSync(path.join(BK, x)));      // keep the last 14 days
  } catch {}
}
backup(); setInterval(backup, 6 * 3600e3);
// ---- Admin panel (http://localhost:3000/admin) ----
const PASS_FILE = path.join(__dirname, 'admin-pass.txt');
if (!process.env.ADMIN_PASS && !fs.existsSync(PASS_FILE)) fs.writeFileSync(PASS_FILE, crypto.randomBytes(5).toString('hex'));
const ADMIN = (process.env.ADMIN_PASS || fs.readFileSync(PASS_FILE, 'utf8')).trim();
const eq = (a, b) => { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };
function admin(pass, b) {
  if (!eq(pass || '', ADMIN)) return { ok: false, error: 'סיסמה שגויה' };
  const db = load();
  if (b.act === 'list') return { ok: true, keys: Object.entries(db).map(([k, r]) => ({ k, ...r, devices: devs(r), seats: r.seats || 1 })).sort((x, y) => y.created - x.created) };
  if (b.act === 'gen') {
    const p = { week: 'W', month: 'M', lifetime: 'L' }[b.plan]; if (!p) return { ok: false, error: 'חבילה לא נכונה' };
    const n = Math.min(Math.max(+b.count || 1, 1), 100), seats = Math.min(Math.max(+b.seats || 1, 1), 10), made = [], g = () => crypto.randomBytes(3).toString('hex').toUpperCase();
    for (let i = 0; i < n; i++) { const k = `AVG-${p}-${g()}-${g()}-${g()}`; db[k] = { plan: p, created: Date.now(), note: String(b.note || '').slice(0, 60), seats }; made.push(k); }
    save(db); ev('gen', made[0], db[made[0]], made.length > 1 ? made.length + ' מפתחות' : ''); return { ok: true, made };
  }
  if (b.act === 'events') return { ok: true, events: (() => { try { return JSON.parse(fs.readFileSync(EVF)).slice(-40).reverse(); } catch { return []; } })() };
  if (b.act === 'backup') return { ok: true, data: db };
  const r = db[String(b.key || '').toUpperCase()]; if (!r) return { ok: false, error: 'מפתח לא נמצא' };
  const d = devs(r);
  switch (b.act) {
    case 'revoke': r.revoked = true; break;
    case 'restore': delete r.revoked; break;
    case 'reset': r.devices = []; r.resets = 0; break;                       // all PCs removed, transfer counter cleared
    case 'removeDev': r.devices = d.filter(x => x.hwid !== b.hwid); break;
    case 'note': r.note = String(b.note || '').slice(0, 60); break;
    case 'seats': r.seats = Math.min(Math.max(+b.n || 1, 1), 10); break;
    case 'extend':
      if (!r.activated) return { ok: false, error: 'המפתח עוד לא הופעל' };
      if (!DAYS[r.plan]) return { ok: false, error: 'מפתח לתמיד לא צריך הארכה' };
      r.exp = Math.max(r.exp || 0, Date.now()) + (Math.min(Math.max(+b.days || 7, 1), 3650)) * 864e5; break;
    default: return { ok: false, error: 'פעולה לא ידועה' };
  }
  save(db); ev(b.act, String(b.key).toUpperCase(), r); return { ok: true };
}

// ---- Discord notification on every new activation ----
// Put the webhook URL in the DISCORD_WEBHOOK env var, or in server/discord-webhook.txt
const HOOK = () => process.env.DISCORD_WEBHOOK || (() => { try { return fs.readFileSync(path.join(__dirname, 'discord-webhook.txt'), 'utf8').trim(); } catch { return ''; } })();
const PLAN_NAMES = { W: 'שבועי', M: 'חודשי', L: 'Lifetime' };
function notify(k, r, name) {
  const url = HOOK(); if (!/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//.test(url)) return;
  const d = devs(r), mask = k.length > 12 ? k.slice(0, 5) + '••••' + k.slice(-6) : '••••';
  const f = [{ name: 'KEY', value: '`' + mask + '`', inline: true }, { name: 'חבילה', value: PLAN_NAMES[r.plan] || String(r.plan), inline: true },
    { name: 'מחשב', value: String(name || '—').slice(0, 40), inline: true }, { name: 'מחשבים', value: d.length + '/' + (r.seats || 1), inline: true },
    { name: 'תוקף', value: r.exp ? '<t:' + Math.floor(r.exp / 1000) + ':R>' : 'לתמיד', inline: true }];
  if (r.note) f.push({ name: 'הערה', value: String(r.note).slice(0, 100), inline: true });
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'VORKA TWEAKS', embeds: [{ title: 'הפעלת KEY חדשה', color: 0x7cc4ff, fields: f, timestamp: new Date().toISOString() }] }) }).catch(() => {});
}

// ---- Download page, installer download and auto-update feed ----
const PUB = path.join(__dirname, 'public'), UPD = path.join(__dirname, 'updates'), DL = path.join(__dirname, 'downloads');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.yml': 'text/yaml; charset=utf-8', '.json': 'application/json' };
function sendFile(s, f, name) {
  fs.stat(f, (e, st) => {
    if (e || !st.isFile()) { s.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return s.end('לא נמצא'); }
    const h = { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': name || /\.yml$/.test(f) ? 'no-cache' : 'public, max-age=300' };
    if (name) h['content-disposition'] = 'attachment; filename="' + name + '"';
    s.writeHead(200, h); fs.createReadStream(f).pipe(s);
  });
}
const newestInstaller = () => { try { return fs.readdirSync(DL).filter(x => /^VORKA-TWEAKS-Installer-.*\.exe$/i.test(x)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop() || null; } catch { return null; } };
function web(q, s) {
  if (q.method !== 'GET') return false;
  let u; try { u = decodeURIComponent((q.url || '/').split('?')[0]); } catch { return false; }
  if (u === '/' || u === '/download') { sendFile(s, path.join(PUB, 'index.html')); return true; }
  if (u.startsWith('/public/')) { sendFile(s, path.join(PUB, path.basename(u))); return true; }
  if (u.startsWith('/updates/')) { sendFile(s, path.join(UPD, path.basename(u))); return true; }
  if (u === '/get') { const f = newestInstaller(); if (!f) { s.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); s.end('ההורדה עדיין לא זמינה'); } else sendFile(s, path.join(DL, f), f); return true; }
  if (u === '/latest.json') {
    const f = newestInstaller(); let o = { ok: false };
    if (f) { try { o = { ok: true, version: (f.match(/Installer-(.+)\.exe$/i) || [])[1] || '', size: fs.statSync(path.join(DL, f)).size }; } catch {} }
    s.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-cache' }); s.end(JSON.stringify(o)); return true;
  }
  return false;
}

const hits = new Map(); setInterval(() => hits.clear(), 60000);   // brute-force limiter
http.createServer((q, s) => {
  const ip = (q.headers['x-forwarded-for'] || q.socket.remoteAddress || '').split(',')[0].trim();
  const n = (hits.get(ip) || 0) + 1; hits.set(ip, n);
  let body = ''; q.on('data', c => { body += c; if (body.length > 2048) q.destroy(); });
  q.on('end', () => {
    if (web(q, s)) return;
    if (q.method === 'GET' && q.url === '/pubkey') { s.writeHead(200, { 'content-type': 'text/plain' }); return s.end(PUBPEM); }
    if (q.method === 'GET' && q.url === '/ping') { s.writeHead(200, { 'content-type': 'application/json' }); return s.end('{"ok":true}'); }
    if (q.method === 'GET' && q.url === '/admin') { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return s.end(fs.readFileSync(path.join(__dirname, 'admin.html'))); }
    let out = { ok: false, error: 'בקשה לא תקינה' };
    if (n > 60) out = { ok: false, error: 'יותר מדי ניסיונות, נסה שוב בעוד דקה' };
    else if (q.method === 'POST' && q.url === '/admin/api') { try { out = admin(q.headers['x-admin'], JSON.parse(body || '{}')); } catch {} }
    else if (q.method === 'POST' && ['/activate', '/validate', '/deactivate'].includes(q.url)) { try { out = handle(q.url, JSON.parse(body || '{}')); } catch {} }
    s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify(out));
  });
}).listen(process.env.PORT || 3000, () => console.log('license server up'));
