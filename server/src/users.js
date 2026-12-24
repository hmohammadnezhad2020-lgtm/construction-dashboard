'use strict';

const { ApiError } = require('./errors');
const { nowIso } = require('./db');
const { ROLES, ROLE_LABELS, NORMAL_UNIT_IDS, str, parseJsonArray } = require('./model');
const { hashPassword } = require('./passwords');

const USERNAME_RE = /^[\p{L}\p{N}_.@-]{3,40}$/u;

function normalizeAllowedUnits(raw, fieldName = 'allowedUnits') {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    throw new ApiError(400, `${fieldName} باید آرایه‌ای از شناسه‌ی واحدها باشد.`, 'VALIDATION_ERROR');
  }
  const out = [];
  for (const item of raw) {
    const unit = str(item).trim();
    if (!NORMAL_UNIT_IDS.includes(unit)) {
      throw new ApiError(400, `واحد مجاز «${unit}» معتبر نیست. واحدهای مجاز: ${NORMAL_UNIT_IDS.join('، ')}`, 'VALIDATION_ERROR');
    }
    if (!out.includes(unit)) out.push(unit);
  }
  return out;
}

function normalizeUsername(raw) {
  const username = str(raw).trim();
  if (!USERNAME_RE.test(username)) {
    throw new ApiError(400, 'نام کاربری باید ۳ تا ۴۰ کاراکتر و شامل حروف، رقم یا نویسه‌های _ . @ - باشد.', 'VALIDATION_ERROR');
  }
  return username;
}

function normalizeName(raw) {
  const name = str(raw).trim().slice(0, 100);
  if (!name) throw new ApiError(400, 'نام کاربر الزامی است.', 'VALIDATION_ERROR');
  return name;
}

function normalizeRole(raw) {
  const role = str(raw).trim();
  if (!ROLES.includes(role)) {
    throw new ApiError(400, `نقش باید یکی از ${ROLES.join('، ')} باشد.`, 'VALIDATION_ERROR');
  }
  return role;
}

function normalizeBool(raw, fallback) {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw === 'boolean') return raw;
  if (raw === 1 || raw === 0) return !!raw;
  const v = String(raw).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on', 'فعال'].includes(v)) return true;
  if (['0', 'false', 'no', 'off', 'غیرفعال'].includes(v)) return false;
  return fallback;
}

