'use strict';

const { getMeta, setMeta } = require('./db');
const {
  DEFAULT_GROUP_LABEL,
  defaultStateExtra,
  normalizeStateExtra,
} = require('./model');

// بخش‌های غیرفعالیتی مدل داشبورد (settings, franchises, disciplines, tasks) در meta.state_extra نگهداری می‌شوند
function ensureStateExtra(db) {
  if (!getMeta(db, 'state_extra')) {
    setMeta(db, 'state_extra', JSON.stringify(defaultStateExtra()));
  }
}

function readStateExtra(db) {
  ensureStateExtra(db);
  let parsed = null;
  try {
    parsed = JSON.parse(getMeta(db, 'state_extra', '{}'));
  } catch (_) {
    parsed = null;
  }
  if (!parsed || typeof parsed !== 'object') parsed = {};
  const def = defaultStateExtra();
  return {
    settings: { groupLabel: { ...DEFAULT_GROUP_LABEL } },
    franchises: Array.isArray(parsed.franchises) && parsed.franchises.length ? parsed.franchises : def.franchises,
    disciplines: Array.isArray(parsed.disciplines) && parsed.disciplines.length ? parsed.disciplines : def.disciplines,
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
  };
}

function writeStateExtra(db, extra) {
  const normalized = normalizeStateExtra(extra, { nowIsoStr: new Date().toISOString() });
  setMeta(db, 'state_extra', JSON.stringify(normalized));
  return normalized;
}

module.exports = { ensureStateExtra, readStateExtra, writeStateExtra };
