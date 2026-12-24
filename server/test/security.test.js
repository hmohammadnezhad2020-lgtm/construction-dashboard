'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { startTestServer, createCaptureLogger } = require('./helpers');
const { loadConfig, validateServerConfig } = require('../src/config');
const { hashPassword, verifyPassword, verifyDummy, validatePassword } = require('../src/passwords');
const { createAuthService } = require('../src/auth');
const { normalizeAllowedUnits } = require('../src/users');
const { parseArgs } = require('../scripts/create-admin');

test('login rate limit: failed attempts are limited after the configured maximum', async () => {
  const ctx = await startTestServer({
    env: { LOGIN_RATE_LIMIT_MAX: '3', LOGIN_RATE_LIMIT_WINDOW_MIN: '15' },
  });
  try {
    const login = (password) => ctx.request('/api/auth/login', { method: 'POST', body: { username: 'admin', password } });

    // دو تلاش ناموفق
    assert.equal((await login('WrongPass1!')).status, 401);
    assert.equal((await login('WrongPass2!')).status, 401);
    // ورود موفق در شمارش تلاش‌های ناموفق حساب نمی‌شود
    assert.equal((await login('AdminPass123!')).status, 200);
    // یک تلاش ناموفق دیگر (مجموع ۳ = سقف)
    const third = await login('WrongPass3!');
    assert.equal(third.status, 401);
    // تلاش بعدی مسدود می‌شود؛ حتی با رمز درست
    const blocked = await login('AdminPass123!');
    assert.equal(blocked.status, 429);
    assert.equal(blocked.json.code, 'RATE_LIMITED');
    assert.ok(!JSON.stringify(blocked.json).includes('AdminPass123!'));
    assert.ok(blocked.headers.get('ratelimit') || blocked.headers.get('ratelimit-policy'), 'expected standard rate limit headers');

    // مسیرهای دیگر API از محدودیت ورود تأثیری ندارند
    const health = await ctx.request('/api/health');
    assert.equal(health.status, 200);
  } finally {
    await ctx.close();
  }
});

test('request and error logs never contain passwords or tokens', async () => {
  const logger = createCaptureLogger();
  const ctx = await startTestServer({ logger });
  const secretPassword = 'SuperSecretPass!2026';
  const newPassword = 'AnotherSecretPass!2026';
  try {
    const created = await ctx.request('/api/users', {
      method: 'POST',
      token: ctx.tokens.admin,
      body: { username: 'logcheck', name: 'بررسی لاگ', password: secretPassword, role: 'viewer' },
    });
    assert.equal(created.status, 201);

    const ok = await ctx.request('/api/auth/login', { method: 'POST', body: { username: 'logcheck', password: secretPassword } });
    assert.equal(ok.status, 200);
    const token = ok.json.token;

    const bad = await ctx.request('/api/auth/login', { method: 'POST', body: { username: 'logcheck', password: 'BadPassword!2026' } });
    assert.equal(bad.status, 401);

    const changed = await ctx.request(`/api/users/${created.json.user.id}`, {
      method: 'PATCH',
      token,
      body: { password: newPassword },
    });
    assert.equal(changed.status, 403); // viewer نمی‌تواند کاربر ویرایش کند

    const changedByAdmin = await ctx.request(`/api/users/${created.json.user.id}`, {
      method: 'PATCH',
      token: ctx.tokens.admin,
      body: { password: newPassword },
    });
    assert.equal(changedByAdmin.status, 200);

    // یک توکن نامعتبر هم نباید در لاگ خطا باعث ثبت توکن شود
    const invalid = await ctx.request('/api/auth/me', { token: token.slice(0, -3) + 'xyz' });
    assert.equal(invalid.status, 401);

    const logText = logger.lines.join('\n');
    assert.ok(logger.lines.length > 0, 'expected some log lines');
    assert.match(logText, /POST \/api\/auth\/login 200/);
    assert.match(logText, /POST \/api\/auth\/login 401/);
    assert.ok(!logText.includes(secretPassword));
    assert.ok(!logText.includes(newPassword));
    assert.ok(!logText.includes('BadPassword!2026'));
    assert.ok(!logText.includes('AdminPass123!'));
    assert.ok(!logText.includes(token));
    assert.ok(!logText.includes('Bearer'));
    assert.ok(!logText.includes(secretPassword));
    assert.ok(!/\$2[aby]\$/.test(logText));
  } finally {
    await ctx.close();
  }
});

