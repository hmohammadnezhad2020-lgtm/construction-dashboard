'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer } = require('./helpers');

let ctx;
const state = {};

before(async () => {
  ctx = await startTestServer();
});

after(async () => {
  if (ctx) await ctx.close();
});

const authHeader = (token) => ({ Authorization: `Bearer ${token}` });

test('health, static dashboard and security headers', async () => {
  const health = await ctx.request('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.json.ok, true);
  assert.equal(health.json.status, 'ok');
  assert.equal(health.json.database, 'ok');
  assert.equal(health.json.app, 'projectyar-server');
  assert.match(health.headers.get('cache-control') || '', /no-store/);
  assert.equal(health.headers.get('x-powered-by'), null);
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
  assert.match(health.headers.get('content-security-policy') || '', /default-src 'self'/);
  assert.equal(health.headers.get('x-frame-options'), 'SAMEORIGIN');

  const root = await ctx.request('/');
  assert.equal(root.status, 302);
  assert.equal(root.headers.get('location'), '/dashboard/');

  const page = await ctx.request('/dashboard/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type') || '', /text\/html/);
  assert.match(page.text, /پروژه‌یار/);
  assert.match(page.text, /app\.js/);
  assert.match(page.headers.get('content-security-policy') || '', /script-src 'self' 'unsafe-inline'/);
  assert.match(page.headers.get('cache-control') || '', /no-cache/);

  const appJs = await ctx.request('/dashboard/app.js');
  assert.equal(appJs.status, 200);
  assert.match(appJs.text, /STORAGE_KEY = 'py-data-v3'/);

  const missing = await ctx.request('/api/does-not-exist');
  assert.equal(missing.status, 404);
  assert.equal(missing.json.code, 'NOT_FOUND');
});

test('authentication: login, JWT and inactive users', async () => {
  const bad = await ctx.request('/api/auth/login', { method: 'POST', body: { username: 'admin', password: 'WrongPass123!' } });
  assert.equal(bad.status, 401);
  assert.equal(bad.json.code, 'INVALID_CREDENTIALS');
  assert.equal(bad.json.token, undefined);
  assert.ok(!bad.text.includes('WrongPass123!'));

  const unknown = await ctx.request('/api/auth/login', { method: 'POST', body: { username: 'ghost', password: 'Whatever123!' } });
  assert.equal(unknown.status, 401);
  assert.equal(unknown.json.error, bad.json.error);

  const empty = await ctx.request('/api/auth/login', { method: 'POST', body: { username: '', password: '' } });
  assert.equal(empty.status, 401);

  const ok = await ctx.request('/api/auth/login', { method: 'POST', body: { username: 'ADMIN', password: 'AdminPass123!' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.tokenType, 'Bearer');
  assert.equal(ok.json.user.username, 'admin');
  assert.equal(ok.json.user.role, 'manager');
  assert.equal(ok.json.user.roleLabel, 'مدیر واحد');
  assert.ok(!('password_hash' in ok.json.user));
  assert.ok(!('passwordHash' in ok.json.user));
  assert.ok(!('password' in ok.json.user));
  assert.ok(!ok.text.includes('AdminPass123!'));
  assert.ok(!ok.text.includes('$2'));
  assert.equal(ok.json.token.split('.').length, 3);
  const okMe = await ctx.request('/api/auth/me', { token: ok.json.token });
  assert.equal(okMe.status, 200);
  assert.equal(okMe.json.user.username, 'admin');

  const noAuth = await ctx.request('/api/auth/me');
  assert.equal(noAuth.status, 401);
  assert.equal(noAuth.json.code, 'AUTH_REQUIRED');

  const badToken = await ctx.request('/api/auth/me', { token: 'not-a-real-token' });
  assert.equal(badToken.status, 401);
  assert.equal(badToken.json.code, 'AUTH_INVALID');

  const tampered = ctx.tokens.admin.slice(0, -3) + 'abc';
  const tamperedRes = await ctx.request('/api/auth/me', { token: tampered });
  assert.equal(tamperedRes.status, 401);

  const me = await ctx.request('/api/auth/me', { token: ctx.tokens.viewer });
  assert.equal(me.status, 200);
  assert.equal(me.json.user.username, 'viewer');
  assert.equal(me.json.user.roleLabel, 'مشاهده‌گر');

  // کاربر غیرفعال حتی با رمز درست وارد نمی‌شود
  const created = await ctx.request('/api/users', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { username: 'inactive1', name: 'غیرفعال', password: 'InactivePass123!', role: 'viewer', active: false },
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.user.active, false);
  const loginInactive = await ctx.request('/api/auth/login', { method: 'POST', body: { username: 'inactive1', password: 'InactivePass123!' } });
  assert.equal(loginInactive.status, 401);
  assert.equal(loginInactive.json.code, 'INVALID_CREDENTIALS');
});

test('user management: manager only, bcrypt storage, validation and last-manager protection', async () => {
  for (const token of [ctx.tokens.editor, ctx.tokens.viewer]) {
    const res = await ctx.request('/api/users', { token });
    assert.equal(res.status, 403);
    assert.equal(res.json.code, 'FORBIDDEN');
  }

  const list = await ctx.request('/api/users', { token: ctx.tokens.admin });
  assert.equal(list.status, 200);
  assert.ok(list.json.users.length >= 4);
  assert.ok(!list.text.includes('$2'));
  assert.ok(!list.text.includes('password_hash'));

  const create = await ctx.request('/api/users', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: {
      username: 'editor2',
      name: 'ویرایشگر دوم',
      password: 'EditorTwoPass123!',
      role: 'editor',
      telegramId: '@editor2',
      baleId: 'bale-200',
      allowedUnits: ['swi', 'wtpg', 'swi'],
    },
  });
  assert.equal(create.status, 201);
  assert.equal(create.json.user.role, 'editor');
  assert.deepEqual(create.json.user.allowedUnits, ['swi', 'wtpg']);
  assert.equal(create.json.user.telegramId, '@editor2');
  assert.equal(create.json.user.baleId, 'bale-200');
  assert.equal(create.json.user.active, true);
  assert.ok(!create.text.includes('EditorTwoPass123!'));
  assert.ok(!create.text.includes('$2'));
  state.editor2Id = create.json.user.id;

  // هش ذخیره‌شده در پایگاه داده فقط bcrypt است
  const row = ctx.db.prepare('SELECT * FROM users WHERE id = ?').get(state.editor2Id);
  assert.match(row.password_hash, /^\$2[aby]\$0?4\$/);
  assert.notEqual(row.password_hash, 'EditorTwoPass123!');

  const dup = await ctx.request('/api/users', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { username: 'EDITOR2', name: 'تکراری', password: 'AnotherPass123!', role: 'viewer' },
  });
  assert.equal(dup.status, 409);
  assert.equal(dup.json.code, 'USERNAME_TAKEN');

  const weak = await ctx.request('/api/users', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { username: 'weakuser', name: 'ضعیف', password: '123', role: 'viewer' },
  });
  assert.equal(weak.status, 400);

  const badUnit = await ctx.request('/api/users', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { username: 'badunit', name: 'واحد بد', password: 'GoodPass123!', role: 'editor', allowedUnits: ['nope'] },
  });
  assert.equal(badUnit.status, 400);

  const badRole = await ctx.request('/api/users', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { username: 'badrole', name: 'نقش بد', password: 'GoodPass123!', role: 'superadmin' },
  });
  assert.equal(badRole.status, 400);

  // تغییر رمز: رمز قبلی کار نمی‌کند و رمز جدید کار می‌کند
  const oldLogin = await ctx.login('editor2', 'EditorTwoPass123!');
  assert.ok(oldLogin);
  const patch = await ctx.request(`/api/users/${state.editor2Id}`, {
    method: 'PATCH',
    token: ctx.tokens.admin,
    body: { name: 'ویرایشگر دوم تغییرکرده', password: 'NewEditorPass456!', allowedUnits: ['asu1'] },
  });
  assert.equal(patch.status, 200);
  assert.equal(patch.json.user.name, 'ویرایشگر دوم تغییرکرده');
  assert.deepEqual(patch.json.user.allowedUnits, ['asu1']);
  const oldPass = await ctx.request('/api/auth/login', { method: 'POST', body: { username: 'editor2', password: 'EditorTwoPass123!' } });
  assert.equal(oldPass.status, 401);
  const newPass = await ctx.request('/api/auth/login', { method: 'POST', body: { username: 'editor2', password: 'NewEditorPass456!' } });
  assert.equal(newPass.status, 200);

  // غیرفعال‌سازی و حذف نرم‌افزاری کاربر
  const deactivate = await ctx.request(`/api/users/${state.editor2Id}`, { method: 'DELETE', token: ctx.tokens.admin });
  assert.equal(deactivate.status, 200);
  assert.equal(deactivate.json.user.active, false);
  const afterDeactivate = await ctx.request('/api/auth/login', { method: 'POST', body: { username: 'editor2', password: 'NewEditorPass456!' } });
  assert.equal(afterDeactivate.status, 401);

  // محافظت از آخرین مدیر فعال
  const demoteLast = await ctx.request(`/api/users/${ctx.admin.id}`, { method: 'PATCH', token: ctx.tokens.admin, body: { role: 'viewer' } });
  assert.equal(demoteLast.status, 400);
  assert.equal(demoteLast.json.code, 'LAST_MANAGER');
  const deactivateLast = await ctx.request(`/api/users/${ctx.admin.id}`, { method: 'PATCH', token: ctx.tokens.admin, body: { active: false } });
  assert.equal(deactivateLast.status, 400);
  assert.equal(deactivateLast.json.code, 'LAST_MANAGER');

  const mgr2 = await ctx.request('/api/users', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { username: 'manager2', name: 'مدیر دوم', password: 'ManagerTwoPass123!', role: 'manager' },
  });
  assert.equal(mgr2.status, 201);
  const offMgr2 = await ctx.request(`/api/users/${mgr2.json.user.id}`, { method: 'DELETE', token: ctx.tokens.admin });
  assert.equal(offMgr2.status, 200);
  assert.equal(offMgr2.json.user.active, false);
  const stillLast = await ctx.request(`/api/users/${ctx.admin.id}`, { method: 'PATCH', token: ctx.tokens.admin, body: { active: false } });
  assert.equal(stillLast.status, 400);
});

