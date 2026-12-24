'use strict';

const path = require('node:path');
const dotenv = require('dotenv');

const SERVER_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(SERVER_ROOT, '..');

// فایل .env فقط از ریشه‌ی پوشه‌ی server خوانده می‌شود و مقدارهای موجود در process.env را بازنویسی نمی‌کند.
try {
  dotenv.config({ path: path.join(SERVER_ROOT, '.env'), quiet: true });
} catch (_) {
  /* اگر dotenv نتواند فایل را بخواند، مقادیر محیطی همین‌طور استفاده می‌شوند */
}

function parseNumber(value, fallback, { min = -Infinity, max = Infinity, integer = false } = {}) {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return fallback;
  return integer ? Math.trunc(n) : n;
}

function parseBoolean(value, fallback) {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  const v = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(v)) return true;
  if (['0', 'false', 'no', 'off'].includes(v)) return false;
  return fallback;
}

function resolveFromServerRoot(p) {
  return path.isAbsolute(p) ? path.normalize(p) : path.resolve(SERVER_ROOT, p);
}

function parseTrustProxy(value) {
  if (value === undefined || value === null || String(value).trim() === '') return 'loopback';
  const v = String(value).trim();
  if (v.toLowerCase() === 'false') return false;
  if (v.toLowerCase() === 'true') return true;
  if (/^\d+$/.test(v)) return Number(v);
  return v;
}

function loadConfig(env = process.env) {
  const config = {
    env: env.NODE_ENV || 'development',
    isProduction: String(env.NODE_ENV || 'development') === 'production',
    port: parseNumber(env.PORT, 3000, { min: 1, max: 65535, integer: true }),
    host: String(env.HOST || '127.0.0.1').trim() || '127.0.0.1',
    jwtSecret: String(env.JWT_SECRET || ''),
    jwtExpiresIn: String(env.JWT_EXPIRES_IN || '12h').trim() || '12h',
    jwtIssuer: 'projectyar-server',
    jwtAudience: 'projectyar',
    dbPath: resolveFromServerRoot(String(env.DB_PATH || './data/projectyar.db')),
    backupDir: resolveFromServerRoot(String(env.BACKUP_DIR || './backups')),
    backupIntervalHours: parseNumber(env.BACKUP_INTERVAL_HOURS, 24, { min: 0.0001, max: 24 * 30 }),
    backupKeep: parseNumber(env.BACKUP_KEEP, 30, { min: 1, max: 1000, integer: true }),
    backupOnStart: parseBoolean(env.BACKUP_ON_START, true),
    dashboardDir: resolveFromServerRoot(String(env.DASHBOARD_DIR || '../dashboard')),
    bcryptRounds: parseNumber(env.BCRYPT_ROUNDS, 10, { min: 4, max: 15, integer: true }),
    loginRateLimitMax: parseNumber(env.LOGIN_RATE_LIMIT_MAX, 10, { min: 1, max: 10000, integer: true }),
    loginRateLimitWindowMinutes: parseNumber(env.LOGIN_RATE_LIMIT_WINDOW_MIN, 15, { min: 0.01, max: 24 * 60 }),
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    apiBodyLimit: String(env.API_BODY_LIMIT || '10mb').trim() || '10mb',
    logRequests: parseBoolean(env.LOG_REQUESTS, true),
    bcryptDummyHash: null, // در صورت نیاز در لایه‌ی احراز هویت ساخته می‌شود
  };
  // مقدارهای تست/توسعه‌ای که در .env واقعی استفاده نمی‌شوند
  config.serverRoot = SERVER_ROOT;
  config.repoRoot = REPO_ROOT;
  return config;
}

function validateServerConfig(config) {
  const errors = [];
  if (!config.jwtSecret) {
    errors.push('JWT_SECRET تنظیم نشده است. فایل server/.env را از روی .env.example بسازید و یک کلید تصادفی دست‌کم ۳۲ کاراکتری قرار دهید.');
  } else if (Buffer.byteLength(config.jwtSecret, 'utf8') < 32) {
    errors.push('JWT_SECRET باید دست‌کم ۳۲ بایت (کاراکتر) باشد.');
  } else if (/change[-_ ]?me/i.test(config.jwtSecret)) {
    errors.push('JWT_SECRET هنوز مقدار نمونه است؛ با اجرای npm run init-env یا ساخت کلید تصادفی آن را تغییر دهید.');
  } else if (config.isProduction && /example|secret/i.test(config.jwtSecret)) {
    errors.push('JWT_SECRET در محیط production نباید مقدار نمونه باشد؛ یک کلید تصادفی جدید بسازید.');
  }
  if (config.bcryptRounds < 4 || config.bcryptRounds > 15) {
    errors.push('BCRYPT_ROUNDS باید بین ۴ و ۱۵ باشد.');
  }
  return errors;
}

module.exports = {
  SERVER_ROOT,
  REPO_ROOT,
  loadConfig,
  validateServerConfig,
};