test('passwords: bcrypt hashing, validation limits and safe verification', async () => {
  assert.throws(() => validatePassword('short7!'), /VALIDATION|رمز/);
  assert.throws(() => validatePassword(null));
  assert.throws(() => validatePassword(12345678));
  // ۸ کاراکتر فارسی = ۱۶ بایت => مجاز
  assert.equal(validatePassword('رمزعبورا'), 'رمزعبورا');
  // بیش از ۷۲ بایت => رد
  assert.throws(() => validatePassword('a'.repeat(73)));
  assert.doesNotThrow(() => validatePassword('a'.repeat(72)));

  const hash = await hashPassword('TestPass123!', 4);
  assert.match(hash, /^\$2[aby]\$0?4\$/);
  assert.notEqual(hash, 'TestPass123!');
  assert.equal(await verifyPassword('TestPass123!', hash), true);
  assert.equal(await verifyPassword('WrongPass123!', hash), false);
  assert.equal(await verifyPassword('TestPass123!', ''), false);
  assert.equal(await verifyPassword('TestPass123!', null), false);
  assert.equal(await verifyPassword(null, hash), false);
  assert.equal(await verifyPassword('TestPass123!', 'not-a-hash'), false);
  await assert.doesNotReject(() => verifyDummy('anything'));
  await assert.doesNotReject(() => verifyDummy(null));
});

test('JWT verification pins algorithm, issuer, audience and secret', () => {
  const config = loadConfig({ NODE_ENV: 'test', JWT_SECRET: 's'.repeat(64) });
  const { createUsersService } = require('../src/users');
  const issuer = {
    verifyToken: createAuthService({
      config,
      usersService: { getAuthRecordById: () => null, getAuthRecordByUsername: () => null },
    }).verifyToken,
  };
  const payload = { sub: '1', username: 'admin', role: 'manager' };
  const baseOpts = { issuer: config.jwtIssuer, audience: config.jwtAudience, expiresIn: '1h' };
  const good = jwt.sign(payload, config.jwtSecret, { ...baseOpts, algorithm: 'HS256' });
  assert.equal(issuer.verifyToken(good).sub, '1');

  // الگوریتم دیگر پذیرفته نمی‌شود
  const hs384 = jwt.sign(payload, config.jwtSecret, { ...baseOpts, algorithm: 'HS384' });
  assert.throws(() => issuer.verifyToken(hs384));
  // کلید اشتباه
  const wrongKey = jwt.sign(payload, 'x'.repeat(64), { ...baseOpts, algorithm: 'HS256' });
  assert.throws(() => issuer.verifyToken(wrongKey));
  // issuer/audience اشتباه
  assert.throws(() => issuer.verifyToken(jwt.sign(payload, config.jwtSecret, { ...baseOpts, issuer: 'other', algorithm: 'HS256' })));
  assert.throws(() => issuer.verifyToken(jwt.sign(payload, config.jwtSecret, { ...baseOpts, audience: 'other', algorithm: 'HS256' })));
  // منقضی
  assert.throws(() => issuer.verifyToken(jwt.sign(payload, config.jwtSecret, { ...baseOpts, expiresIn: -10, algorithm: 'HS256' })));
  // alg=none
  const noneToken = `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${Buffer.from(
    JSON.stringify({ ...payload, iss: config.jwtIssuer, aud: config.jwtAudience })
  ).toString('base64url')}.`;
  assert.throws(() => issuer.verifyToken(noneToken));
});

