'use strict';

const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');

const { ApiError } = require('./errors');
const { validateServerConfig } = require('./config');
const { createUsersService } = require('./users');
const { createAuthService } = require('./auth');
const { createActivitiesService } = require('./activities');
const { createSyncService } = require('./sync');
const { createDatasetService, SERVER_VERSION } = require('./dataset');
const { ensureStateExtra } = require('./state');
const { getMeta } = require('./db');

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function parseOptionalVersion(value) {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) {
    throw new ApiError(400, 'شماره‌ی نسخه (version) باید عدد صحیح مثبت باشد.', 'VALIDATION_ERROR');
  }
  return n;
}

function createApp({ config, db, backupManager = null, logger = console }) {
  const configErrors = validateServerConfig(config);
  if (configErrors.length) {
    const err = new Error(configErrors.join(' '));
    err.code = 'INVALID_CONFIG';
    throw err;
  }

  ensureStateExtra(db);

  const usersService = createUsersService({ db, config });
  const authService = createAuthService({ config, usersService });
  const activitiesService = createActivitiesService({ db });
  const syncService = createSyncService({ db, activitiesService });
  const datasetService = createDatasetService({ db, activitiesService });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          workerSrc: ["'self'", 'blob:'],
          manifestSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: null,
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-origin' },
      referrerPolicy: { policy: 'no-referrer' },
    })
  );

  // گزارش درخواست‌های API بدون بدنه، هدرها یا کوئری (رمز/توکن هرگز لاگ نمی‌شود)
  app.use((req, res, next) => {
    if (!config.logRequests || !req.path.startsWith('/api')) return next();
    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - startedAt) / 1e6;
      if (logger && typeof logger.info === 'function') {
        logger.info(`${req.method} ${req.path} ${res.statusCode} ${ms.toFixed(1)}ms`);
      }
    });
    return next();
  });

  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: config.apiBodyLimit, type: ['application/json', 'application/*+json'] }));

  const auth = authService.authenticate;
  const requireManager = authService.requireManager;
  const requireEditor = authService.requireEditor;

  /* ------------------------------ سلامت ------------------------------ */
  app.get('/api/health', (req, res) => {
    let dbOk = false;
    try {
      dbOk = db.prepare('SELECT 1 AS ok').get().ok === 1;
    } catch (_) {
      dbOk = false;
    }
    const payload = {
      status: dbOk ? 'ok' : 'error',
      ok: dbOk,
      app: 'projectyar-server',
      version: SERVER_VERSION,
      time: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      database: dbOk ? 'ok' : 'error',
      lastBackupAt: backupManager ? backupManager.getLastBackupAt() : (getMeta(db, 'last_backup_at', '') || ''),
    };
    res.status(dbOk ? 200 : 503).json(payload);
  });

  /* --------------------------- احراز هویت --------------------------- */
  const loginLimiter = rateLimit({
    windowMs: Math.max(1000, Math.round(config.loginRateLimitWindowMinutes * 60 * 1000)),
    limit: config.loginRateLimitMax,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next, options) => {
      res.status(options.statusCode).json({
        error: 'تعداد تلاش‌های ناموفق ورود بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.',
        code: 'RATE_LIMITED',
      });
    },
  });

  app.post(
    '/api/auth/login',
    loginLimiter,
    asyncHandler(async (req, res) => {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const result = await authService.login(body.username, body.password);
      res.json(result);
    })
  );

  app.get('/api/auth/me', auth, (req, res) => {
    res.json({ user: req.user });
  });

  /* ------------------------- مدیریت کاربران ------------------------- */
  app.get('/api/users', auth, requireManager, (req, res) => {
    res.json({ users: usersService.listUsers() });
  });

  app.post(
    '/api/users',
    auth,
    requireManager,
    asyncHandler(async (req, res) => {
      const user = await usersService.createUser(req.body);
      res.status(201).json({ user });
    })
  );

  app.get('/api/users/:id', auth, requireManager, (req, res) => {
    const user = usersService.getUser(req.params.id);
    if (!user) throw new ApiError(404, 'کاربر یافت نشد.', 'NOT_FOUND');
    res.json({ user });
  });

  const updateUserHandler = asyncHandler(async (req, res) => {
    const user = await usersService.updateUser(req.params.id, req.body);
    res.json({ user });
  });
  app.put('/api/users/:id', auth, requireManager, updateUserHandler);
  app.patch('/api/users/:id', auth, requireManager, updateUserHandler);

  // حذف کاربر به‌صورت غیرفعال‌سازی انجام می‌شود تا سوابق history حفظ شوند
  app.delete(
    '/api/users/:id',
    auth,
    requireManager,
    asyncHandler(async (req, res) => {
      const existing = usersService.getUser(req.params.id);
      if (!existing) throw new ApiError(404, 'کاربر یافت نشد.', 'NOT_FOUND');
      const user = await usersService.updateUser(req.params.id, { active: false });
      res.json({ ok: true, user, deactivated: true });
    })
  );

  /* ---------------------------- فعالیت‌ها ---------------------------- */
  app.get('/api/activities', auth, (req, res) => {
    res.json(activitiesService.listActivities(req.query, req.user));
  });

  app.post(
    '/api/activities',
    auth,
    requireEditor,
    (req, res) => {
      const result = activitiesService.createActivity(req.body, req.user, { source: 'api' });
      res.status(201).json({ activity: result.activity, historyId: result.historyId });
    }
  );

  app.get('/api/activities/:id/history', auth, (req, res) => {
    res.json(activitiesService.listHistoryForActivity(req.params.id, req.query));
  });

  app.get('/api/activities/:id', auth, (req, res) => {
    const includeDeleted = req.user.role === 'manager' && ['true', '1'].includes(String(req.query.includeDeleted || ''));
    const activity = activitiesService.getActivity(req.params.id, { includeDeleted });
    if (!activity) throw new ApiError(404, 'فعالیت یافت نشد.', 'NOT_FOUND');
    res.json({ activity });
  });

  const updateActivityHandler = (req, res) => {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const expectedVersion = parseOptionalVersion(body.version);
    const result = activitiesService.updateActivity(req.params.id, body, req.user, {
      source: 'api',
      expectedVersion,
    });
    res.json({ activity: result.activity, historyId: result.historyId, changed: result.changed });
  };
  app.put('/api/activities/:id', auth, requireEditor, updateActivityHandler);
  app.patch('/api/activities/:id', auth, requireEditor, updateActivityHandler);

  app.delete('/api/activities/:id', auth, requireEditor, (req, res) => {
    const versionRaw = req.query && req.query.version !== undefined
      ? req.query.version
      : (req.body && typeof req.body === 'object' ? req.body.version : undefined);
    const expectedVersion = parseOptionalVersion(versionRaw);
    const result = activitiesService.deleteActivity(req.params.id, req.user, {
      source: 'api',
      expectedVersion,
    });
    res.json({ ok: true, activity: result.activity, historyId: result.historyId });
  });

  app.post('/api/activities/:id/restore', auth, requireEditor, (req, res) => {
    const result = activitiesService.restoreActivity(req.params.id, req.user, { source: 'api' });
    res.json({ activity: result.activity, historyId: result.historyId });
  });

  app.get('/api/history', auth, (req, res) => {
    res.json(activitiesService.listHistory(req.query));
  });

  /* --------------------------- همگام‌سازی --------------------------- */
  app.get('/api/sync', auth, (req, res) => {
    res.json(syncService.pull(req.query));
  });

  app.get('/api/sync/pull', auth, (req, res) => {
    res.json(syncService.pull(req.query));
  });

  app.post('/api/sync/push', auth, requireEditor, (req, res) => {
    res.json(syncService.push(req.body, req.user));
  });

  app.post('/api/sync', auth, requireEditor, (req, res) => {
    res.json(syncService.sync(req.body, req.user));
  });

  /* ----------------------- خروجی/ورودی کل داده ----------------------- */
  app.get('/api/export', auth, (req, res) => {
    const payload = datasetService.exportData();
    const fileName = `projectyar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.json(payload);
  });

  app.post('/api/import', auth, requireManager, (req, res) => {
    const result = datasetService.importData(req.body, req.user);
    res.json(result);
  });

  /* ------------------- فایل‌های ایستای داشبورد ------------------- */
  app.get('/', (req, res) => {
    res.redirect(302, '/dashboard/');
  });

  app.use(
    '/dashboard',
    express.static(config.dashboardDir, {
      index: 'index.html',
      dotfiles: 'ignore',
      etag: true,
      setHeaders(res, filePath) {
        const ext = path.extname(filePath).toLowerCase();
        if (['.html', '.js', '.css', '.json'].includes(ext)) {
          res.setHeader('Cache-Control', 'no-cache');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=86400');
        }
      },
    })
  );

  /* ------------------------------ 404 ------------------------------ */
  app.use((req, res) => {
    res.status(404).json({ error: 'مسیر یافت نشد.', code: 'NOT_FOUND' });
  });

  /* --------------------------- خطاها --------------------------- */
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    if (err instanceof ApiError) {
      const body = { error: err.message, code: err.code };
      if (err.details !== undefined) body.details = err.details;
      return res.status(err.status).json(body);
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'حجم بدنه‌ی درخواست بیش از حد مجاز است.', code: 'PAYLOAD_TOO_LARGE' });
    }
    if (err && (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400))) {
      return res.status(400).json({ error: 'بدنه‌ی JSON نامعتبر است.', code: 'INVALID_JSON' });
    }
    if (err && Number.isInteger(err.status) && err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({ error: 'درخواست نامعتبر است.', code: 'BAD_REQUEST' });
    }
    if (logger && typeof logger.error === 'function') {
      // فقط پیام خطا و مسیر؛ بدنه، هدرها، رمز و توکن هرگز لاگ نمی‌شوند
      logger.error(`[error] ${req.method} ${req.path}: ${err && err.stack ? err.stack : String(err)}`);
    }
    return res.status(500).json({ error: 'خطای داخلی سرور.', code: 'INTERNAL_ERROR' });
  });

  return app;
}

module.exports = { createApp };