test('activities CRUD, validation, soft delete, restore and history', async () => {
  // مشاهده‌گر فقط خواندن
  const viewerCreate = await ctx.request('/api/activities', {
    method: 'POST',
    token: ctx.tokens.viewer,
    body: { title: 'نباید ساخته شود', franchiseId: 'wtpg' },
  });
  assert.equal(viewerCreate.status, 403);

  // ویرایشگر: ایجاد در واحد مجاز (wtpg)
  const createRes = await ctx.request('/api/activities', {
    method: 'POST',
    token: ctx.tokens.editor,
    body: {
      title: '  نصب و راه‌اندازی پمپ ویژه  ',
      franchiseId: 'wtpg',
      priority: 1,
      discipline: 'engineering',
      contractor: 'پیمانکار آزمون',
      manager: 'مهندس تست',
      plannedStart: '2026-02-01',
      plannedEnd: '2026-03-01',
      actualStart: '2026-02-03',
      actualEnd: '',
      plannedProgress: 40.6,
      actualProgress: 50.4,
      status: 'active',
      actionStatus: 'following',
      followUpDate: '2026-02-15',
      followUpRef: 'دفتر فنی',
      lastAction: 'پیگیری اولیه',
      updatedAt: '2026-02-10', // تاریخ بروزرسانی اقدام داشبورد
      description: 'توضیح آزمون',
    },
  });
  assert.equal(createRes.status, 201);
  const act1 = createRes.json.activity;
  state.act1 = act1;
  assert.equal(act1.title, 'نصب و راه‌اندازی پمپ ویژه');
  assert.equal(act1.franchiseId, 'wtpg');
  assert.deepEqual(act1.franchiseIds, ['wtpg']);
  assert.equal(act1.priority, 1);
  assert.equal(act1.discipline, 'engineering');
  assert.equal(act1.contractor, 'پیمانکار آزمون');
  assert.equal(act1.manager, 'مهندس تست');
  assert.equal(act1.plannedStart, '2026-02-01');
  assert.equal(act1.plannedEnd, '2026-03-01');
  assert.equal(act1.actualStart, '2026-02-03');
  assert.equal(act1.actualEnd, '');
  assert.equal(act1.plannedProgress, 41);
  assert.equal(act1.actualProgress, 50);
  assert.equal(act1.status, 'active');
  assert.equal(act1.actionStatus, 'following');
  assert.equal(act1.followUpDate, '2026-02-15');
  assert.equal(act1.followUpRef, 'دفتر فنی');
  assert.equal(act1.lastAction, 'پیگیری اولیه');
  assert.equal(act1.actionUpdatedAt, '2026-02-10');
  assert.notEqual(act1.updatedAt, '2026-02-10');
  assert.ok(!Number.isNaN(Date.parse(act1.updatedAt)));
  assert.equal(act1.updatedBy, 'editor');
  assert.equal(act1.version, 1);
  assert.equal(act1.deletedAt, null);
  assert.ok(act1.id);
  assert.ok(createRes.json.historyId > 0);

  const histCreate = await ctx.request(`/api/activities/${act1.id}/history`, { token: ctx.tokens.viewer });
  assert.equal(histCreate.status, 200);
  assert.equal(histCreate.json.items.length, 1);
  const h0 = histCreate.json.items[0];
  assert.equal(h0.action, 'create');
  assert.equal(h0.userName, 'editor');
  assert.equal(h0.userId, ctx.editor.id);
  assert.equal(h0.before, null);
  assert.equal(h0.after.title, act1.title);
  assert.ok(h0.changedFields.includes('title'));
  assert.equal(h0.source, 'api');
  assert.ok(h0.at);

  // ویرایشگر: ایجاد در واحد غیرمجاز
  const editorSwi = await ctx.request('/api/activities', {
    method: 'POST',
    token: ctx.tokens.editor,
    body: { title: 'واحد غیرمجاز', franchiseId: 'swi' },
  });
  assert.equal(editorSwi.status, 403);
  assert.equal(editorSwi.json.code, 'UNIT_FORBIDDEN');

  // مدیر: فعالیت چندواحدی با نرمال‌سازی
  const multiRes = await ctx.request('/api/activities', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: {
      title: 'کنترل کیفیت مشترک ویژه',
      franchiseId: 'swi',
      franchiseIds: ['swi', 'wtpg', 'asu1', 'invalid', 'wtpg'],
      priority: 1,
      discipline: 'qc',
      status: 'done',
      plannedStart: '2026-04-10',
      plannedEnd: '2026-04-01',
      actualStart: '2026-04-11',
      actualEnd: '2026-04-12',
      plannedProgress: 30,
      actualProgress: 30,
    },
  });
  assert.equal(multiRes.status, 201);
  const actMulti = multiRes.json.activity;
  state.actMulti = actMulti;
  assert.deepEqual(actMulti.franchiseIds, ['swi', 'wtpg', 'asu1']);
  assert.equal(actMulti.status, 'done');
  assert.equal(actMulti.actualProgress, 100);
  assert.equal(actMulti.plannedEnd, '2026-04-10');
  assert.equal(actMulti.actionStatus, 'closed');
  assert.equal(actMulti.updatedBy, 'admin');

  // واحدهای ویژه فقط با مدیر
  const sharedRes = await ctx.request('/api/activities', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { title: 'فعالیت مشترک سامانه', franchiseId: '__shared__', franchiseIds: ['wtpg'], updatedBy: 'hack', version: 99 },
  });
  assert.equal(sharedRes.status, 201);
  state.shared = sharedRes.json.activity;
  assert.equal(state.shared.franchiseId, '__shared__');
  assert.deepEqual(state.shared.franchiseIds, ['__shared__']);
  assert.equal(state.shared.version, 1);
  assert.equal(state.shared.updatedBy, 'admin');

  const editorShared = await ctx.request(`/api/activities/${state.shared.id}`, {
    method: 'PUT',
    token: ctx.tokens.editor,
    body: { version: 1, title: 'تلاش ویرایشگر' },
  });
  assert.equal(editorShared.status, 403);
  assert.equal(editorShared.json.code, 'UNIT_FORBIDDEN');

  // اعتبارسنجی
  const noUnit = await ctx.request('/api/activities', { method: 'POST', token: ctx.tokens.admin, body: { title: 'بدون واحد' } });
  assert.equal(noUnit.status, 400);
  const badUnit = await ctx.request('/api/activities', { method: 'POST', token: ctx.tokens.admin, body: { title: 'واحد بد', franchiseId: 'zzz' } });
  assert.equal(badUnit.status, 400);
  const noTitle = await ctx.request('/api/activities', { method: 'POST', token: ctx.tokens.admin, body: { title: '   ', franchiseId: 'wtpg' } });
  assert.equal(noTitle.status, 400);
  const badBody = await ctx.request('/api/activities', { method: 'POST', token: ctx.tokens.admin, body: [1, 2, 3] });
  assert.equal(badBody.status, 400);
  const missing = await ctx.request('/api/activities/does-not-exist', { token: ctx.tokens.admin });
  assert.equal(missing.status, 404);

  // ویرایشگر فعالیت خودش را ویرایش می‌کند
  const upd = await ctx.request(`/api/activities/${act1.id}`, {
    method: 'PUT',
    token: ctx.tokens.editor,
    body: { version: 1, title: 'نصب و راه‌اندازی پمپ ویژه (ویرایش)', status: 'done', actualProgress: 20 },
  });
  assert.equal(upd.status, 200);
  state.act1 = upd.json.activity;
  assert.equal(upd.json.changed, true);
  assert.equal(state.act1.version, 2);
  assert.equal(state.act1.title, 'نصب و راه‌اندازی پمپ ویژه (ویرایش)');
  assert.equal(state.act1.status, 'done');
  assert.equal(state.act1.actualProgress, 100); // وضعیت تکمیل => ۱۰۰
  assert.equal(state.act1.contractor, 'پیمانکار آزمون'); // فیلدهای دیگر حفظ شدند
  assert.equal(state.act1.actionUpdatedAt, '2026-02-10');
  assert.ok(state.act1.updatedAt > act1.updatedAt);

  const histUpdate = await ctx.request(`/api/activities/${act1.id}/history`, { token: ctx.tokens.admin });
  assert.equal(histUpdate.json.items.length, 2);
  const hUpdate = histUpdate.json.items[0];
  assert.equal(hUpdate.action, 'update');
  assert.equal(hUpdate.userName, 'editor');
  assert.equal(hUpdate.before.title, act1.title);
  assert.equal(hUpdate.after.title, 'نصب و راه‌اندازی پمپ ویژه (ویرایش)');
  assert.ok(hUpdate.changedFields.includes('status'));
  assert.ok(hUpdate.changedFields.includes('actualProgress'));
  assert.ok(hUpdate.changedFields.includes('updatedAt') === false);

  // تضاد نسخه در API
  const stale = await ctx.request(`/api/activities/${act1.id}`, {
    method: 'PUT',
    token: ctx.tokens.admin,
    body: { version: 1, title: 'نباید اعمال شود' },
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.json.code, 'VERSION_CONFLICT');
  assert.equal(stale.json.details.current.version, 2);
  const afterStale = await ctx.request(`/api/activities/${act1.id}`, { token: ctx.tokens.admin });
  assert.equal(afterStale.json.activity.title, 'نصب و راه‌اندازی پمپ ویژه (ویرایش)');
  assert.equal(afterStale.json.activity.version, 2);

  // PATCH جزئی
  const patchRes = await ctx.request(`/api/activities/${act1.id}`, {
    method: 'PATCH',
    token: ctx.tokens.editor,
    body: { version: 2, lastAction: 'اقدام دوم' },
  });
  assert.equal(patchRes.status, 200);
  state.act1 = patchRes.json.activity;
  assert.equal(state.act1.version, 3);
  assert.equal(state.act1.lastAction, 'اقدام دوم');
  assert.equal(state.act1.title, 'نصب و راه‌اندازی پمپ ویژه (ویرایش)');

  // ویرایشگر روی فعالیت چندواحدی (شامل swi) اجازه ندارد
  const editorMulti = await ctx.request(`/api/activities/${actMulti.id}`, {
    method: 'PUT',
    token: ctx.tokens.editor,
    body: { version: 1, title: 'تلاش' },
  });
  assert.equal(editorMulti.status, 403);
  assert.equal(editorMulti.json.code, 'UNIT_FORBIDDEN');

  // ویرایشگر نمی‌تواند فعالیت خود را به واحد غیرمجاز منتقل کند
  const moveRes = await ctx.request(`/api/activities/${act1.id}`, {
    method: 'PUT',
    token: ctx.tokens.editor,
    body: { version: 3, franchiseId: 'swi' },
  });
  assert.equal(moveRes.status, 403);
  const stillThere = await ctx.request(`/api/activities/${act1.id}`, { token: ctx.tokens.admin });
  assert.equal(stillThere.json.activity.franchiseId, 'wtpg');
  assert.equal(stillThere.json.activity.version, 3);

  // مشاهده‌گر نمی‌تواند ویرایش/حذف کند
  const viewerPut = await ctx.request(`/api/activities/${act1.id}`, { method: 'PUT', token: ctx.tokens.viewer, body: { version: 3, title: 'x' } });
  assert.equal(viewerPut.status, 403);
  const viewerDel = await ctx.request(`/api/activities/${act1.id}`, { method: 'DELETE', token: ctx.tokens.viewer });
  assert.equal(viewerDel.status, 403);

  // حذف نرم
  const del = await ctx.request(`/api/activities/${act1.id}?version=3`, { method: 'DELETE', token: ctx.tokens.editor });
  assert.equal(del.status, 200);
  assert.equal(del.json.ok, true);
  assert.ok(del.json.activity.deletedAt);
  assert.equal(del.json.activity.version, 4);
  state.deletedId = act1.id;

  const getDeleted = await ctx.request(`/api/activities/${act1.id}`, { token: ctx.tokens.admin });
  assert.equal(getDeleted.status, 404);
  const getDeletedManager = await ctx.request(`/api/activities/${act1.id}?includeDeleted=true`, { token: ctx.tokens.admin });
  assert.equal(getDeletedManager.status, 200);
  assert.ok(getDeletedManager.json.activity.deletedAt);
  const getDeletedEditor = await ctx.request(`/api/activities/${act1.id}?includeDeleted=true`, { token: ctx.tokens.editor });
  assert.equal(getDeletedEditor.status, 404);

  const listAfterDelete = await ctx.request(`/api/activities?limit=500&q=${encodeURIComponent('پمپ ویژه')}`, { token: ctx.tokens.admin });
  assert.ok(!listAfterDelete.json.items.some((a) => a.id === act1.id));
  const listDeleted = await ctx.request(`/api/activities?limit=500&includeDeleted=true&q=${encodeURIComponent('پمپ ویژه')}`, { token: ctx.tokens.admin });
  assert.ok(listDeleted.json.items.some((a) => a.id === act1.id && a.deletedAt));

  const histDelete = await ctx.request(`/api/activities/${act1.id}/history`, { token: ctx.tokens.admin });
  assert.equal(histDelete.json.items[0].action, 'delete');
  assert.ok(histDelete.json.items[0].before);
  assert.ok(histDelete.json.items[0].after.deletedAt);

  // بازیابی
  const restore = await ctx.request(`/api/activities/${act1.id}/restore`, { method: 'POST', token: ctx.tokens.admin });
  assert.equal(restore.status, 200);
  assert.equal(restore.json.activity.deletedAt, null);
  assert.equal(restore.json.activity.version, 5);
  const restoreAgain = await ctx.request(`/api/activities/${act1.id}/restore`, { method: 'POST', token: ctx.tokens.admin });
  assert.equal(restoreAgain.status, 409);
  const histRestore = await ctx.request(`/api/activities/${act1.id}/history`, { token: ctx.tokens.admin });
  assert.equal(histRestore.json.items[0].action, 'restore');
  state.act1 = restore.json.activity;

  // ساعت منطقی برای هر تغییر اکیداً صعودی است
  const second = await ctx.request('/api/activities', { method: 'POST', token: ctx.tokens.admin, body: { title: 'فعالیت دوم ساعت منطقی', franchiseId: 'asu1' } });
  assert.equal(second.status, 201);
  assert.ok(second.json.activity.updatedAt > state.act1.updatedAt);
  state.secondId = second.json.activity.id;
  state.exportableActionDate = '2026-02-10';
});

