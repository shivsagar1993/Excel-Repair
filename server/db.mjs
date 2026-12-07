import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'customers.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    login_count INTEGER NOT NULL DEFAULT 0,
    last_login_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS otp_codes (
    email TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS login_logs (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    email TEXT NOT NULL,
    event TEXT NOT NULL,
    user_agent TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (customer_id) REFERENCES customers(id)
  );

  CREATE TABLE IF NOT EXISTS repair_logs (
    id TEXT PRIMARY KEY,
    customer_id TEXT,
    customer_email TEXT,
    file_name TEXT NOT NULL,
    format TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    sheets_recovered INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
`);

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, expectedHash] = String(stored || '').split(':');
  if (!salt || !expectedHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function sanitizeCustomer(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    loginCount: row.login_count ?? 0,
    lastLoginAt: row.last_login_at ?? null,
    createdAt: row.created_at,
  };
}

export function findCustomerByEmail(email) {
  return db.prepare('SELECT * FROM customers WHERE email = ?').get(email) ?? null;
}

export function findCustomerById(id) {
  return db.prepare('SELECT * FROM customers WHERE id = ?').get(id) ?? null;
}

export function createCustomer({ name, email, password, userAgent }) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);

  db.prepare(
    `INSERT INTO customers (id, name, email, password_hash, login_count, last_login_at, created_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)`
  ).run(id, name, email, passwordHash, now, now);

  db.prepare(
    `INSERT INTO login_logs (id, customer_id, email, event, user_agent, created_at)
     VALUES (?, ?, ?, 'signup', ?, ?)`
  ).run(crypto.randomUUID(), id, email, String(userAgent || '').slice(0, 120), now);

  return findCustomerById(id);
}

export function recordCustomerLogin(customerId, email, userAgent) {
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE customers SET login_count = login_count + 1, last_login_at = ? WHERE id = ?`
  ).run(now, customerId);

  db.prepare(
    `INSERT INTO login_logs (id, customer_id, email, event, user_agent, created_at)
     VALUES (?, ?, ?, 'login', ?, ?)`
  ).run(crypto.randomUUID(), customerId, email, String(userAgent || '').slice(0, 120), now);

  return findCustomerById(customerId);
}

export function createOtpCode(email) {
  const code = String(crypto.randomInt(100000, 1000000));
  const now = new Date().toISOString();
  const expiresAt = Date.now() + 10 * 60 * 1000;
  db.prepare(
    `INSERT INTO otp_codes (email, code, expires_at, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at, created_at = excluded.created_at`
  ).run(email, code, expiresAt, now);
  return { code, expiresAt };
}

export function verifyOtpAndLogin({ email, code, name, userAgent }) {
  const row = db.prepare('SELECT * FROM otp_codes WHERE email = ?').get(email);
  if (!row || row.code !== code || row.expires_at < Date.now()) {
    return null;
  }
  db.prepare('DELETE FROM otp_codes WHERE email = ?').run(email);

  let customer = findCustomerByEmail(email);
  const now = new Date().toISOString();
  if (!customer) {
    const id = crypto.randomUUID();
    const displayName = (name && name.trim()) || email.split('@')[0] || 'Customer';
    db.prepare(
      `INSERT INTO customers (id, name, email, password_hash, login_count, last_login_at, created_at)
       VALUES (?, ?, ?, '', 1, ?, ?)`
    ).run(id, displayName, email, now, now);
    customer = findCustomerById(id);
  } else {
    db.prepare(
      `UPDATE customers SET login_count = login_count + 1, last_login_at = ? WHERE id = ?`
    ).run(now, customer.id);
    customer = findCustomerById(customer.id);
  }

  db.prepare(
    `INSERT INTO login_logs (id, customer_id, email, event, user_agent, created_at)
     VALUES (?, ?, ?, 'otp_login', ?, ?)`
  ).run(crypto.randomUUID(), customer.id, email, String(userAgent || '').slice(0, 120), now);

  return customer;
}

export function findOrCreateGoogleCustomer({ email, name, userAgent }) {
  let customer = findCustomerByEmail(email);
  const now = new Date().toISOString();
  if (!customer) {
    const id = crypto.randomUUID();
    const displayName = (name && name.trim()) || email.split('@')[0] || 'Google User';
    db.prepare(
      `INSERT INTO customers (id, name, email, password_hash, login_count, last_login_at, created_at)
       VALUES (?, ?, ?, '', 1, ?, ?)`
    ).run(id, displayName, email, now, now);
    customer = findCustomerById(id);
  } else {
    db.prepare(
      `UPDATE customers SET login_count = login_count + 1, last_login_at = ? WHERE id = ?`
    ).run(now, customer.id);
    customer = findCustomerById(customer.id);
  }

  db.prepare(
    `INSERT INTO login_logs (id, customer_id, email, event, user_agent, created_at)
     VALUES (?, ?, ?, 'google_login', ?, ?)`
  ).run(crypto.randomUUID(), customer.id, email, String(userAgent || '').slice(0, 120), now);

  return customer;
}

export function recordRepair({
  customerId,
  customerEmail,
  fileName,
  format,
  fileSizeBytes,
  status,
  sheetsRecovered,
}) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO repair_logs (id, customer_id, customer_email, file_name, format, file_size_bytes, status, sheets_recovered, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    customerId ?? null,
    customerEmail ?? 'guest',
    fileName,
    format,
    fileSizeBytes,
    status,
    sheetsRecovered,
    now
  );
  return { id, createdAt: now };
}
