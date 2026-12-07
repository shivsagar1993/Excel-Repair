import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createCustomer,
  createOtpCode,
  db,
  findCustomerByEmail,
  findCustomerById,
  findOrCreateGoogleCustomer,
  recordCustomerLogin,
  recordRepair,
  sanitizeCustomer,
  verifyOtpAndLogin,
  verifyPassword,
} from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 4000);
const TOKEN_SECRET = process.env.SESSION_SECRET || 'rea-excel-repair-dev-secret-key';
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function signToken(payload) {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + TOKEN_TTL_MS }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sendHtml(res, status, html) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderTable(title, columns, rows) {
  const head = columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('');
  const body =
    rows.length === 0
      ? `<tr><td colspan="${columns.length}" style="color:#94a3b8;text-align:center;">No records</td></tr>`
      : rows
          .map(
            (r) =>
              `<tr>${columns.map((c) => `<td>${escapeHtml(r[c] ?? '—')}</td>`).join('')}</tr>`
          )
          .join('');
  return `
    <section>
      <h2>${escapeHtml(title)} (${rows.length})</h2>
      <div class="table-wrap">
        <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
      </div>
    </section>
  `;
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getAuthCustomer(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const payload = verifyToken(token);
  if (!payload?.userId) return null;
  return findCustomerById(payload.userId);
}

function serveStatic(req, res) {
  if (!fs.existsSync(DIST_DIR)) {
    sendJson(res, 404, { error: 'Not found (run npm run build to serve frontend)' });
    return;
  }
  const urlPath = (req.url || '/').split('?')[0];
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    });
    res.end();
    return;
  }

  const urlPath = (req.url || '/').split('?')[0];

  if (!urlPath.startsWith('/api/')) {
    serveStatic(req, res);
    return;
  }

  try {
    if (req.method === 'GET' && urlPath === '/api/health') {
      db.prepare('SELECT 1 AS ok').get();
      return sendJson(res, 200, {
        ok: true,
        database: 'sqlite',
        timestamp: new Date().toISOString(),
      });
    }

    if (req.method === 'GET' && urlPath === '/api/db-view') {
      const customers = db
        .prepare(
          'SELECT id, name, email, login_count, last_login_at, created_at FROM customers ORDER BY created_at DESC'
        )
        .all();
      const loginLogs = db
        .prepare(
          'SELECT id, email, event, created_at FROM login_logs ORDER BY created_at DESC LIMIT 100'
        )
        .all();
      const repairLogs = db
        .prepare(
          'SELECT id, file_name, format, file_size_bytes, status, sheets_recovered, customer_email, created_at FROM repair_logs ORDER BY created_at DESC LIMIT 100'
        )
        .all();

      const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>customers.db — SQLite Browser</title>
  <style>
    body { margin:0; padding:24px; background:#0b0d0c; color:#e2e8f0; font-family:system-ui,-apple-system,sans-serif; }
    .wrap { max-width:1100px; margin:0 auto; display:grid; gap:24px; }
    header { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:16px 20px; background:#141715; border:1px solid rgba(255,255,255,.08); border-radius:12px; }
    h1 { margin:0; font-size:18px; color:#fff; }
    h2 { margin:0 0 10px; font-size:15px; color:#facc15; }
    a.btn { padding:8px 14px; border-radius:8px; background:#16a34a; color:#fff; text-decoration:none; font-size:13px; font-weight:600; }
    section { background:#141715; border:1px solid rgba(255,255,255,.08); border-radius:12px; padding:16px 20px; }
    .table-wrap { overflow-x:auto; }
    table { width:100%; border-collapse:collapse; font-size:13px; text-align:left; }
    th, td { padding:10px 12px; border-bottom:1px solid rgba(255,255,255,.06); white-space:nowrap; }
    th { color:#94a3b8; font-size:11px; text-transform:uppercase; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <h1>customers.db — SQLite Preview</h1>
      <a class="btn" href="/api/db-view">Refresh</a>
    </header>
    ${renderTable('customers', ['id', 'name', 'email', 'login_count', 'last_login_at', 'created_at'], customers)}
    ${renderTable('login_logs', ['id', 'email', 'event', 'created_at'], loginLogs)}
    ${renderTable('repair_logs', ['id', 'file_name', 'format', 'file_size_bytes', 'status', 'sheets_recovered', 'customer_email', 'created_at'], repairLogs)}
  </div>
</body>
</html>`;
      return sendHtml(res, 200, html);
    }

    if (req.method === 'POST' && urlPath === '/api/auth/signup') {
      const body = await readBody(req);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!name || name.length < 2) {
        return sendJson(res, 400, { error: 'Name must be at least 2 characters.' });
      }
      if (!email || !email.includes('@')) {
        return sendJson(res, 400, { error: 'Please enter a valid email address.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      }
      if (findCustomerByEmail(email)) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }

      const customer = createCustomer({
        name,
        email,
        password,
        userAgent: req.headers['user-agent'],
      });
      const token = signToken({ userId: customer.id });
      return sendJson(res, 201, { token, user: sanitizeCustomer(customer) });
    }

    if (req.method === 'POST' && urlPath === '/api/auth/login') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      const customer = findCustomerByEmail(email);
      if (!customer || !verifyPassword(password, customer.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }

      const updated = recordCustomerLogin(
        customer.id,
        customer.email,
        req.headers['user-agent']
      );
      const token = signToken({ userId: updated.id });
      return sendJson(res, 200, { token, user: sanitizeCustomer(updated) });
    }

    if (req.method === 'POST' && urlPath === '/api/auth/otp/request') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) {
        return sendJson(res, 400, { error: 'Please enter a valid email address.' });
      }
      const { code } = createOtpCode(email);
      console.log(`[OTP] Login code for ${email}: ${code}`);
      return sendJson(res, 200, {
        ok: true,
        message: 'A 6-digit OTP has been generated.',
        ...(process.env.NODE_ENV !== 'production' ? { devOtp: code } : {}),
      });
    }

    if (req.method === 'POST' && urlPath === '/api/auth/otp/verify') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const code = String(body.code || '').trim();
      const name = String(body.name || '').trim();
      if (!email || !code) {
        return sendJson(res, 400, { error: 'Email and OTP code are required.' });
      }
      const customer = verifyOtpAndLogin({
        email,
        code,
        name,
        userAgent: req.headers['user-agent'],
      });
      if (!customer) {
        return sendJson(res, 401, { error: 'Invalid or expired OTP code.' });
      }
      const token = signToken({ userId: customer.id });
      return sendJson(res, 200, { token, user: sanitizeCustomer(customer) });
    }

    if (req.method === 'POST' && urlPath === '/api/auth/google') {
      const body = await readBody(req);
      let email = String(body.email || '').trim().toLowerCase();
      let name = String(body.name || '').trim();

      if (body.credential) {
        const verifyRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(String(body.credential))}`
        );
        if (!verifyRes.ok) {
          return sendJson(res, 401, { error: 'Google token verification failed.' });
        }
        const profile = await verifyRes.json();
        email = String(profile.email || '').trim().toLowerCase();
        name = String(profile.name || '').trim();
      }

      if (!email || !email.includes('@')) {
        return sendJson(res, 400, { error: 'Valid Google email is required.' });
      }

      const customer = findOrCreateGoogleCustomer({
        email,
        name,
        userAgent: req.headers['user-agent'],
      });
      const token = signToken({ userId: customer.id });
      return sendJson(res, 200, { token, user: sanitizeCustomer(customer) });
    }

    if (req.method === 'GET' && urlPath === '/api/auth/me') {
      const customer = getAuthCustomer(req);
      if (!customer) {
        return sendJson(res, 401, { error: 'Not authenticated.' });
      }
      return sendJson(res, 200, { user: sanitizeCustomer(customer) });
    }

    if (req.method === 'POST' && urlPath === '/api/repairs') {
      const body = await readBody(req);
      const customer = getAuthCustomer(req);
      const entry = recordRepair({
        customerId: customer?.id,
        customerEmail: customer?.email,
        fileName: String(body.fileName || 'Workbook').slice(0, 120),
        format: String(body.format || 'Unknown').slice(0, 60),
        fileSizeBytes: Number(body.fileSizeBytes || 0),
        status: String(body.status || 'repaired').slice(0, 40),
        sheetsRecovered: Number(body.sheetsRecovered || 0),
      });
      return sendJson(res, 201, { ok: true, entry });
    }

    return sendJson(res, 404, { error: 'API route not found.' });
  } catch (err) {
    return sendJson(res, 400, {
      error: err instanceof Error ? err.message : 'Request failed.',
    });
  }
});

server.listen(PORT, () => {
  console.log(`REA Excel Repair backend + SQLite DB listening on http://localhost:${PORT}`);
});