test('list, search, filters, pagination, sorting and concurrency', async () => {
  const ids = {};
  const fixtures = [
    { key: 'a1', title: 'نصب پمپ ویژه آلفا', description: 'شرح یکتا آلفا', franchiseId: 'wtpg', discipline: 'execution', status: 'active', priority: 1, contractor: 'پیمانکار آلفا', manager: 'مسئول آلفا' },
    { key: 'a2', title: 'طراحی سازه ویژه بتا', description: 'شرح یکتا بتا', franchiseId: 'swi', discipline: 'engineering', status: 'notstarted', priority: 2, contractor: 'پیمانکار بتا', manager: 'مسئول بتا' },
    { key: 'a3', title: 'کنترل کیفیت ویژه گاما', description: 'شرح گاما', franchiseId: 'swi', franchiseIds: ['swi', 'wtpg'], discipline: 'qc', status: 'done', priority: 1, contractor: 'پیمانکار گاما', manager: 'مسئول گاما' },
    { key: 'a4', title: 'خرید کمپرسور ویژه دلتا', description: 'شرح یکتا دلتا', franchiseId: 'asu1', discipline: 'procurement', status: 'onhold', priority: 3, contractor: 'پیمانکار دلتا', manager: 'مسئول دلتا' },
  ];
  for (const f of fixtures) {
    const body = { ...f };
    delete body.key;
    const res = await ctx.request('/api/activities', { method: 'POST', token: ctx.tokens.admin, body });
    assert.equal(res.status, 201);
    ids[f.key] = res.json.activity.id;
  }
  state.fixtureIds = ids;

  const all = await ctx.request('/api/activities?limit=500', { token: ctx.tokens.viewer });
  assert.equal(all.status, 200);
  assert.ok(all.json.total >= 8);
  assert.equal(all.json.items.length, Math.min(500, all.json.total));
  assert.ok(!all.json.items.some((a) => a.deletedAt));
  // مرتب‌سازی پیش‌فرض: جدیدترین updatedAt اول
  for (let i = 1; i < all.json.items.length; i += 1) {
    assert.ok(all.json.items[i - 1].updatedAt >= all.json.items[i].updatedAt);
  }

  // عضویت چندواحدی در فیلتر واحد
  const swi = await ctx.request('/api/activities?limit=500&franchise=swi', { token: ctx.tokens.viewer });
  assert.equal(swi.status, 200);
  assert.ok(swi.json.items.some((a) => a.id === ids.a2));
  assert.ok(swi.json.items.some((a) => a.id === ids.a3));
  assert.ok(!swi.json.items.some((a) => a.id === ids.a1));
  assert.ok(!swi.json.items.some((a) => a.id === ids.a4));
  for (const item of swi.json.items) {
    assert.ok(item.franchiseId === 'swi' || item.franchiseIds.includes('swi'));
  }

  const wtpg = await ctx.request('/api/activities?limit=500&unit=wtpg', { token: ctx.tokens.viewer });
  assert.ok(wtpg.json.items.some((a) => a.id === ids.a1));
  assert.ok(wtpg.json.items.some((a) => a.id === ids.a3));
  assert.ok(!wtpg.json.items.some((a) => a.id === ids.a2));

  // جستجو در عنوان/توضیحات/پیمانکار/مسئول و چندکلمه‌ای (AND)
  const q1 = await ctx.request(`/api/activities?limit=500&q=${encodeURIComponent('یکتا آلفا')}`, { token: ctx.tokens.viewer });
  assert.equal(q1.status, 200);
  assert.ok(q1.json.items.length >= 1);
  assert.ok(q1.json.items.every((a) => a.id === ids.a1 || a.title.includes('آلفا') || (a.description || '').includes('آلفا')));
  const q2 = await ctx.request(`/api/activities?limit=500&q=${encodeURIComponent('پیمانکار بتا')}`, { token: ctx.tokens.viewer });
  assert.ok(q2.json.items.some((a) => a.id === ids.a2));
  const q3 = await ctx.request(`/api/activities?limit=500&q=${encodeURIComponent('مسئول گاما')}`, { token: ctx.tokens.viewer });
  assert.ok(q3.json.items.some((a) => a.id === ids.a3));
  const qNone = await ctx.request(`/api/activities?limit=500&q=${encodeURIComponent('عبارت کاملاً ناموجود ۱۲۳۴۵')}`, { token: ctx.tokens.viewer });
  assert.equal(qNone.json.total, 0);
  assert.equal(qNone.json.items.length, 0);

  // کاراکترهای LIKE به‌صورت متنی جستجو می‌شوند
  const qPercent = await ctx.request(`/api/activities?limit=500&q=${encodeURIComponent('%')}`, { token: ctx.tokens.viewer });
  assert.equal(qPercent.json.total, 0);

  const byDiscipline = await ctx.request('/api/activities?limit=500&discipline=qc', { token: ctx.tokens.viewer });
  assert.ok(byDiscipline.json.items.some((a) => a.id === ids.a3));
  assert.ok(byDiscipline.json.items.every((a) => a.discipline === 'qc'));

  const byStatus = await ctx.request('/api/activities?limit=500&status=onhold', { token: ctx.tokens.viewer });
  assert.ok(byStatus.json.items.some((a) => a.id === ids.a4));
  assert.ok(byStatus.json.items.every((a) => a.status === 'onhold'));

  const byAction = await ctx.request('/api/activities?limit=500&actionStatus=overdue', { token: ctx.tokens.viewer });
  assert.ok(byAction.json.items.some((a) => a.id === ids.a4));
  assert.ok(byAction.json.items.every((a) => a.actionStatus === 'overdue'));

  const byPriority = await ctx.request('/api/activities?limit=500&priority=3', { token: ctx.tokens.viewer });
  assert.ok(byPriority.json.items.some((a) => a.id === ids.a4));
  assert.ok(byPriority.json.items.every((a) => a.priority === 3));

  const byContractor = await ctx.request(`/api/activities?limit=500&contractor=${encodeURIComponent('پیمانکار دلتا')}`, { token: ctx.tokens.viewer });
  assert.ok(byContractor.json.items.some((a) => a.id === ids.a4));

  const byManager = await ctx.request(`/api/activities?limit=500&manager=${encodeURIComponent('مسئول آلفا')}`, { token: ctx.tokens.viewer });
  assert.ok(byManager.json.items.some((a) => a.id === ids.a1));

  // صفحه‌بندی و مرتب‌سازی
  const page1 = await ctx.request('/api/activities?limit=2&offset=0&sort=priority&order=asc', { token: ctx.tokens.viewer });
  assert.equal(page1.status, 200);
  assert.equal(page1.json.items.length, 2);
  assert.equal(page1.json.limit, 2);
  assert.equal(page1.json.offset, 0);
  assert.equal(page1.json.total, all.json.total);
  assert.ok(page1.json.items[0].priority <= page1.json.items[1].priority);
  const ascending = await ctx.request('/api/activities?limit=500&sort=priority&order=asc', { token: ctx.tokens.viewer });
  for (let i = 1; i < ascending.json.items.length; i += 1) {
    assert.ok(ascending.json.items[i - 1].priority <= ascending.json.items[i].priority);
  }
  assert.equal(ascending.json.items[ascending.json.items.length - 1].priority, 3);

  const badFilter = await ctx.request('/api/activities?franchise=bad', { token: ctx.tokens.viewer });
  assert.equal(badFilter.status, 400);
  const badPriority = await ctx.request('/api/activities?priority=9', { token: ctx.tokens.viewer });
  assert.equal(badPriority.status, 400);

  // ۵۰ درخواست هم‌زمان (شبیه‌سازی ۵۰ کاربر هم‌زمان) و ۲۰ ایجاد موازی
  const parallelReads = await Promise.all(
    Array.from({ length: 50 }, (_, i) => ctx.request('/api/activities?limit=5', { token: i % 2 ? ctx.tokens.viewer : ctx.tokens.editor }))
  );
  assert.ok(parallelReads.every((r) => r.status === 200 && Array.isArray(r.json.items)));

  const parallelCreates = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      ctx.request('/api/activities', {
        method: 'POST',
        token: ctx.tokens.admin,
        body: { title: `ایجاد موازی ${i}`, franchiseId: 'wtpg' },
      })
    )
  );
  assert.ok(parallelCreates.every((r) => r.status === 201));
  const createdTimes = parallelCreates.map((r) => r.json.activity.updatedAt);
  assert.equal(new Set(createdTimes).size, 20);
  assert.deepEqual(createdTimes.slice().sort(), createdTimes);
});

