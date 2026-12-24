'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { loadConfig } = require('../src/config');
const { openDb, closeDb } = require('../src/db');
const { createApp } = require('../src/app');
const { createUsersService } = require('../src/users');
const { createBackupManager } = require('../src/backup');

const DASHBOARD_DIR = path.resolve(__dirname, '..', '..', 'dashboard');

function createCaptureLogger() {
  const lines = [];
  const push = (prefix) => (msg) => lines.push(prefix + String(msg));
  return {
    lines,
    info: push('INFO '),
    warn: push('WARN '),
    error: push('ERROR '),
    debug: push('DEBUG '),
  };
}

async function startTestServer(overrides = {}) {
  const dir = overrides.dir || fs.mkdtempSync(path.join(os.tmpdir(), 'projectyar-server-test-'));
  const env = {
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-' + 'x'.repeat(48),
    DB_PATH: path.join(dir, 'test.db'),
    BACKUP_DIR: path.join(dir, 'backups'),
    DASHBOARD_DIR,
    BCRYPT_ROUNDS: '4',
    LOGIN_RATE_LIMIT_MAX: '100',
    LOGIN_RATE_LIMIT_WINDOW_MIN: '15',
    BACKUP_ON_START: 'false',
    LOG_REQUESTS: 'true',
    ...(overrides.env || {}),
  };
  const config = loadConfig(env);
  const db = openDb(config.dbPath);
  const logger = overrides.logger || createCaptureLogger();
  const backupManager = createBackupManager({
    db,
    backupDir: config.backupDir,
    keep: config.backupKeep,
    intervalHours: config.backupIntervalHours,
    logger,
    backupOnStart: false,
  });
  const app = createApp({ config, db, backupManager, logger });
  const server = await new Promise((resolve, reject) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
    s.on('error', reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const usersService = createUsersService({ db, config });

  async function request(pathname, { method = 'GET', token, body, headers = {} } = {}) {
    const h = { ...headers };
    if (token) h.Authorization = `Bearer ${token}`;
    let payload;
    if (body !== undefined) {
      h['Content-Type'] = h['Content-Type'] || 'application/json';
      payload = typeof body === 'string' ? body : JSON.stringify(body);
    }
    const res = await fetch(baseUrl + pathname, { method, headers: h, body: payload, redirect: 'manual' });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch (_) {
      json = null;
    }
    return { status: res.status, headers: res.headers, text, json };
  }

  async function login(username, password) {
    const r = await request('/api/auth/login', { method: 'POST', body: { username, password } });
    if (r.status !== 200) throw new Error('login failed for ' + username + ': ' + JSON.stringify(r.json));
    return r.json.token;
  }

  const admin = await usersService.createUser({
    username: 'admin',
    name: 'مدیر تست',
    password: 'AdminPass123!',
    role: 'manager',
  });
  const editor = await usersService.createUser({
    username: 'editor',
    name: 'ویرایشگر تست',
    password: 'EditorPass123!',
    role: 'editor',
    allowedUnits: ['wtpg'],
  });
  const viewer = await usersService.createUser({
    username: 'viewer',
    name: 'بیننده تست',
    password: 'ViewerPass123!',
    role: 'viewer',
  });
  const tokens = {
    admin: await login('admin', 'AdminPass123!'),
    editor: await login('editor', 'EditorPass123!'),
    viewer: await login('viewer', 'ViewerPass123!'),
  };

  async function close() {
    backupManager.stopSchedule();
    await new Promise((resolve) => server.close(resolve));
    try {
      await backupManager.waitForIdle();
    } catch (_) {
      /* ignore */
    }
    closeDb(db);
    if (!overrides.keepDir) fs.rmSync(dir, { recursive: true, force: true });
  }

  return {
    dir,
    env,
    config,
    db,
    app,
    server,
    backupManager,
    logger,
    usersService,
    baseUrl,
    request,
    login,
    tokens,
    admin,
    editor,
    viewer,
    close,
  };
}

async function waitFor(fn, { timeout = 5000, interval = 25, label = 'condition' } = {}) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, interval));
  }
  throw new Error('timeout waiting for ' + label);
}

module.exports = { startTestServer, createCaptureLogger, waitFor, DASHBOARD_DIR };
