'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { loadConfig, validateServerConfig } = require('./config');
const { openDb, closeDb } = require('./db');
const { createBackupManager } = require('./backup');
const { createApp } = require('./app');

function main() {
  const config = loadConfig(process.env);
  const errors = validateServerConfig(config);
  if (!fs.existsSync(path.join(config.dashboardDir, 'index.html'))) {
    errors.push(`پوشه‌ی داشبورد پیدا نشد: ${config.dashboardDir}`);
  }
  if (errors.length) {
    console.error('پیکربندی سرور نامعتبر است:');
    for (const e of errors) console.error(' - ' + e);
    console.error('راهنما: در ویندوز run.bat را اجرا کنید، یا در لینوکس: npm run init-env && npm start');
    process.exit(1);
  }

  let db;
  try {
    db = openDb(config.dbPath);
  } catch (err) {
    console.error('باز کردن پایگاه داده ناموفق بود: ' + (err && err.message ? err.message : err));
    process.exit(1);
  }

  let backupManager;
  try {
    backupManager = createBackupManager({
      db,
      backupDir: config.backupDir,
      keep: config.backupKeep,
      intervalHours: config.backupIntervalHours,
      backupOnStart: config.backupOnStart,
      logger: console,
    });
  } catch (err) {
    console.error('آماده‌سازی پشتیبان‌گیری ناموفق بود: ' + (err && err.message ? err.message : err));
    closeDb(db);
    process.exit(1);
  }

  let app;
  try {
    app = createApp({ config, db, backupManager, logger: console });
  } catch (err) {
    console.error('راه‌اندازی برنامه ناموفق بود: ' + (err && err.message ? err.message : err));
    closeDb(db);
    process.exit(1);
  }

  const server = app.listen(config.port, config.host, () => {
    const hostForUrl = config.host === '0.0.0.0' || config.host === '::' ? '127.0.0.1' : config.host;
    console.log(`سرور پروژه‌یار روی http://${hostForUrl}:${config.port} اجرا شد.`);
    console.log(`داشبورد: http://${hostForUrl}:${config.port}/dashboard/  |  سلامت: http://${hostForUrl}:${config.port}/api/health`);
    console.log(`پایگاه داده: ${config.dbPath}`);
    console.log(`پشتیبان‌گیری خودکار هر ${config.backupIntervalHours} ساعت در ${config.backupDir} (نگهداری ${config.backupKeep} نسخه‌ی آخر)`);
    backupManager.startSchedule();
  });

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      console.error(`پورت ${config.port} در حال استفاده است. مقدار PORT را در server/.env تغییر دهید.`);
    } else {
      console.error('خطای سرور HTTP: ' + (err && err.message ? err.message : err));
    }
    backupManager.stopSchedule();
    closeDb(db);
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`دریافت سیگنال ${signal}؛ در حال خاموشی تمیز...`);
    backupManager.stopSchedule();
    server.close(async () => {
      try {
        await backupManager.waitForIdle();
      } catch (_) {
        /* ignore */
      }
      closeDb(db);
      process.exit(0);
    });
    const force = setTimeout(() => {
      closeDb(db);
      process.exit(0);
    }, 5000);
    if (typeof force.unref === 'function') force.unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (require.main === module) main();

module.exports = { main };