test('sync: pull by time/cursor, push, conflicts recorded in history and deletes', async () => {
  const pullAll = await ctx.request('/api/sync/pull', { token: ctx.tokens.viewer });
  assert.equal(pullAll.status, 200);
  assert.ok(Number.isInteger(pullAll.json.cursor));
  assert.ok(!Number.isNaN(Date.parse(pullAll.json.serverTime)));
  assert.ok(Array.isArray(pullAll.json.changes));
  assert.equal(pullAll.json.count, pullAll.json.changes.length);
  const T0 = pullAll.json.serverTime;
  const C0 = pullAll.json.cursor;

  // ایجاد از طریق push (بدون نسخه)
  const pushCreate = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { changes: [{ id: 'sync-1', title: 'همگام یک', franchiseId: 'wtpg', status: 'active', priority: 2, plannedStart: '2026-06-01' }] },
  });
  assert.equal(pushCreate.status, 200);
  assert.equal(pushCreate.json.results[0].status, 'created');
  assert.equal(pushCreate.json.results[0].version, 1);
  assert.ok(pushCreate.json.results[0].historyId > 0);
  assert.equal(pushCreate.json.applied.created, 1);
  state.sync1 = pushCreate.json.results[0].activity;

  const histSyncCreate = await ctx.request('/api/activities/sync-1/history', { token: ctx.tokens.admin });
  assert.equal(histSyncCreate.json.items[0].action, 'create');
  assert.equal(histSyncCreate.json.items[0].source, 'sync');
  assert.equal(histSyncCreate.json.items[0].userName, 'admin');

  // دریافت تغییرات از زمان T0
  const pullSince = await ctx.request(`/api/sync/pull?since=${encodeURIComponent(T0)}`, { token: ctx.tokens.viewer });
  assert.equal(pullSince.status, 200);
  assert.ok(pullSince.json.changes.some((a) => a.id === 'sync-1' && a.version === 1));
  const T1 = pullSince.json.serverTime;

  // ویرایش از طریق push با نسخه‌ی درست
  const pushUpdate = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.editor,
    body: { changes: [{ id: 'sync-1', version: 1, title: 'همگام یک - ویرایش کلاینت' }] },
  });
  assert.equal(pushUpdate.status, 200);
  assert.equal(pushUpdate.json.results[0].status, 'updated');
  assert.equal(pushUpdate.json.results[0].version, 2);
  const histSyncUpdate = await ctx.request('/api/activities/sync-1/history', { token: ctx.tokens.admin });
  assert.equal(histSyncUpdate.json.items[0].action, 'update');
  assert.equal(histSyncUpdate.json.items[0].source, 'sync');
  assert.equal(histSyncUpdate.json.items[0].userName, 'editor');
  assert.equal(histSyncUpdate.json.items[0].before.title, 'همگام یک');
  assert.equal(histSyncUpdate.json.items[0].after.title, 'همگام یک - ویرایش کلاینت');

  // تغییر در سرور (نسخه‌ی جدیدتر)
  const serverEdit = await ctx.request('/api/activities/sync-1', {
    method: 'PUT',
    token: ctx.tokens.admin,
    body: { version: 2, title: 'نسخه سرور برنده' },
  });
  assert.equal(serverEdit.status, 200);
  assert.equal(serverEdit.json.activity.version, 3);

  // ارسال محلی کهنه => تضاد، بدون تغییر در سرور و با ثبت در history
  const conflictRes = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.editor,
    body: { changes: [{ id: 'sync-1', version: 2, title: 'تلاش کلاینت کهنه', status: 'done' }] },
  });
  assert.equal(conflictRes.status, 200);
  assert.equal(conflictRes.json.results[0].status, 'conflict');
  assert.equal(conflictRes.json.results[0].version, 3);
  assert.equal(conflictRes.json.conflicts.length, 1);
  assert.equal(conflictRes.json.applied.conflicts, 1);
  const conflict = conflictRes.json.conflicts[0];
  assert.equal(conflict.id, 'sync-1');
  assert.equal(conflict.clientVersion, 2);
  assert.equal(conflict.serverVersion, 3);
  assert.equal(conflict.server.title, 'نسخه سرور برنده');
  assert.equal(conflict.attempted.title, 'تلاش کلاینت کهنه');
  assert.equal(conflict.reason, 'version_conflict');
  assert.ok(conflict.historyId > 0);
  state.conflictHistoryId = conflict.historyId;

  const histConflict = await ctx.request('/api/activities/sync-1/history', { token: ctx.tokens.admin });
  assert.equal(histConflict.json.items[0].action, 'conflict');
  assert.equal(histConflict.json.items[0].id, conflict.historyId);
  assert.equal(histConflict.json.items[0].userName, 'editor');
  assert.equal(histConflict.json.items[0].source, 'sync');
  assert.equal(histConflict.json.items[0].before.title, 'نسخه سرور برنده');
  assert.equal(histConflict.json.items[0].after.title, 'تلاش کلاینت کهنه');
  assert.equal(histConflict.json.items[0].after.version, 2);
  assert.match(histConflict.json.items[0].note, /نسخه‌ی کلاینت 2/);
  assert.ok(histConflict.json.items[0].changedFields.includes('title'));

  const afterConflict = await ctx.request('/api/activities/sync-1', { token: ctx.tokens.admin });
  assert.equal(afterConflict.json.activity.title, 'نسخه سرور برنده');
  assert.equal(afterConflict.json.activity.version, 3);

  // pull از since نشان می‌دهد سرور همان نسخه‌ی ۳ را دارد
  const pullAfterConflict = await ctx.request(`/api/sync/pull?since=${encodeURIComponent(T1)}`, { token: ctx.tokens.viewer });
  const sync1Change = pullAfterConflict.json.changes.find((a) => a.id === 'sync-1');
  assert.equal(sync1Change.version, 3);
  assert.equal(sync1Change.title, 'نسخه سرور برنده');

  // ارسال بدون نسخه نیز تضاد است
  const noVersion = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { changes: [{ id: 'sync-1', title: 'بدون نسخه' }] },
  });
  assert.equal(noVersion.json.results[0].status, 'conflict');
  const histNoVersion = await ctx.request('/api/history?action=conflict&limit=50', { token: ctx.tokens.admin });
  assert.ok(histNoVersion.json.items.some((h) => h.activityId === 'sync-1'));
  assert.ok(histNoVersion.json.total >= 2);

  // ارسال با نسخه‌ی درست پس از تضاد
  const retry = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.editor,
    body: { changes: [{ id: 'sync-1', version: 3, title: 'ادیت ویرایشگر' }] },
  });
  assert.equal(retry.json.results[0].status, 'updated');
  assert.equal(retry.json.results[0].version, 4);

  // ایجاد و حذف نرم از طریق همگام‌سازی
  const pushCreate2 = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: [{ id: 'sync-2', title: 'همگام دو', franchiseId: 'wtpg' }],
  });
  assert.equal(pushCreate2.json.results[0].status, 'created');
  const pushDelete = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { changes: [{ id: 'sync-2', version: 1, deleted: true }] },
  });
  assert.equal(pushDelete.json.results[0].status, 'deleted');
  assert.equal(pushDelete.json.results[0].version, 2);
  assert.ok(pushDelete.json.results[0].activity.deletedAt);

  const pullSinceCursor = await ctx.request(`/api/sync/pull?sinceSeq=${C0}`, { token: ctx.tokens.viewer });
  assert.equal(pullSinceCursor.status, 200);
  const sync2Deleted = pullSinceCursor.json.changes.find((a) => a.id === 'sync-2');
  assert.ok(sync2Deleted);
  assert.equal(sync2Deleted.version, 2);
  assert.ok(sync2Deleted.deletedAt);
  assert.ok(pullSinceCursor.json.cursor > C0);

  // حذف تکراری با همان نسخه idempotent است
  const deleteAgain = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { changes: [{ id: 'sync-2', version: 2, deleted: true }] },
  });
  assert.equal(deleteAgain.json.results[0].status, 'unchanged');

  // ویرایش روی فعالیت حذف‌شده => تضاد با دلیل server_deleted
  const updateDeleted = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { changes: [{ id: 'sync-2', version: 2, title: 'ویرایش حذف‌شده' }] },
  });
  assert.equal(updateDeleted.json.results[0].status, 'conflict');
  assert.equal(updateDeleted.json.results[0].reason, 'server_deleted');
  assert.equal(updateDeleted.json.conflicts[0].reason, 'server_deleted');

  // بازیابی از طریق همگام‌سازی
  const restore = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: { changes: [{ id: 'sync-2', action: 'restore', version: 2 }] },
  });
  assert.equal(restore.json.results[0].status, 'restored');
  assert.equal(restore.json.results[0].version, 3);
  assert.equal(restore.json.results[0].activity.deletedAt, null);

  // محدودیت واحد برای ویرایشگر در همگام‌سازی
  const editorCreateSwi = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.editor,
    body: { changes: [{ id: 'sync-editor-swi', title: 'غیرمجاز', franchiseId: 'swi' }] },
  });
  assert.equal(editorCreateSwi.json.results[0].status, 'rejected');
  assert.equal(editorCreateSwi.json.results[0].code, 'UNIT_FORBIDDEN');
  assert.equal(editorCreateSwi.json.applied.rejected, 1);
  const editorBad = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.editor,
    body: { changes: [{ id: 'sync-1', version: 4, franchiseId: 'swi' }] },
  });
  assert.equal(editorBad.json.results[0].status, 'rejected');
  assert.equal(editorBad.json.results[0].code, 'UNIT_FORBIDDEN');

  const viewerPush = await ctx.request('/api/sync/push', {
    method: 'POST',
    token: ctx.tokens.viewer,
    body: { changes: [{ id: 'sync-viewer', title: 'x', franchiseId: 'wtpg' }] },
  });
  assert.equal(viewerPush.status, 403);

  const badPush = await ctx.request('/api/sync/push', { method: 'POST', token: ctx.tokens.admin, body: { changes: 'nope' } });
  assert.equal(badPush.status, 400);

  // endpoint ترکیبی: دریافت تغییرات از since و ارسال تغییرات محلی
  const beforeCombined = await ctx.request('/api/sync/pull', { token: ctx.tokens.viewer });
  const combined = await ctx.request('/api/sync', {
    method: 'POST',
    token: ctx.tokens.admin,
    body: {
      since: beforeCombined.json.serverTime,
      changes: [{ id: 'sync-3', title: 'همگام سه', franchiseId: 'asu1', status: 'notstarted' }],
    },
  });
  assert.equal(combined.status, 200);
  assert.equal(combined.json.count, 0);
  assert.deepEqual(combined.json.changes, []);
  assert.equal(combined.json.results[0].status, 'created');
  assert.ok(combined.json.cursor > beforeCombined.json.cursor);
  assert.ok(combined.json.serverTime > beforeCombined.json.serverTime);

  const pullAfterCombined = await ctx.request(`/api/sync/pull?since=${encodeURIComponent(combined.json.serverTime)}`, { token: ctx.tokens.viewer });
  assert.equal(pullAfterCombined.json.count, 0);
  assert.ok(pullAfterCombined.json.cursor >= combined.json.cursor);

  const badSince = await ctx.request('/api/sync/pull?since=not-a-date', { token: ctx.tokens.viewer });
  assert.equal(badSince.status, 400);
  const badSeq = await ctx.request('/api/sync/pull?sinceSeq=-5', { token: ctx.tokens.viewer });
  assert.equal(badSeq.status, 400);
});

