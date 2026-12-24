'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

function openDb(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));
  initMeta(db);
  return db;
}

function initMeta(db) {
  const insert = db.prepare('INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)');
  insert.run('schema_version', '1');
  insert.run('sync_seq', '0');
  insert.run('last_timestamp_ms', String(Date.now()));
}

function getMeta(db, key, fallback = null) {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

function setMeta(db, key, value) {
  db.prepare(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, String(value));
}

// ساعت منطقی سرور: هر بار یک میلی‌ثانیه جلوتر از آخرین زمان صادرشده.
// این کار باعث می‌شود updated_at همه‌ی تغییرات اکیداً صعودی باشد و pull با since هیچ تغییری را از دست ندهد.
function nowIso(db) {
  const last = Number(getMeta(db, 'last_timestamp_ms', '0')) || 0;
  const t = Math.max(Date.now(), last + 1);
  setMeta(db, 'last_timestamp_ms', String(t));
  return new Date(t).toISOString();
}

function serverTimeIso(db) {
  const last = Number(getMeta(db, 'last_timestamp_ms', '0')) || 0;
  return new Date(Math.max(last, Date.now())).toISOString();
}

function nextSyncSeq(db) {
  const n = (Number(getMeta(db, 'sync_seq', '0')) || 0) + 1;
  setMeta(db, 'sync_seq', String(n));
  return n;
}

function getSyncSeq(db) {
  return Number(getMeta(db, 'sync_seq', '0')) || 0;
}

function closeDb(db) {
  try {
    if (db && db.open) db.close();
  } catch (_) {
    /* ignore */
  }
}

module.exports = {
  openDb,
  getMeta,
  setMeta,
  nowIso,
  serverTimeIso,
  nextSyncSeq,
  getSyncSeq,
  closeDb,
};
