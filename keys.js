// Key management CLI.  Usage:
//   node keys.js init                      (once: creates the signing keypair)
//   node keys.js gen <week|month|lifetime> [count] [note]
//   node keys.js list | revoke KEY | reset KEY
const fs = require('fs'), crypto = require('crypto'), path = require('path');
const DB = path.join(__dirname, 'keys.json');
const load = () => { try { return JSON.parse(fs.readFileSync(DB)); } catch { return {}; } };
const save = d => fs.writeFileSync(DB, JSON.stringify(d, null, 2));
const [cmd, a, b, note] = process.argv.slice(2);
const PLANS = { week: 'W', month: 'M', lifetime: 'L' };

if (cmd === 'init') {
  const priv = path.join(__dirname, 'private.pem');
  if (fs.existsSync(priv)) { console.log('private.pem כבר קיים. מחיקה שלו תפסול את כל המפתחות שנמכרו!'); process.exit(1); }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(priv, privateKey.export({ type: 'pkcs8', format: 'pem' }));
  fs.writeFileSync(path.join(__dirname, '..', 'app', 'pubkey.pem'), publicKey.export({ type: 'spki', format: 'pem' }));
  console.log('נוצרו: server/private.pem (סודי, רק בשרת) ו-app/pubkey.pem (נכנס לאפליקציה)');
} else if (cmd === 'gen') {
  const p = PLANS[a]; if (!p) { console.log('plan: week | month | lifetime'); process.exit(1); }
  const db = load(), g = () => crypto.randomBytes(3).toString('hex').toUpperCase();
  for (let i = 0; i < (+b || 1); i++) { const k = `AVG-${p}-${g()}-${g()}-${g()}`; db[k] = { plan: p, created: Date.now(), note: note || '' }; console.log(k); }
  save(db);
} else if (cmd === 'list') {
  const db = load();
  for (const [k, r] of Object.entries(db)) {
    const st = r.revoked ? 'מבוטל' : !r.activated ? 'לא הופעל' : r.exp && r.exp < Date.now() ? 'פג תוקף' : 'פעיל';
    console.log(k, r.plan, st, r.exp ? new Date(r.exp).toLocaleDateString('he-IL') : (r.activated ? 'לתמיד' : '-'), ((r.devices || []).length + (r.hwid ? 1 : 0)) + ' מחשבים', r.note || '');
  }
} else if (cmd === 'revoke' || cmd === 'reset') {
  const db = load(), r = db[(a || '').toUpperCase()];
  if (!r) { console.log('מפתח לא נמצא'); process.exit(1); }
  if (cmd === 'revoke') r.revoked = true; else { r.devices = []; r.resets = 0; delete r.hwid; }   // reset = allow moving to another PC
  save(db); console.log('בוצע');
} else console.log('פקודות: init | gen | list | revoke | reset');