test('export/import: dashboard-compatible JSON, validation and history', async () => {
  const exp = await ctx.request('/api/export', { token: ctx.tokens.viewer });
  assert.equal(exp.status, 200);
  assert.match(exp.headers.get('content-disposition') || '', /attachment; filename="projectyar-backup-\d{4}-\d{2}-\d{2}\.json"/);
  assert.equal(exp.json.app, 'projectyar');
  assert.equal(exp.json.version, 3);
  assert.equal(exp.json.data.version, 3);
  assert.ok(Array.isArray(exp.json.data.projects));
  assert.ok(Array.isArray(exp.json.data.tasks));
  assert.deepEqual(exp.json.data.franchises.map((f) => f.id), ['wtpg', 'swi', 'asu1']);
  assert.ok(exp.json.data.disciplines.some((d) => d.id === 'execution'));
  assert.ok(exp.json.data.settings.groupLabel.singular === 'واحد');
  assert.ok(exp.json.data.projects.length >= 8);
  const exportedAction = exp.json.data.projects.find((p) => p.id === state.act1.id);
  assert.ok(exportedAction);
  assert.equal(exportedAction.updatedAt, '2026-02-10'); // فیلد updatedAt داشبورد
  assert.equal(exportedAction.actionUpdatedAt, undefined);
  assert.equal(exportedAction.version, undefined);
  assert.equal(exportedAction.deletedAt, undefined);
  for (const p of exp.json.data.projects) {
    assert.ok(p.id && p.title && p.franchiseId);
    assert.ok(Array.isArray(p.franchiseIds));
    assert.equal(typeof p.updatedAt, 'string');
    assert.ok(!('deletedAt' in p));
  }
  assert.ok(!exp.text.includes('$2'));
  assert.ok(!exp.text.includes('password_hash'));
  assert.ok(!exp.text.includes('passwordHash'));
  assert.ok(!exp.text.includes('AdminPass123!'));
  assert.ok(exp.json.meta && typeof exp.json.meta.cursor === 'number');

  state.exportBefore = exp.json;
  const removedExpected = exp.json.data.projects.length;

  const importPayload = {
    app: 'projectyar',
    version: 3,
    exportedAt: '2026-01-01T00:00:00.000Z',
    data: {
      version: 3,
      settings: { groupLabel: { singular: 'گروه', plural: 'گروه‌ها' } },
      franchises: [
        {
          id: 'wtpg',
          name: 'نام قدیمی',
          city: 'بندرعباس',
          manager: 'مدیر سفارشی WTPG',
          phone: '۰۷۶-۰۰۰۰۰۰۰',
          color: '#112233',
          openedAt: '2026-01-01',
          description: 'توضیح سفارشی',
          createdAt: '2025-01-01T00:00:00.000Z',
        },
      ],
      disciplines: [{ id: 'custom-x', label: 'رشته سفارشی', color: '#123456' }],
      projects: [
        {
          id: 'imp-1',
          title: 'واردشده یک',
          franchiseId: 'wtpg',
          franchiseIds: ['wtpg', 'swi'],
          priority: 1,
          discipline: 'custom-x',
          contractor: 'پیمانکار واردشده',
          manager: 'مسئول واردشده',
          plannedStart: '2026-01-01',
          plannedEnd: '2026-02-01',
          actualStart: '2026-01-05',
          actualEnd: '2026-03-01',
          plannedProgress: 50,
          actualProgress: 20,
          status: 'active',
          actionStatus: 'following',
          followUpDate: '2026-01-15',
          followUpRef: 'مرجع پیگیری',
          lastAction: 'اقدام پیگیری',
          updatedAt: '2026-01-10',
          description: 'توضیح فعالیت واردشده',
          createdAt: '2025-12-01T00:00:00.000Z',
        },
        {
          id: 'imp-2',
          title: 'واردشده دو',
          franchiseId: 'unknown-unit',
          status: 'pending',
          priority: 9,
          discipline: 'civil',
          plannedProgress: 150,
          actualProgress: -5,
          followUpDate: '2026-13-40',
          updatedAt: 'bad-date',
        },
        {
          id: 'imp-3',
          title: '',
          franchiseId: 'asu1',
          status: 'done',
          actualProgress: 10,
          plannedStart: '2026-05-10',
          plannedEnd: '2026-05-01',
        },
      ],
      tasks: [
        {
          id: 't1',
          projectId: 'imp-1',
          title: 'وظیفه یک',
          status: 'doing',
          priority: 'high',
          assignee: 'مهدی',
          dueDate: '2026-01-20',
          checklist: [
            { id: 'c1', text: 'بله', done: true },
            { id: 'c2', text: 'خیر', done: false },
          ],
          createdAt: '2026-01-01T10:00:00.000Z',
        },
        { id: 't2', projectId: 'missing-project', title: 'باید حذف شود', status: 'todo' },
        {
          id: 't3',
          projectId: 'imp-3',
          title: 'وظیفه تکمیل‌شده',
          status: 'todo',
          priority: 'low',
          checklist: [{ id: 'c3', text: 'انجام شد', done: true }],
          createdAt: '2026-01-02T10:00:00.000Z',
        },
      ],
    },
  };

  // فقط مدیر واردسازی می‌کند
  for (const token of [ctx.tokens.editor, ctx.tokens.viewer]) {
    const forbidden = await ctx.request('/api/import', { method: 'POST', token, body: importPayload });
    assert.equal(forbidden.status, 403);
  }

  const invalid = await ctx.request('/api/import', { method: 'POST', token: ctx.tokens.admin, body: { foo: 'bar' } });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.json.code, 'INVALID_IMPORT');

  const dupPayload = JSON.parse(JSON.stringify(importPayload));
  dupPayload.data.projects.push({ id: 'imp-1', title: 'تکراری', franchiseId: 'wtpg' });
  const dupRes = await ctx.request('/api/import', { method: 'POST', token: ctx.tokens.admin, body: dupPayload });
  assert.equal(dupRes.status, 400);
  assert.equal(dupRes.json.code, 'INVALID_IMPORT');
  // واردسازی ناموفق داده‌ای را تغییر نداد
  const unchanged = await ctx.request('/api/export', { token: ctx.tokens.admin });
  assert.equal(unchanged.json.data.projects.length, removedExpected);

  const imported = await ctx.request('/api/import', { method: 'POST', token: ctx.tokens.admin, body: importPayload });
  assert.equal(imported.status, 200);
  assert.equal(imported.json.ok, true);
  assert.equal(imported.json.imported.activities, 3);
  assert.equal(imported.json.imported.removed, removedExpected);
  assert.equal(imported.json.imported.tasks, 2);
  assert.ok(imported.json.historyId > 0);

  const list = await ctx.request('/api/activities?limit=100', { token: ctx.tokens.viewer });
  assert.equal(list.json.total, 3);
  assert.deepEqual(list.json.items.map((a) => a.id).sort(), ['imp-1', 'imp-2', 'imp-3']);
  const imp1 = list.json.items.find((a) => a.id === 'imp-1');
  const imp2 = list.json.items.find((a) => a.id === 'imp-2');
  const imp3 = list.json.items.find((a) => a.id === 'imp-3');
  assert.equal(imp1.actionUpdatedAt, '2026-01-10');
  assert.equal(imp1.actionStatus, 'following');
  assert.equal(imp1.discipline, 'custom-x');
  assert.deepEqual(imp1.franchiseIds, ['wtpg', 'swi']);
  assert.equal(imp1.createdAt, '2025-12-01T00:00:00.000Z');
  assert.equal(imp1.version, 1);
  assert.equal(imp1.updatedBy, 'admin');
  assert.ok(imp1.updatedAt > '2026-01-10');

  assert.equal(imp2.franchiseId, '__unmapped__');
  assert.deepEqual(imp2.franchiseIds, ['__unmapped__']);
  assert.equal(imp2.status, 'notstarted');
  assert.equal(imp2.actionStatus, 'open');
  assert.equal(imp2.priority, 2);
  assert.equal(imp2.discipline, 'execution');
  assert.equal(imp2.plannedProgress, 100);
  assert.equal(imp2.actualProgress, 0);
  assert.equal(imp2.followUpDate, '');
  assert.equal(imp2.actionUpdatedAt, '');

  assert.equal(imp3.title, 'فعالیت بدون عنوان');
  assert.equal(imp3.actualProgress, 100);
  assert.equal(imp3.plannedEnd, '2026-05-10');
  assert.equal(imp3.actionStatus, 'closed');

  // خروجی پس از واردسازی: رشته‌ی سفارشی، وظایف، واحدها و تاریخ اقدام
  const exp2 = await ctx.request('/api/export', { token: ctx.tokens.admin });
  assert.equal(exp2.json.data.projects.length, 3);
  assert.ok(exp2.json.data.disciplines.some((d) => d.id === 'custom-x'));
  assert.equal(exp2.json.data.franchises.length, 3);
  const wtpgF = exp2.json.data.franchises.find((f) => f.id === 'wtpg');
  assert.equal(wtpgF.manager, 'مدیر سفارشی WTPG');
  assert.equal(wtpgF.openedAt, '2026-01-01');
  assert.equal(exp2.json.data.settings.groupLabel.singular, 'واحد'); // مثل داشبورد ثابت است
  assert.equal(exp2.json.data.tasks.length, 2);
  const task3 = exp2.json.data.tasks.find((t) => t.id === 't3');
  assert.equal(task3.status, 'done');
  assert.ok(!exp2.json.data.tasks.some((t) => t.id === 't2'));
  const exportedImp1 = exp2.json.data.projects.find((p) => p.id === 'imp-1');
  assert.equal(exportedImp1.updatedAt, '2026-01-10');
  assert.equal(exportedImp1.discipline, 'custom-x');

  // history واردسازی
  const histImp1 = await ctx.request('/api/activities/imp-1/history', { token: ctx.tokens.admin });
  assert.equal(histImp1.json.items[0].action, 'import');
  assert.equal(histImp1.json.items[0].userName, 'admin');
  assert.equal(histImp1.json.items[0].before, null);
  assert.equal(histImp1.json.items[0].after.title, 'واردشده یک');
  assert.equal(histImp1.json.items[0].source, 'import');

  const importSummary = await ctx.request('/api/history?action=import&limit=100', { token: ctx.tokens.admin });
  const summary = importSummary.json.items.find((h) => h.activityId === '__dataset__');
  assert.ok(summary);
  assert.equal(summary.before.activities, removedExpected);
  assert.equal(summary.after.activities, 3);
  assert.equal(summary.after.tasks, 2);

  const importDeletes = await ctx.request('/api/history?action=delete&limit=500', { token: ctx.tokens.admin });
  assert.ok(importDeletes.json.items.some((h) => h.source === 'import' && h.before && h.after === null));

  // واردسازی حالت خام داشبورد (بدون پوشش app/data)
  const rawState = {
    version: 3,
    settings: { groupLabel: { singular: 'واحد', plural: 'واحدها' } },
    franchises: [],
    disciplines: [],
    projects: [{ id: 'raw-1', title: 'فعالیت خام', franchiseId: 'asu1', status: 'active', priority: 3 }],
    tasks: [],
  };
  const rawImport = await ctx.request('/api/import', { method: 'POST', token: ctx.tokens.admin, body: rawState });
  assert.equal(rawImport.status, 200);
  assert.equal(rawImport.json.imported.activities, 1);
  const exp3 = await ctx.request('/api/export', { token: ctx.tokens.admin });
  assert.equal(exp3.json.data.projects.length, 1);
  assert.equal(exp3.json.data.projects[0].id, 'raw-1');
  assert.equal(exp3.json.data.projects[0].priority, 3);

  // پوشش localStorage دسکتاپ
  const desktopPayload = {
    app: 'projectyar',
    appVersion: '3.5.0',
    savedAt: '2026-01-03T00:00:00.000Z',
    localStorage: {
      'py-data-v3': JSON.stringify({
        version: 3,
        settings: {},
        franchises: [],
        disciplines: [],
        projects: [{ id: 'desk-1', title: 'فعالیت دسکتاپ', franchiseId: 'swi', status: 'notstarted' }],
        tasks: [],
      }),
    },
  };
  const deskImport = await ctx.request('/api/import', { method: 'POST', token: ctx.tokens.admin, body: desktopPayload });
  assert.equal(deskImport.status, 200);
  const exp4 = await ctx.request('/api/export', { token: ctx.tokens.admin });
  assert.equal(exp4.json.data.projects.length, 1);
  assert.equal(exp4.json.data.projects[0].id, 'desk-1');
});

