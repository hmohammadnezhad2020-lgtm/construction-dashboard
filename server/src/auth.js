'use strict';

const jwt = require('jsonwebtoken');
const { ApiError } = require('./errors');
const { verifyPassword, verifyDummy } = require('./passwords');
const { userRowToDto } = require('./users');

const INVALID_CREDENTIALS_MESSAGE = 'نام کاربری یا رمز عبور نادرست است.';

function createAuthService({ config, usersService }) {
  async function login(username, password) {
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      await verifyDummy(typeof password === 'string' ? password : '');
      throw new ApiError(401, INVALID_CREDENTIALS_MESSAGE, 'INVALID_CREDENTIALS');
    }
    const row = usersService.getAuthRecordByUsername(username);
    if (!row) {
      await verifyDummy(password);
      throw new ApiError(401, INVALID_CREDENTIALS_MESSAGE, 'INVALID_CREDENTIALS');
    }
    const passwordOk = await verifyPassword(password, row.password_hash);
    if (!passwordOk || !row.active) {
      // پیام یکسان برای رمز نادرست و حساب غیرفعال تا اطلاعات حساب افشا نشود
      throw new ApiError(401, INVALID_CREDENTIALS_MESSAGE, 'INVALID_CREDENTIALS');
    }
    const user = userRowToDto(row);
    const token = jwt.sign(
      { sub: String(user.id), username: user.username, role: user.role },
      config.jwtSecret,
      {
        algorithm: 'HS256',
        expiresIn: config.jwtExpiresIn,
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
      }
    );
    return { token, tokenType: 'Bearer', expiresIn: config.jwtExpiresIn, user };
  }

  function verifyToken(token) {
    return jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
      issuer: config.jwtIssuer,
      audience: config.jwtAudience,
    });
  }

  function authenticate(req, _res, next) {
    const header = req.headers && req.headers.authorization;
    if (typeof header !== 'string' || !/^Bearer\s+\S+$/i.test(header.trim())) {
      return next(new ApiError(401, 'احراز هویت لازم است؛ توکن Bearer ارسال کنید.', 'AUTH_REQUIRED'));
    }
    const token = header.trim().replace(/^Bearer\s+/i, '');
    let payload;
    try {
      payload = verifyToken(token);
    } catch (_) {
      return next(new ApiError(401, 'توکن نامعتبر است یا منقضی شده است.', 'AUTH_INVALID'));
    }
    const row = usersService.getAuthRecordById(Number(payload.sub));
    if (!row || !row.active) {
      return next(new ApiError(401, 'حساب کاربری فعال نیست یا وجود ندارد.', 'AUTH_INVALID'));
    }
    req.user = userRowToDto(row);
    req.auth = { token };
    return next();
  }

  function requireRole(...roles) {
    return (req, _res, next) => {
      if (!req.user) return next(new ApiError(401, 'احراز هویت لازم است.', 'AUTH_REQUIRED'));
      if (!roles.includes(req.user.role)) {
        return next(new ApiError(403, 'برای این عملیات دسترسی کافی ندارید.', 'FORBIDDEN'));
      }
      return next();
    };
  }

  const requireManager = requireRole('manager');
  const requireEditor = requireRole('manager', 'editor');

  return { login, verifyToken, authenticate, requireRole, requireManager, requireEditor };
}

module.exports = { createAuthService };
