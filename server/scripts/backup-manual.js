'use strict';

// ساخت فوری یک پشتیبان دستی از پایگاه داده (بدون نیاز به اجرای سرور)
const { loadConfig } = require('../src/config');
const { openDb, closeDb } = require('../src/db');
const { createBackupManager } = require('../src/backup');

async function main() {
  const config = loadConfig(process.env);
  const db = openDb(config.dbPath);
  try {
    const manager = createBackupManager({
      db,
      backupDir: config.backupDir,
      keep: config.backupKeep,
      intervalHours: config.backupIntervalHours,
      logger: { info() {}, debug() {}, warn: (m) => console.warn(m), error: (m) => console.error(m) },
      backupOnStart: false,
    });
    const res = await manager.createBackup('manual');
    console.log(`پشتیبان ساخته شد: ${res.name} (${res.size} بایت) — حذف‌شده‌های قدیمی: ${res.removed.length}`);
    console.log('مسیر: ' + res.path);
  } finally {
    closeDb(db);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('خطا: ' + (err && err.message ? err.message : err));
    process.exitCode = 1;
  });
}

module.exports = { main };
