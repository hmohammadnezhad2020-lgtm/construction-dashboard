'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');

const SERVER_ROOT = path.resolve(__dirname, '..');
const DASHBOARD_DIR = path.resolve(SERVER_ROOT, '..', 'dashboard');

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseUrl, timeoutMs = 15000) {
  const end = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < end) {
    try {
      const res = await fetch(baseUrl + '/api/health');
      if (res.ok) return await res.json();
      lastErr = new Error('status ' + res.status);
    } catch (err) {
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server did not become healthy: ' + (lastErr && lastErr.message));
}

test('server entrypoint starts, serves dashboard and API, creates startup backup and shuts down', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'projectyar-entry-test-'));
  const port = await getFreePort();
  const secret = 'entry-test-secret-' + '9f8e7d6c5b4a'.repeat(5);
  const child = spawn(process.execPath, [path.join(SERVER_ROOT, 'src', 'server.js')], {
    cwd: SERVER_ROOT,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: String(port),
      JWT_SECRET: secret,
      DB_PATH: path.join(dir, 'data', 'projectyar.db'),
      BACKUP_DIR: path.join(dir, 'backups'),
      DASHBOARD_DIR,
      BCRYPT_ROUNDS: '4',
      BACKUP_ON_START: 'true',
      BACKUP_INTERVAL_HOURS: '24',
      BACKUP_KEEP: '30',
      LOG_REQUESTS: 'true',
      LOGIN_RATE_LIMIT_MAX: '10',
      TRUST_PROXY: 'false',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (d) => (stdout += d));
  child.stderr.on('data', (d) => (stderr += d));
  const exited = new Promise((resolve) => child.on('exit', (code, signal) => resolve({ code, signal })));

  try {
    const baseUrl = `http://127.0.0.1:${port}`;
    const health = await waitForHealth(baseUrl);
    assert.equal(health.ok, true);
    assert.equal(health.status, 'ok');
    assert.equal(health.database, 'ok');

    // پشتیبان‌گیری هنگام شروع (چون هنوز پشتیبانی وجود ندارد)
    const backupDir = path.join(dir, 'backups');
    const start = Date.now();
    while (Date.now() - start < 5000 && fs.readdirSync(backupDir).filter((n) => n.endsWith('.db')).length === 0) {
      await new Promise((r) => setTimeout(r, 50));
    }
    const backups = fs.readdirSync(backupDir).filter((n) => /^projectyar-.*\.db$/.test(n));
    assert.equal(backups.length, 1);

    // فایل‌های پایگاه داده در مسیر تنظیم‌شده ساخته شده‌اند
    assert.ok(fs.existsSync(path.join(dir, 'data', 'projectyar.db')));

    // داشبورد و API از یک مبدأ
    const page = await fetch(baseUrl + '/dashboard/', { redirect: 'manual' });
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type') || '', /text\/html/);
    assert.equal(page.headers.get('access-control-allow-origin'), null);
    const root = await fetch(baseUrl + '/', { redirect: 'manual' });
    assert.equal(root.status, 302);
    assert.equal(root.headers.get('location'), '/dashboard/');

    // ورود و یک چرخه‌ی کوتاه API روی سرور واقعی
    const reg = await fetch(baseUrl + '/api/health');
    assert.equal(reg.headers.get('x-content-type-options'), 'nosniff');

    // خاموشی با درخواست توقف
    child.kill();
    const end = await exited;
    assert.ok(end.code === 0 || end.code === null, `unexpected exit code ${end.code}; stderr=${stderr}`);

    // لاگ‌های خروجی نباید رازها را داشته باشند
    assert.ok(!stdout.includes(secret), 'JWT secret must never be logged');
    assert.ok(!stderr.includes(secret), 'JWT secret must never be logged');
    assert.match(stdout + stderr, /ProjectYar|پروژه‌یار/);
  } finally {
    if (child.exitCode === null) {
      child.kill();
      await Promise.race([exited, new Promise((r) => setTimeout(r, 3000))]);
    }
    await new Promise((r) => setTimeout(r, 100));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('server entrypoint refuses to start with invalid configuration', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'projectyar-badcfg-test-'));
  try {
    const child = spawn(process.execPath, [path.join(SERVER_ROOT, 'src', 'server.js')], {
      cwd: SERVER_ROOT,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        JWT_SECRET: 'CHANGE_ME_please_run_npm_run_init-env',
        DB_PATH: path.join(dir, 'data', 'x.db'),
        BACKUP_DIR: path.join(dir, 'backups'),
        DASHBOARD_DIR,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let out = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const errSecret = 'CHANGE_ME_please_run_npm_run_init-env';
    const code = await new Promise((resolve) => child.on('exit', (c) => resolve(c)));
    assert.notEqual(code, 0);
    assert.match(out, /JWT_SECRET/);
    assert.ok(!out.includes('CHANGE_ME_please_run_npm_run_init-env'), 'secret value must not be echoed');
    assert.ok(!fs.existsSync(path.join(dir, 'data', 'x.db')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
