'use strict';

const bcrypt = require('bcryptjs');
const { ApiError } = require('./errors');

const MIN_PASSWORD_CHARS = 8;
const MAX_PASSWORD_BYTES = 72; // محدودیت ذاتی الگوریتم bcrypt

// هش معتبر bcrypt برای مقایسه‌ی ساختگی هنگام ناموجود بودن کاربر (کاهش افشای زمان‌بندی)
const DUMMY_HASH = '$2b$10$i48rSIPAO5WPX33AjKw5.eyXzWfeyk4AQdDCGgOWBPuu/J.MyuPIe';

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_CHARS) {
    throw new ApiError(400, `رمز عبور باید دست‌کم ${MIN_PASSWORD_CHARS} کاراکتر باشد.`, 'VALIDATION_ERROR');
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new ApiError(400, `رمز عبور نباید بیش از ${MAX_PASSWORD_BYTES} بایت باشد.`, 'VALIDATION_ERROR');
  }
  return password;
}

async function hashPassword(password, rounds) {
  validatePassword(password);
  return bcrypt.hash(password, rounds);
}

async function verifyPassword(password, hash) {
  if (typeof password !== 'string' || typeof hash !== 'string' || !hash) return false;
  try {
    return await bcrypt.compare(password, hash);
  } catch (_) {
    return false;
  }
}

async function verifyDummy(password) {
  try {
    await bcrypt.compare(typeof password === 'string' ? password : '', DUMMY_HASH);
  } catch (_) {
    /* ignore */
  }
}

module.exports = {
  MIN_PASSWORD_CHARS,
  MAX_PASSWORD_BYTES,
  validatePassword,
  hashPassword,
  verifyPassword,
  verifyDummy,
};
