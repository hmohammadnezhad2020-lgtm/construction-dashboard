'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Database = require('better-sqlite3');

const { openDb, closeDb, setMeta, getMeta, getSyncSeq, nowIso, nextSyncSeq } = require('../src/db');
const { createBackupManager, BACKUP_FILE_RE } = require('../src/backup');
const { createUsersService } = require('../src/users');
const { createActivitiesService } = require('../src/activities');
const { loadConfig } = require('../src/config');
const { createCaptureLogger } = require('./helpers');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'projectyar-backup-test-'));
}

test('backup manager creates valid SQLite copies, keeps latest 30 and enforces retention', async () => {
  const dir = makeTempDir();
  const logger = createCaptureLogger();
  const db = openDb(path.join(dir, 'live.db'));
  const backupDir = path.join(dir, 'backups');
  try {
    const config = loadConfig({ NODE_ENV: 'test', JWT_SECRET: 'x'.repeat(48), BCRYPT_ROUNDS: '4' });
    const users = createUsersService({ db, config });
    await users.createUser({ username: 'admin', name: 'مدیر', password: 'AdminPass123!', role: 'manager' });
    const activities = createActivitiesService({ db });
    const admin = { id: 1, username: 'admin', role: 'manager' };
    for (let i = 0; i < 5; i += 1) {
      activities.createActivity({ title: `فعالیت ${i}`, franchiseId: 'wtpg', priority: (i % 3) + 1 }, admin);
    }
    setMeta(db, 'some_key', 'some_value');

    const first = createBackupManager({ db, backupDir, keep: 30, intervalHours: 24, logger, backupOnStart: false });
    const res1 = await first.createBackup('test');
    assert.match(res1.name, BACKUP_FILE_RE);
    assert.equal(res1.removed.length, 0);
    assert.ok(res1.size > 0);
    assert.ok(fs.existsSync(res1.path));
    assert.ok(getMeta(db, 'last_backup_at'));
    assert.equal(first.getLastBackupAt(), getMeta(db, 'last_backup_at'));

    // نسخه‌ی پشتیبان باید یک پایگاه داده‌ی SQLite سالم و کامل باشد
    const copy = new Database(res1.path, { readonly: true, fileMustExist: true });
    try {
      assert.equal(copy.pragma('integrity_check', { simple: true }), 'ok');
      const tables = copy
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((r) => r.name);
      for (const t of ['users', 'activities', 'history', 'meta']) assert.ok(tables.includes(t), `missing table ${t}`);
      assert.equal(copy.prepare('SELECT COUNT(*) AS c FROM users').get().c, 1);
      assert.equal(copy.prepare('SELECT COUNT(*) AS c FROM activities').get().c, 5);
      assert.equal(copy.prepare('SELECT COUNT(*) AS c FROM history').get().c, 5);
      assert.equal(copy.prepare("SELECT value FROM meta WHERE key = 'some_key'").get().value, 'some_value');
      const userRow = copy.prepare('SELECT * FROM users').get();
      assert.match(userRow.password_hash, /^\$2[aby]\$/);
    } finally {
      copy.close();
    }

    // بعد از پشتیبان‌گیری، جلسه‌ی هنوز Due نیست
    assert.equal(first.isDue(Date.now() + 1000), false);
    assert.equal(first.isDue(Date.now() + 25 * 3600 * 1000), true);

    // ۳۵ پشتیبان پشت‌سرهم: فقط ۳۰ نسخه‌ی آخر می‌مانند
    for (let i = 0; i < 34; i += 1) {
      await first.createBackup('test');
    }
    const names = fs.readdirSync(backupDir).filter((n) => BACKUP_FILE_RE.test(n)).sort();
    assert.equal(names.length, 30);
    // جدیدترین نسخه حفظ شده و قدیمی‌ترین‌ها حذف شده‌اند
    assert.ok(names.includes(res1.name) === false);
    assert.ok(names.includes(first.lastBackup().name));
    // فایل‌های غیرمرتبط دست‌نخورده می‌مانند
    fs.writeFileSync(path.join(backupDir, 'notes.txt'), 'keep me');
    await first.createBackup('test');
    assert.ok(fs.existsSync(path.join(backupDir, 'notes.txt')));
    assert.equal(fs.readdirSync(backupDir).filter((n) => BACKUP_FILE_RE.test(n)).length, 30);
    fs.unlinkSync(path.join(backupDir, 'notes.txt'));

    // درخواست‌های هم‌زمان پشتیبان‌گیری یک کار مشترک را به اشتراک می‌گذارند (بدون هم‌پوشانی)
    const [c1, c2, c3] = await Promise.all([first.createBackup('conc'), first.createBackup('conc'), first.createBackup('conc')]);
    assert.equal(c1.name, c2.name);
    assert.equal(c2.name, c3.name);
    assert.equal(first.listBackups().length, 30);

    // لاگ‌ها فقط نام فایل دارند و شامل محتوای پایگاه داده یا رمز نیستند
    const logText = logger.lines.join('\n');
    assert.match(logText, /\[backup\]/);
    assert.ok(!logText.includes('AdminPass123!'));
    assert.ok(!/\$2[aby]\$/.test(logText));
    assert.ok(!logText.includes('some_value'));

    // maybeBackup وقتی نوبت نیست کاری انجام نمی‌دهد
    const skipped = await first.maybeBackup('test');
    assert.equal(skipped.skipped, true);
    assert.equal(skipped.reason, 'not_due');

    // با گذشت زمان (تغییر mtime قدیمی‌ترین/آخرین فایل) دوباره Due می‌شود
    const latestBefore = first.lastBackup();
    const old = Date.now() - 25 * 3600 * 1000;
    fs.utimesSync(latestBefore.path, new Date(old), new Date(old));
    // اگر فایل دیگری جدیدتر باشد lastBackup عوض می‌شود؛ همه را قدیمی می‌کنیم تا شرط due برقرار شود
    for (const b of first.listBackups()) fs.utimesSync(b.path, new Date(old), new Date(old));
    assert.equal(first.isDue(), true);
    const dueRes = await first.maybeBackup('schedule');
    assert.ok(dueRes.name);
    assert.notEqual(dueRes.name, undefined);
    assert.equal(first.listBackups().length, 30);

    // نگهداری قابل تنظیم (مثلاً ۳ نسخه)
    const smallDir = path.join(dir, 'backups-small');
    const small = createBackupManager({ db, backupDir: smallDir, keep: 3, intervalHours: 24, logger, backupOnStart: false });
    for (let i = 0; i < 6; i += 1) await small.createBackup('small');
    assert.equal(small.listBackups().length, 3);

    // برش دستی فایل‌های اضافی
    fs.copyFileSync(small.listBackups()[0].path, path.join(smallDir, 'projectyar-2000-01-01_00-00-00-000.db'));
    const removed = small.pruneBackups();
    assert.equal(removed.length, 1);
    assert.equal(small.listBackups().length, 3);
  } finally {
    closeDb(db);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('backup scheduler starts, runs due backup on start and stops cleanly', async () => {
  const dir = makeTempDir();
  const db = openDb(path.join(dir, 'live.db'));
  try {
    const logger = createCaptureLogger();
    const mgr = createBackupManager({
      db,
      backupDir: path.join(dir, 'backups'),
      keep: 30,
      intervalHours: 24,
      logger,
      backupOnStart: true,
    });
    assert.equal(mgr.isDue(), true);
    mgr.startSchedule();
    const started = Date.now();
    while (mgr.listBackups().length === 0 && Date.now() - started < 5000) {
      await new Promise((r) => setTimeout(r, 20));
    }
    await mgr.waitForIdle();
    assert.equal(mgr.listBackups().length, 1);
    assert.ok(getMeta(db, 'last_backup_at'));
    mgr.stopSchedule();
    // فراخوانی دوباره‌ی stop بی‌خطر است
    mgr.stopSchedule();
  } finally {
    closeDb(db);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('logical clock and sync sequence are strictly increasing', () => {
  const dir = makeTempDir();
  const db = openDb(path.join(dir, 'clock.db'));
  try {
    const times = [];
    for (let i = 0; i < 50; i += 1) times.push(nowIso(db));
    for (let i = 1; i < times.length; i += 1) {
      assert.ok(times[i] > times[i - 1], `timestamps must strictly increase: ${times[i - 1]} vs ${times[i]}`);
    }
    const seqs = [];
    for (let i = 0; i < 10; i += 1) seqs.push(nextSyncSeq(db));
    assert.equal(seqs[0], 1);
    assert.equal(getSyncSeq(db), 10);
    for (let i = 1; i < seqs.length; i += 1) assert.equal(seqs[i], seqs[i - 1] + 1);
  } finally {
    closeDb(db);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