test('history global list filters and pagination', async () => {
  const all = await ctx.request('/api/history?limit=5&offset=0', { token: ctx.tokens.viewer });
  assert.equal(all.status, 200);
  assert.equal(all.json.items.length, 5);
  assert.ok(all.json.total > 10);
  assert.ok(all.json.items[0].id > all.json.items[1].id);
  const asc = await ctx.request('/api/history?limit=5&order=asc', { token: ctx.tokens.viewer });
  assert.ok(asc.json.items[0].id < asc.json.items[1].id);
  const byUser = await ctx.request(`/api/history?limit=500&userId=${ctx.editor.id}`, { token: ctx.tokens.viewer });
  assert.ok(byUser.json.items.length >= 1);
  assert.ok(byUser.json.items.every((h) => h.userId === ctx.editor.id));
  const byAction = await ctx.request('/api/history?limit=500&action=create', { token: ctx.tokens.viewer });
  assert.ok(byAction.json.items.every((h) => h.action === 'create'));
  const missingActivity = await ctx.request('/api/history?activityId=no-such', { token: ctx.tokens.viewer });
  assert.equal(missingActivity.json.total, 0);
  const historyMissingActivity = await ctx.request('/api/activities/no-such/history', { token: ctx.tokens.viewer });
  assert.equal(historyMissingActivity.status, 404);
});

test('malformed JSON returns 400 without internals', async () => {
  const res = await ctx.request('/api/activities', { method: 'POST', token: ctx.tokens.admin, body: '{"title": ' });
  assert.equal(res.status, 400);
  assert.equal(res.json.code, 'INVALID_JSON');
});
