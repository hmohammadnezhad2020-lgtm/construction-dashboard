'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { setMeta, getMeta } = require('./db');

const BACKUP_FILE_RE = /^projectyar-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-\d{3}\.db$/;

function pad(n, len = 2) {
  return String(n).padStart(len, '0');
}

function formatStampUtc(ms) {
  const d = new Date(ms);
  return (
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` +
    `_${pad(d.getUTCHours())}-${pad(d.getUTCMinutes())}-${pad(d.getUTCSeconds())}-${pad(d.getUTCMilliseconds(), 3)}`
  );
}

function createBackupManager({ db, backupDir, keep = 30, intervalHours = 24, logger = console, backupOnStart = true }) {
  fs.mkdirSync(backupDir, { recursive: true });
  let currentJob = null;
  let timer = null;

  function listBackupNames() {
    let names;
    try {
      names = fs.readdirSync(backupDir);
    } catch (_) {
      return [];
    }
    // نام‌ها با زمان UTC ساخته می‌شوند و مرتب‌سازی الفبایی همان ترتیب زمانی است
    return names.filter((n) => BACKUP_FILE_RE.test(n)).sort((a, b) => a.localeCompare(b));
  }

  function pruneBackups() {
    const names = listBackupNames();
    const removeCount = Math.max(0, names.length - keep);
    const removed = [];
    for (let i = 0; i < removeCount; i += 1) {
      const name = names[i];
      try {
        fs.unlinkSync(path.join(backupDir, name));
        removed.push(name);
      } catch (err) {
        logger.warn(`[backup] حذف پشتیبان قدیمی ناموفق بود: ${err.message}`);
      }
    }
    return removed;
  }

  function uniqueDestination(nowMs) {
    let ms = nowMs;
    for (let i = 0; i < 10000; i += 1) {
      const name = `projectyar-${formatStampUtc(ms)}.db`;
      const dest = path.join(backupDir, name);
      if (!fs.existsSync(dest)) return { name, dest };
      ms += 1;
    }
    return { name: `projectyar-${formatStampUtc(Date.now())}-${Math.floor(Math.random() * 1000)}.db`, dest: '' };
  }

  async function createBackup(reason = 'manual') {
    if (currentJob) return currentJob;
    currentJob = (async () => {
      const { name, dest } = uniqueDestination(Date.now());
      const target = dest || path.join(backupDir, name);
      await db.backup(target);
      const removed = pruneBackups();
      const finishedAt = new Date().toISOString();
      try {
        setMeta(db, 'last_backup_at', finishedAt);
      } catch (_) {
        /* ثبت متادیتا نباید موفقیت پشتیبان را زیر سؤال ببرد */
      }
      let size = 0;
      try {
        size = fs.statSync(target).size;
      } catch (_) {
        size = 0;
      }
      if (logger && typeof logger.info === 'function') {
        logger.info(`[backup] پشتیبان ساخته شد (${reason}): ${name} — ${size} بایت — حذف‌شده‌های قدیمی: ${removed.length}`);
      }
      return { name, path: target, size, reason, createdAt: finishedAt, removed };
    })();
    try {
      return await currentJob;
    } finally {
      currentJob = null;
    }
  }

  function listBackups() {
    return listBackupNames().map((name) => {
      const filePath = path.join(backupDir, name);
      let st = null;
      try {
        st = fs.statSync(filePath);
      } catch (_) {
        st = null;
      }
      return {
        name,
        path: filePath,
        size: st ? st.size : 0,
        mtimeMs: st ? st.mtimeMs : 0,
        mtimeIso: st ? new Date(st.mtimeMs).toISOString() : null,
      };
    });
  }

  function lastBackup() {
    const all = listBackups();
    return all.length ? all[all.length - 1] : null;
  }

  function isDue(now = Date.now()) {
    const last = lastBackup();
    if (!last) return true;
    const intervalMs = intervalHours * 3600 * 1000;
    return now - last.mtimeMs >= intervalMs;
  }

  async function maybeBackup(reason = 'schedule') {
    if (!isDue()) return { skipped: true, reason: 'not_due', lastBackup: lastBackup() };
    return createBackup(reason);
  }

  function startSchedule() {
    if (timer) return timer;
    const intervalMs = intervalHours * 3600 * 1000;
    const checkEvery = Math.min(60 * 60 * 1000, Math.max(1000, Math.floor(intervalMs / 4)));
    const tick = () => {
      maybeBackup('schedule')
        .then((res) => {
          if (res && res.skipped && logger && typeof logger.debug === 'function') {
            logger.debug('[backup] هنوز زمان پشتیبان‌گیری روزانه نرسیده است.');
          }
        })
        .catch((err) => {
          if (logger && typeof logger.error === 'function') logger.error(`[backup] پشتیبان‌گیری خودکار ناموفق بود: ${err.message}`);
        });
    };
    if (backupOnStart) tick();
    timer = setInterval(tick, checkEvery);
    if (typeof timer.unref === 'function') timer.unref();
    return timer;
  }

  function stopSchedule() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  async function waitForIdle() {
    if (currentJob) {
      try {
        await currentJob;
      } catch (_) {
        /* ignore */
      }
    }
  }

  return {
    backupDir,
    keep,
    intervalHours,
    listBackups,
    lastBackup,
    isDue,
    createBackup,
    pruneBackups,
    maybeBackup,
    startSchedule,
    stopSchedule,
    waitForIdle,
    getLastBackupAt: () => getMeta(db, 'last_backup_at', '') || '',
  };
}

module.exports = { createBackupManager, BACKUP_FILE_RE, formatStampUtc };
