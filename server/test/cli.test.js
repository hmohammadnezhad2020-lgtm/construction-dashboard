'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const Database = require('better-sqlite3');

const SERVER_ROOT = path.resolve(__dirname, '..');
const CREATE_ADMIN = path.join(SERVER_ROOT, 'scripts', 'create-admin.js');

function runNode(args, { cwd = SERVER_ROOT, env = {} } = {}) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      args,
      { cwd, env: { ...process.env, ...env }, encoding: 'utf8', windowsHide: true },
      (error, stdout, stderr) => {
        resolve({ code: error && typeof error.code === 'number' ? error.code : error ? 1 : 0, stdout, stderr });
      }
    );
  });
}

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('create-admin CLI creates an active manager with bcrypt password and no secret leakage', async () => {
  const dir = tmpDir('projectyar-cli-test-');
  const dbPath = path.join(dir, 'cli.db');
  const env = { DB_PATH: dbPath, BCRYPT_ROUNDS: '4', NODE_ENV: 'test' };
  const password = 'CliSecretPass!2026';
  try {
    const res = await runNode(
      [
        CREATE_ADMIN,
        '--username',
        'rootadmin',
        '--name',
        'مدیر ارشد',
        '--password',
        password,
        '--telegram-id',
        '@root_tg',
        '--bale-id',
        'bale-root-1',
      ],
      { env }
    );
    assert.equal(res.code, 0, res.stderr);
    assert.ok(!res.stdout.includes(password), 'password must not be printed');
    assert.ok(!res.stderr.includes(password), 'password must not be printed');
    assert.ok(!/\$2[aby]\$/.test(res.stdout + res.stderr), 'hash must not be printed');
    assert.match(res.stdout, /rootadmin/);

    assert.ok(fs.existsSync(dbPath));
    const db = new Database(dbPath, { readonly: true });
    try {
      assert.equal(db.pragma('integrity_check', { simple: true }), 'ok');
      const row = db.prepare('SELECT * FROM users').get();
      assert.equal(row.username, 'rootadmin');
      assert.equal(row.name, 'مدیر ارشد');
      assert.equal(row.role, 'manager');
      assert.equal(row.active, 1);
      assert.equal(row.telegram_id, '@root_tg');
      assert.equal(row.bale_id, 'bale-root-1');
      assert.ok(!String(row.password_hash).includes(password));
      assert.match(row.password_hash, /^\$2[aby]\$0?4\$/);
    } finally {
      db.close();
    }

    // رمز ذخیره‌شده واقعاً با bcrypt قابل تأیید است
    const bcrypt = require('bcryptjs');
    const db2 = new Database(dbPath, { readonly: true });
    const storedHash = db2.prepare("SELECT password_hash FROM users WHERE username = 'rootadmin'").get().password_hash;
    db2.close();
    assert.equal(await bcrypt.compare(password, storedHash), true);
    assert.equal(await bcrypt.compare('WrongPass123!', storedHash), false);

    // اجرای دوباره با همان نام کاربری خطا می‌دهد و رمز را افشا نمی‌کند
    const dup = await runNode(
      [CREATE_ADMIN, '--username', 'rootadmin', '--name', 'تکراری', '--password', password],
      { env }
    );
    assert.notEqual(dup.code, 0);
    assert.ok(!dup.stdout.includes(password));
    assert.ok(!dup.stderr.includes(password));
    assert.match(dup.stderr, /rootadmin|ثبت|قبلاً/);

    // اعتبارسنجی: رمز کوتاه رد می‌شود
    const weak = await runNode([CREATE_ADMIN, '--username', 'weakadmin', '--name', 'ضعیف', '--password', '123'], { env });
    assert.notEqual(weak.code, 0);
    assert.ok(!weak.stdout.includes('123') || !/رمز.*موفق/.test(weak.stdout));

    // --help
    const help = await runNode([CREATE_ADMIN, '--help']);
    assert.equal(help.code, 0);
    assert.match(help.stdout, /--username/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('create-admin CLI works without JWT secret and with environment variables', async () => {
  const dir = tmpDir('projectyar-cli-env-test-');
  const dbPath = path.join(dir, 'cli-env.db');
  const password = 'EnvAdminPass!2026';
  try {
    const res = await runNode([CREATE_ADMIN], {
      env: {
        DB_PATH: dbPath,
        BCRYPT_ROUNDS: '4',
        ADMIN_USERNAME: 'envadmin',
        ADMIN_NAME: 'مدیر محیطی',
        ADMIN_PASSWORD: password,
        JWT_SECRET: '',
      },
    });
    assert.equal(res.code, 0, res.stderr);
    assert.ok(!res.stdout.includes(password));
    const db = new Database(dbPath, { readonly: true });
    try {
      const row = db.prepare("SELECT username, role, active FROM users WHERE username = 'envadmin'").get();
      assert.equal(row.role, 'manager');
      assert.equal(row.active, 1);
    } finally {
      db.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('backup-manual CLI creates a valid backup and prints only safe info', async () => {
  const dir = tmpDir('projectyar-backup-cli-test-');
  const dbPath = path.join(dir, 'manual.db');
  const backupDir = path.join(dir, 'backups');
  try {
    const res = await runNode([path.join(SERVER_ROOT, 'scripts', 'backup-manual.js')], {
      env: { DB_PATH: dbPath, BACKUP_DIR: backupDir, BCRYPT_ROUNDS: '4', JWT_SECRET: 'x'.repeat(48) },
    });
    assert.equal(res.code, 0, res.stderr);
    const files = fs.readdirSync(backupDir).filter((n) => /^projectyar-.*\.db$/.test(n));
    assert.equal(files.length, 1);
    assert.ok(res.stdout.includes(files[0]));
    const copy = new Database(path.join(backupDir, files[0]), { readonly: true });
    try {
      assert.equal(copy.pragma('integrity_check', { simple: true }), 'ok');
      assert.ok(copy.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='activities'").get());
    } finally {
      copy.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('init-env generates .env with a strong random secret and never overwrites it', async () => {
  const dir = tmpDir('projectyar-init-env-test-');
  try {
    fs.mkdirSync(path.join(dir, 'scripts'));
    fs.copyFileSync(path.join(SERVER_ROOT, 'scripts', 'init-env.js'), path.join(dir, 'scripts', 'init-env.js'));
    fs.copyFileSync(path.join(SERVER_ROOT, '.env.example'), path.join(dir, '.env.example'));

    const first = await runNode([path.join(dir, 'scripts', 'init-env.js')], { cwd: dir, env: { JWT_SECRET: '' } });
    assert.equal(first.code, 0, first.stderr);
    const envPath = path.join(dir, '.env');
    assert.ok(fs.existsSync(envPath));
    const content = fs.readFileSync(envPath, 'utf8');
    const m = content.match(/^JWT_SECRET=(.+)$/m);
    assert.ok(m);
    const secret = m[1].trim();
    assert.equal(secret.length, 96);
    assert.match(secret, /^[0-9a-f]{96}$/);
    assert.ok(!/change[-_ ]?me/i.test(secret));
    assert.ok(!first.stdout.includes(secret), 'secret must not be echoed');
    // سایر تنظیمات از نمونه آمده‌اند
    assert.match(content, /^PORT=3000$/m);
    assert.match(content, /^BACKUP_KEEP=30$/m);
    assert.match(content, /^BACKUP_INTERVAL_HOURS=24$/m);

    // اجرای دوباره فایل را تغییر نمی‌دهد
    const before = fs.readFileSync(envPath, 'utf8');
    const second = await runNode([path.join(dir, 'scripts', 'init-env.js')], { cwd: dir, env: { JWT_SECRET: '' } });
    assert.equal(second.code, 0, second.stderr);
    assert.equal(fs.readFileSync(envPath, 'utf8'), before);
    assert.match(second.stdout, /وجود دارد/);

    // خروجی init-env با validateServerConfig معتبر است
    const { validateServerConfig, loadConfig } = require('../src/config');
    assert.deepEqual(validateServerConfig(loadConfig({ NODE_ENV: 'production', JWT_SECRET: secret })), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