function userRowToDto(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    role: row.role,
    roleLabel: ROLE_LABELS[row.role] || row.role,
    telegramId: row.telegram_id || '',
    baleId: row.bale_id || '',
    allowedUnits: parseJsonArray(row.allowed_units),
    active: !!row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeContactId(raw, max = 64) {
  return str(raw, '').trim().slice(0, max);
}

function createUsersService({ db, config }) {
  function getRowById(id) {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id) || null;
  }

  function getRowByUsername(username) {
    return db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(username) || null;
  }

  function assertUsernameFree(username, exceptId = null) {
    const existing = getRowByUsername(username);
    if (existing && existing.id !== exceptId) {
      throw new ApiError(409, 'این نام کاربری قبلاً ثبت شده است.', 'USERNAME_TAKEN');
    }
  }

  function countActiveManagers(exceptId = null) {
    const row = db
      .prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'manager' AND active = 1 AND id != ?")
      .get(exceptId == null ? -1 : exceptId);
    return row.c;
  }

  function listUsers() {
    return db.prepare('SELECT * FROM users ORDER BY id ASC').all().map(userRowToDto);
  }

  function getUser(id) {
    return userRowToDto(getRowById(Number(id)));
  }

  async function createUser(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new ApiError(400, 'داده‌های کاربر باید یک شیء JSON باشد.', 'VALIDATION_ERROR');
    }
    const username = normalizeUsername(input.username);
    const name = normalizeName(input.name);
    const role = normalizeRole(input.role || 'viewer');
    const telegramId = normalizeContactId(input.telegramId);
    const baleId = normalizeContactId(input.baleId);
    const allowedUnits = normalizeAllowedUnits(input.allowedUnits ?? input.units ?? []);
    const active = normalizeBool(input.active, true);
    const passwordHash = await hashPassword(input.password, config.bcryptRounds);
    assertUsernameFree(username);

    const now = nowIso(db);
    let info;
    try {
      info = db
        .prepare(
          `INSERT INTO users (username, name, role, password_hash, telegram_id, bale_id, allowed_units, active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(username, name, role, passwordHash, telegramId, baleId, JSON.stringify(allowedUnits), active ? 1 : 0, now, now);
    } catch (err) {
      if (err && String(err.code).startsWith('SQLITE_CONSTRAINT')) {
        throw new ApiError(409, 'این نام کاربری قبلاً ثبت شده است.', 'USERNAME_TAKEN');
      }
      throw err;
    }
    return getUser(Number(info.lastInsertRowid));
  }

  async function updateUser(id, input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new ApiError(400, 'داده‌های کاربر باید یک شیء JSON باشد.', 'VALIDATION_ERROR');
    }
    const row = getRowById(Number(id));
    if (!row) throw new ApiError(404, 'کاربر یافت نشد.', 'NOT_FOUND');

    const next = {
      username: row.username,
      name: row.name,
      role: row.role,
      telegramId: row.telegram_id || '',
      baleId: row.bale_id || '',
      allowedUnits: parseJsonArray(row.allowed_units),
      active: !!row.active,
    };

    if (Object.prototype.hasOwnProperty.call(input, 'username')) next.username = normalizeUsername(input.username);
    if (Object.prototype.hasOwnProperty.call(input, 'name')) next.name = normalizeName(input.name);
    if (Object.prototype.hasOwnProperty.call(input, 'role')) next.role = normalizeRole(input.role);
    if (Object.prototype.hasOwnProperty.call(input, 'telegramId')) next.telegramId = normalizeContactId(input.telegramId);
    if (Object.prototype.hasOwnProperty.call(input, 'baleId')) next.baleId = normalizeContactId(input.baleId);
    if (Object.prototype.hasOwnProperty.call(input, 'allowedUnits') || Object.prototype.hasOwnProperty.call(input, 'units')) {
      next.allowedUnits = normalizeAllowedUnits(input.allowedUnits ?? input.units);
    }
    if (Object.prototype.hasOwnProperty.call(input, 'active')) next.active = normalizeBool(input.active, next.active);

    let newPasswordHash = null;
    if (Object.prototype.hasOwnProperty.call(input, 'password') && input.password !== undefined && input.password !== null && input.password !== '') {
      newPasswordHash = await hashPassword(input.password, config.bcryptRounds);
    }

    if (next.username.toLowerCase() !== String(row.username).toLowerCase()) {
      assertUsernameFree(next.username, row.id);
    }

    const runUpdate = db.transaction(() => {
      // محافظت: همیشه دست‌کم یک مدیر فعال باقی بماند
      const wasActiveManager = row.role === 'manager' && !!row.active;
      const remainsActiveManager = next.role === 'manager' && next.active;
      if (wasActiveManager && !remainsActiveManager && countActiveManagers(row.id) === 0) {
        throw new ApiError(400, 'حداقل یک مدیر فعال باید در سامانه باقی بماند.', 'LAST_MANAGER');
      }
      const now = nowIso(db);
      const passwordHash = newPasswordHash || row.password_hash;
      db.prepare(
        `UPDATE users
            SET username = ?, name = ?, role = ?, password_hash = ?, telegram_id = ?, bale_id = ?,
                allowed_units = ?, active = ?, updated_at = ?
          WHERE id = ?`
      ).run(
        next.username,
        next.name,
        next.role,
        passwordHash,
        next.telegramId,
        next.baleId,
        JSON.stringify(next.allowedUnits),
        next.active ? 1 : 0,
        now,
        row.id
      );
    });
    try {
      runUpdate();
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (err && String(err.code).startsWith('SQLITE_CONSTRAINT')) {
        throw new ApiError(409, 'این نام کاربری قبلاً ثبت شده است.', 'USERNAME_TAKEN');
      }
      throw err;
    }
    return getUser(row.id);
  }

  // خروجی داخلی شامل هش رمز — فقط برای لایه‌ی احراز هویت استفاده شود و هرگز در پاسخ API قرار نگیرد
  function getAuthRecordByUsername(username) {
    return getRowByUsername(str(username).trim());
  }

  function getAuthRecordById(id) {
    return getRowById(Number(id));
  }

  function countUsers() {
    return db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  }

  return {
    listUsers,
    getUser,
    createUser,
    updateUser,
    getAuthRecordByUsername,
    getAuthRecordById,
    countUsers,
    countActiveManagers,
  };
}

module.exports = {
  createUsersService,
  userRowToDto,
  normalizeAllowedUnits,
  normalizeUsername,
  normalizeRole,
};
