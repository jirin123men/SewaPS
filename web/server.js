const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DB_DIR = process.env.SEWAPS_DATA_DIR || path.join(ROOT, 'data');
fs.mkdirSync(DB_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DB_DIR, 'sewaps.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS units (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  console_type TEXT NOT NULL,
  price_per_hour INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'tersedia',
  description TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  unit_id INTEGER NOT NULL,
  booking_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  duration INTEGER NOT NULL,
  total INTEGER NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'tunai',
  payment_status TEXT NOT NULL DEFAULT 'belum_bayar',
  booking_status TEXT NOT NULL DEFAULT 'menunggu',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(unit_id) REFERENCES units(id)
);
`);

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return salt.toString('hex') + ':' + hash.toString('hex');
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const actual = crypto.scryptSync(password, Buffer.from(salt, 'hex'), 64);
  const expected = Buffer.from(hash, 'hex');
  return actual.length === expected.length &&
    crypto.timingSafeEqual(actual, expected);
}

const adminCount = db.prepare('SELECT COUNT(*) AS n FROM admins').get().n;
if (!adminCount) {
  db.prepare('INSERT INTO admins(username,password_hash) VALUES(?,?)')
    .run(process.env.ADMIN_USER || 'admin',
      hashPassword(process.env.ADMIN_PASSWORD || 'SewaPS@12345'));
  console.log('Admin awal dibuat: admin / SewaPS@12345');
}

if (!db.prepare('SELECT COUNT(*) AS n FROM units').get().n) {
  const add = db.prepare(
    'INSERT INTO units(name,console_type,price_per_hour,description) VALUES(?,?,?,?)'
  );
  add.run('PlayStation 5 - Unit 01', 'PS5', 15000, 'DualSense, bermain di tempat');
  add.run('PlayStation 4 - Unit 01', 'PS4', 10000, 'Dua stik, bermain di tempat');
}

const sessions = new Map();
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function send(res, status, data, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 100000) {
        reject(new Error('Data terlalu besar'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { reject(new Error('Format JSON tidak valid')); }
    });
    req.on('error', reject);
  });
}

function getSession(req) {
  const cookie = req.headers.cookie || '';
  const match = cookie.match(/(?:^|;\s*)sewaps_session=([a-f0-9]+)/);
  return match ? sessions.get(match[1]) : null;
}

function requireAdmin(req, res) {
  if (!getSession(req)) {
    send(res, 401, { error: 'Silakan login terlebih dahulu' });
    return false;
  }
  return true;
}

function validDateTime(date, time) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
}

async function api(req, res, url) {
  const route = url.pathname;
  const method = req.method;

  if (route === '/api/health' && method === 'GET') {
    return send(res, 200, { ok: true, app: 'SewaPS', database: 'SQLite' });
  }

  if (route === '/api/login' && method === 'POST') {
    const body = await readBody(req);
    const user = db.prepare('SELECT * FROM admins WHERE username=?')
      .get(String(body.username || ''));
    if (!user || !verifyPassword(String(body.password || ''), user.password_hash)) {
      return send(res, 401, { error: 'Username atau password salah' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { id: user.id, username: user.username });
    return send(res, 200, { ok: true, username: user.username }, {
      'Set-Cookie': `sewaps_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200`
    });
  }

  if (route === '/api/logout' && method === 'POST') {
    const token = (req.headers.cookie || '').match(/sewaps_session=([a-f0-9]+)/)?.[1];
    if (token) sessions.delete(token);
    return send(res, 200, { ok: true }, {
      'Set-Cookie': 'sewaps_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'
    });
  }

  if (route === '/api/me' && method === 'GET') {
    const session = getSession(req);
    return session
      ? send(res, 200, { loggedIn: true, username: session.username })
      : send(res, 200, { loggedIn: false });
  }

  if (route === '/api/change-password' && method === 'POST') {
    const session = getSession(req);
    if (!session) return send(res, 401, {error:'Login diperlukan'});

    const b = await readBody(req);
    const admin = db.prepare('SELECT * FROM admins WHERE id=?').get(session.id);

    if (!admin || !verifyPassword(String(b.old_password || ''), admin.password_hash)) {
      return send(res, 400, {error:'Password lama salah'});
    }

    const next = String(b.new_password || '');
    if (next.length < 10) {
      return send(res, 400, {error:'Password baru minimal 10 karakter'});
    }

    db.prepare('UPDATE admins SET password_hash=? WHERE id=?')
      .run(hashPassword(next), session.id);

    return send(res, 200, {ok:true, message:'Password berhasil diubah'});
  }

  if (route === '/api/units' && method === 'GET') {
    return send(res, 200, db.prepare('SELECT * FROM units ORDER BY id DESC').all());
  }

  if (route === '/api/bookings' && method === 'POST') {
    const b = await readBody(req);
    const name = String(b.customer_name || '').trim();
    const phone = String(b.phone || '').trim();
    const date = String(b.booking_date || '');
    const time = String(b.start_time || '');
    const duration = Number(b.duration);
    const unitId = Number(b.unit_id);
    const payment = b.payment_method === 'gateway' ? 'gateway' : 'tunai';

    if (!name || !phone || !validDateTime(date, time) ||
        !Number.isInteger(duration) || duration < 1 || duration > 12 ||
        !Number.isInteger(unitId)) {
      return send(res, 400, { error: 'Data booking belum lengkap atau tidak valid' });
    }

    const unit = db.prepare('SELECT * FROM units WHERE id=? AND status=?')
      .get(unitId, 'tersedia');
    if (!unit) return send(res, 400, { error: 'Unit tidak tersedia' });

    const total = unit.price_per_hour * duration;
    const result = db.prepare(`
      INSERT INTO bookings
      (customer_name,phone,unit_id,booking_date,start_time,duration,total,payment_method)
      VALUES(?,?,?,?,?,?,?,?)
    `).run(name, phone, unitId, date, time, duration, total, payment);

    return send(res, 201, {
      ok: true,
      booking_id: Number(result.lastInsertRowid),
      total,
      message: 'Booking diterima. Menunggu konfirmasi admin.'
    });
  }

  if (!requireAdmin(req, res)) return;

  if (route === '/api/dashboard' && method === 'GET') {
    const bookings = db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n;
    const revenue = db.prepare(
      "SELECT COALESCE(SUM(total),0) AS n FROM bookings WHERE payment_status='lunas'"
    ).get().n;
    const pending = db.prepare(
      "SELECT COUNT(*) AS n FROM bookings WHERE booking_status='menunggu'"
    ).get().n;
    const units = db.prepare('SELECT COUNT(*) AS n FROM units').get().n;
    return send(res, 200, { bookings, revenue, pending, units });
  }

  if (route === '/api/units' && method === 'POST') {
    const b = await readBody(req);
    const name = String(b.name || '').trim();
    const type = String(b.console_type || '').trim();
    const price = Number(b.price_per_hour);
    if (!name || !type || !Number.isInteger(price) || price < 0) {
      return send(res, 400, { error: 'Data unit tidak valid' });
    }
    const result = db.prepare(
      'INSERT INTO units(name,console_type,price_per_hour,description) VALUES(?,?,?,?)'
    ).run(name, type, price, String(b.description || '').trim());
    return send(res, 201, { ok: true, id: Number(result.lastInsertRowid) });
  }

  const unitMatch = route.match(/^\/api\/units\/(\d+)$/);
  if (unitMatch && method === 'PUT') {
    const b = await readBody(req);
    const price = Number(b.price_per_hour);
    if (!String(b.name || '').trim() || !String(b.console_type || '').trim() ||
        !Number.isInteger(price) || price < 0 ||
        !['tersedia', 'nonaktif'].includes(b.status)) {
      return send(res, 400, { error: 'Data unit tidak valid' });
    }
    db.prepare(`UPDATE units SET name=?,console_type=?,price_per_hour=?,status=?,
      description=? WHERE id=?`).run(
      String(b.name).trim(), String(b.console_type).trim(), price,
      b.status, String(b.description || '').trim(), Number(unitMatch[1])
    );
    return send(res, 200, { ok: true });
  }

  if (unitMatch && method === 'DELETE') {
    const used = db.prepare('SELECT COUNT(*) AS n FROM bookings WHERE unit_id=?')
      .get(Number(unitMatch[1])).n;
    if (used) return send(res, 400, { error: 'Unit memiliki riwayat booking; nonaktifkan saja' });
    db.prepare('DELETE FROM units WHERE id=?').run(Number(unitMatch[1]));
    return send(res, 200, { ok: true });
  }

  if (route === '/api/bookings' && method === 'GET') {
    return send(res, 200, db.prepare(`
      SELECT b.*,u.name AS unit_name,u.console_type
      FROM bookings b JOIN units u ON u.id=b.unit_id
      ORDER BY b.id DESC LIMIT 200
    `).all());
  }

  const bookingMatch = route.match(/^\/api\/bookings\/(\d+)$/);
  if (bookingMatch && method === 'PATCH') {
    const b = await readBody(req);
    const allowedStatus = ['menunggu', 'dikonfirmasi', 'selesai', 'dibatalkan'];
    const allowedPayment = ['belum_bayar', 'lunas'];
    if (!allowedStatus.includes(b.booking_status) ||
        !allowedPayment.includes(b.payment_status)) {
      return send(res, 400, { error: 'Status tidak valid' });
    }
    db.prepare('UPDATE bookings SET booking_status=?,payment_status=? WHERE id=?')
      .run(b.booking_status, b.payment_status, Number(bookingMatch[1]));
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { error: 'API tidak ditemukan' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      return await api(req, res, url);
    }

    let requested = decodeURIComponent(url.pathname);
    if (requested === '/') requested = '/index.html';
    const file = path.resolve(ROOT, 'public', '.' + requested);
    const publicDir = path.resolve(ROOT, 'public') + path.sep;
    if (!file.startsWith(publicDir)) return send(res, 403, { error: 'Forbidden' });
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return send(res, 404, 'Tidak ditemukan');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    fs.createReadStream(file).pipe(res);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) send(res, 500, { error: 'Terjadi kesalahan server' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`SewaPS berjalan: http://localhost:${PORT}`);
});