test('config validation: JWT secret requirements and defaults', () => {
  assert.ok(validateServerConfig(loadConfig({ NODE_ENV: 'test' })).length > 0);
  assert.ok(validateServerConfig(loadConfig({ NODE_ENV: 'test', JWT_SECRET: 'short' })).length > 0);
  assert.ok(validateServerConfig(loadConfig({ NODE_ENV: 'test', JWT_SECRET: 'CHANGE_ME_please_run_npm_run_init-env' })).length > 0);
  assert.ok(validateServerConfig(loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'a'.repeat(48) + 'example' })).length > 0);
  assert.deepEqual(validateServerConfig(loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'ab12'.repeat(24) })), []);
  assert.deepEqual(validateServerConfig(loadConfig({ NODE_ENV: 'development', JWT_SECRET: 'ab12'.repeat(24) })), []);

  const defaults = loadConfig({});
  assert.equal(defaults.port, 3000);
  assert.equal(defaults.host, '127.0.0.1');
  assert.equal(defaults.jwtExpiresIn, '12h');
  assert.equal(defaults.backupIntervalHours, 24);
  assert.equal(defaults.backupKeep, 30);
  assert.equal(defaults.backupOnStart, true);
  assert.equal(defaults.bcryptRounds, 10);
  assert.equal(defaults.loginRateLimitMax, 10);
  assert.equal(defaults.loginRateLimitWindowMinutes, 15);
  assert.equal(defaults.apiBodyLimit, '10mb');
  assert.equal(defaults.jwtIssuer, 'projectyar-server');
  assert.equal(defaults.jwtAudience, 'projectyar');

  const custom = loadConfig({
    PORT: '8080',
    HOST: '0.0.0.0',
    BACKUP_INTERVAL_HOURS: '6',
    BACKUP_KEEP: '7',
    BACKUP_ON_START: 'false',
    BCRYPT_ROUNDS: '12',
    LOGIN_RATE_LIMIT_MAX: '5',
    LOGIN_RATE_LIMIT_WINDOW_MIN: '30',
    JWT_EXPIRES_IN: '8h',
    TRUST_PROXY: 'false',
  });
  assert.equal(custom.port, 8080);
  assert.equal(custom.host, '0.0.0.0');
  assert.equal(custom.backupIntervalHours, 6);
  assert.equal(custom.backupKeep, 7);
  assert.equal(custom.backupOnStart, false);
  assert.equal(custom.bcryptRounds, 12);
  assert.equal(custom.loginRateLimitMax, 5);
  assert.equal(custom.loginRateLimitWindowMinutes, 30);
  assert.equal(custom.jwtExpiresIn, '8h');
  assert.equal(custom.trustProxy, false);

  // مقادیر نامعتبر به پیش‌فرض امن برمی‌گردند
  const bad = loadConfig({ PORT: '99999', BCRYPT_ROUNDS: '99', BACKUP_KEEP: '0', BACKUP_INTERVAL_HOURS: '0' });
  assert.equal(bad.port, 3000);
  assert.equal(bad.bcryptRounds, 10);
  assert.equal(bad.backupKeep, 30);
  assert.equal(bad.backupIntervalHours, 24);

  // ساخت برنامه با پیکربندی نامعتبر باید خطا بدهد
  const { createApp } = require('../src/app');
  assert.throws(
    () => createApp({ config: loadConfig({ NODE_ENV: 'test' }), db: { prepare: () => ({ get: () => ({}) }) } }),
    /JWT_SECRET/
  );
});

test('allowed units restricted to real units and create-admin argument parsing', () => {
  assert.deepEqual(normalizeAllowedUnits(['wtpg', 'wtpg', 'swi']), ['wtpg', 'swi']);
  assert.throws(() => normalizeAllowedUnits(['__shared__']));
  assert.throws(() => normalizeAllowedUnits('wtpg'));
  assert.deepEqual(normalizeAllowedUnits(undefined), []);

  assert.deepEqual(parseArgs(['--username', 'root', '--name', 'مدیر ارشد', '--password', 'RootPass123!']), {
    username: 'root',
    name: 'مدیر ارشد',
    password: 'RootPass123!',
  });
  assert.deepEqual(parseArgs(['--username=root', '--bale-id=123']), { username: 'root', baleId: '123' });
  assert.deepEqual(parseArgs(['--help']), { help: true });
  assert.throws(() => parseArgs(['--unknown', 'x']));
  assert.throws(() => parseArgs(['--username']));
});
