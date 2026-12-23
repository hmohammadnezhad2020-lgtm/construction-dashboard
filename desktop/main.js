'use strict';

const { app, BrowserWindow, Menu, dialog, shell, ipcMain } = require('electron');
const fs = require('fs');
const http = require('http');
const path = require('path');

// origin ثابت روی loopback؛ برای localStorage، سرویس‌ور و پایداری داده‌ها بین اجراها
const APP_HOST = '127.0.0.1';
const envPort = Number(process.env.PROJECTYAR_PORT);
const APP_PORT = Number.isInteger(envPort) && envPort > 0 && envPort < 65536 ? envPort : 43917;
const APP_ORIGIN = `http://${APP_HOST}:${APP_PORT}`;
const START_URL = `${APP_ORIGIN}/index.html`;

const DATA_KEY = 'py-data-v3';
const MANAGED_PREFIX = 'py-';
const DATA_FILE_NAME = 'projectyar-data.json';
const BACKUP_PREFIX = 'projectyar-backup-';
const BACKUP_FILE_RE = /^projectyar-backup-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-\d{3}\.json$/;
const MAX_BACKUPS = 30;

// مسیر جایگزین userData فقط برای تست‌های خودکار/چندنسخه‌ای؛ در استفاده‌ی عادی تنظیم نمی‌شود
if (process.env.PROJECTYAR_USER_DATA) {
  try {
    const customUserData = path.resolve(process.env.PROJECTYAR_USER_DATA);
    fs.mkdirSync(customUserData, { recursive: true });
    app.setPath('userData', customUserData);
  } catch (err) {
    console.warn('[پروژه‌یار] تنظیم مسیر userData سفارشی ناموفق بود:', err.message);
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

let mainWindow = null;
let appServer = null;
let lastKeys = {};
let closing = false;
let readyToClose = false;

function dashboardRoot() {
  return app.isPackaged
    ? path.join(__dirname, 'dashboard')
    : path.resolve(__dirname, '..', 'dashboard');
}

function userDataFile() {
  return path.join(app.getPath('userData'), DATA_FILE_NAME);
}

function backupDirectory() {
  if (process.env.PROJECTYAR_BACKUP_DIR) return path.resolve(process.env.PROJECTYAR_BACKUP_DIR);
  return path.join(app.getPath('documents'), 'ProjectYar', 'Backups');
}

function isManagedKey(key) {
  return typeof key === 'string' && (key === DATA_KEY || key.indexOf(MANAGED_PREFIX) === 0);
}

function sanitizeKeys(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  Object.keys(raw).forEach((key) => {
    if (isManagedKey(key) && typeof raw[key] === 'string') out[key] = raw[key];
  });
  return out;
}

function extractKeysFromPayload(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  if (parsed.localStorage && typeof parsed.localStorage === 'object' && !Array.isArray(parsed.localStorage)) {
    const keys = sanitizeKeys(parsed.localStorage);
    if (keys[DATA_KEY]) return { keys, full: true };
  }
  const data = parsed.data && typeof parsed.data === 'object'
    ? parsed.data
    : (Array.isArray(parsed.projects) || Array.isArray(parsed.franchises) ? parsed : null);
  if (data) return { keys: { [DATA_KEY]: JSON.stringify(data) }, full: false };
  return null;
}

function buildPayload(keys) {
  const clean = sanitizeKeys(keys);
  let data = null;
  let dataVersion = 3;
  if (clean[DATA_KEY]) {
    try {
      const parsed = JSON.parse(clean[DATA_KEY]);
      if (parsed && typeof parsed === 'object') {
        data = parsed;
        const v = Number(parsed.version);
        if (Number.isFinite(v)) dataVersion = v;
      }
    } catch (err) {
      console.warn('[پروژه‌یار] داده‌ی اصلی localStorage قابل تجزیه نبود.', err.message);
    }
  }
  return {
    app: 'projectyar',
    version: dataVersion,
    appVersion: app.getVersion(),
    savedAt: new Date().toISOString(),
    data,
    localStorage: clean,
  };
}

function loadInitialKeys() {
  const file = userDataFile();
  try {
    if (!fs.existsSync(file)) return {};
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    const extracted = extractKeysFromPayload(parsed);
    return extracted ? extracted.keys : {};
  } catch (err) {
    console.warn('[پروژه‌یار] خواندن فایل داده‌ی userData ناموفق بود:', err.message);
    return {};
  }
}

function saveUserDataFile(keys) {
  const clean = sanitizeKeys(keys);
  if (!clean[DATA_KEY]) return false;
  const file = userDataFile();
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const payload = buildPayload(clean);
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    try {
      fs.renameSync(tmp, file);
    } catch (err) {
      fs.copyFileSync(tmp, file);
      try { fs.unlinkSync(tmp); } catch (e) { /* ignore */ }
    }
    lastKeys = clean;
    return true;
  } catch (err) {
    console.error('[پروژه‌یار] ذخیره‌ی فایل داده‌ی userData ناموفق بود:', err);
    return false;
  }
}

function pad(n, width = 2) {
  return String(n).padStart(width, '0');
}

function fileStamp(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}-${pad(d.getMilliseconds(), 3)}`;
}

function pruneBackups(dir) {
  try {
    const files = fs.readdirSync(dir)
      .filter((name) => BACKUP_FILE_RE.test(name))
      .sort((a, b) => b.localeCompare(a));
    files.slice(MAX_BACKUPS).forEach((name) => {
      try { fs.unlinkSync(path.join(dir, name)); } catch (err) { /* ignore */ }
    });
  } catch (err) {
    console.warn('[پروژه‌یار] پاک‌سازی پشتیبان‌های قدیمی ناموفق بود:', err.message);
  }
}

function writeExitBackup(keys) {
  const clean = sanitizeKeys(keys);
  if (!clean[DATA_KEY]) return null;
  const dir = backupDirectory();
  try {
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${BACKUP_PREFIX}${fileStamp()}.json`);
    fs.writeFileSync(file, JSON.stringify(buildPayload(clean), null, 2), 'utf8');
    pruneBackups(dir);
    return file;
  } catch (err) {
    console.error('[پروژه‌یار] ذخیره‌ی پشتیبان هنگام خروج ناموفق بود:', err);
    return null;
  }
}

/* ---------- سرور محلی ثابت برای محتوای آفلاین داشبورد ---------- */

function contentType(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function resolveRequestPath(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl || '/', APP_ORIGIN);
  } catch (err) {
    return { status: 400 };
  }
  if (url.origin !== APP_ORIGIN) return { status: 403 };
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname || '/');
  } catch (err) {
    return { status: 400 };
  }
  if (pathname.indexOf('\0') !== -1) return { status: 400 };
  if (!pathname || pathname === '/') pathname = '/index.html';
  if (pathname.endsWith('/')) pathname += 'index.html';

  const root = dashboardRoot();
  const resolved = path.resolve(root, `.${pathname}`);
  const rel = path.relative(root, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return { status: 403 };
  return { filePath: resolved };
}

function sendText(res, status, text) {
  if (res.headersSent) {
    res.end();
    return;
  }
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(text);
}

async function handleHttpRequest(req, res) {
  try {
    const host = String(req.headers.host || '').toLowerCase();
    if (host !== `${APP_HOST}:${APP_PORT}`.toLowerCase()) {
      sendText(res, 403, 'Forbidden');
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' });
      res.end('Method Not Allowed');
      return;
    }

    const target = resolveRequestPath(req.url);
    if (!target.filePath) {
      sendText(res, target.status || 400, target.status === 403 ? 'Forbidden' : 'Bad Request');
      return;
    }

    let finalPath = target.filePath;
    let stat;
    try {
      stat = await fs.promises.stat(finalPath);
    } catch (err) {
      sendText(res, 404, 'Not Found');
      return;
    }
    if (stat.isDirectory()) {
      finalPath = path.join(finalPath, 'index.html');
      try {
        stat = await fs.promises.stat(finalPath);
      } catch (err) {
        sendText(res, 404, 'Not Found');
        return;
      }
    }
    if (!stat.isFile()) {
      sendText(res, 404, 'Not Found');
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType(finalPath),
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(finalPath);
    stream.on('error', (err) => {
      console.error('[پروژه‌یار] خطای خواندن فایل داشبورد:', err.message);
      res.destroy();
    });
    stream.pipe(res);
  } catch (err) {
    console.error('[پروژه‌یار] خطای سرو محتوای آفلاین:', err);
    sendText(res, 500, 'Internal Error');
  }
}

function startAppServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      handleHttpRequest(req, res).catch((err) => {
        console.error('[پروژه‌یار] خطای پیش‌بینی‌نشده‌ی سرور محلی:', err);
        sendText(res, 500, 'Internal Error');
      });
    });
    const onError = (err) => {
      try { server.close(); } catch (e) { /* ignore */ }
      reject(err);
    };
    server.once('error', onError);
    server.listen(APP_PORT, APP_HOST, () => {
      server.removeListener('error', onError);
      server.on('error', (err) => {
        console.error('[پروژه‌یار] خطای سرور محلی:', err.message);
      });
      appServer = server;
      resolve();
    });
  });
}

/* ---------- همگام‌سازی localStorage و فایل JSON ---------- */

function withTimeout(promise, ms) {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) { settled = true; resolve(null); }
    }, ms);
    Promise.resolve(promise).then((value) => {
      if (!settled) { settled = true; clearTimeout(timer); resolve(value); }
    }).catch(() => {
      if (!settled) { settled = true; clearTimeout(timer); resolve(null); }
    });
  });
}

async function captureInMemoryState() {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  // اگر dashboard هنوز داده‌ای در localStorage ننوشته باشد (اجرای نخست پیش از هر ویرایش)،
  // وضعیت درون‌حافظه‌ای از همان مسیر رسمی دکمه‌ی «دانلود پشتیبان (JSON)» خوانده می‌شود.
  const script = `(async () => {
    try {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-action', 'export-data');
      btn.style.display = 'none';
      const originalCreate = URL.createObjectURL;
      const originalClick = HTMLAnchorElement.prototype.click;
      let blob = null;
      URL.createObjectURL = function (obj) {
        if (obj && typeof obj.text === 'function') blob = obj;
        return originalCreate.call(URL, obj);
      };
      HTMLAnchorElement.prototype.click = function () {};
      try {
        (document.body || document.documentElement).appendChild(btn);
        btn.click();
      } finally {
        if (btn.parentNode) btn.parentNode.removeChild(btn);
        HTMLAnchorElement.prototype.click = originalClick;
        URL.createObjectURL = originalCreate;
      }
      if (!blob) return null;
      const parsed = JSON.parse(await blob.text());
      if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') return null;
      return JSON.stringify(parsed.data);
    } catch (err) {
      return null;
    }
  })()`;
  try {
    const raw = await withTimeout(mainWindow.webContents.executeJavaScript(script, true), 3500);
    return typeof raw === 'string' && raw ? raw : null;
  } catch (err) {
    return null;
  }
}

async function snapshotRenderer() {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  const script = `(() => {
    const out = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key === '${DATA_KEY}' || key.indexOf('${MANAGED_PREFIX}') === 0)) {
          const value = localStorage.getItem(key);
          if (typeof value === 'string') out[key] = value;
        }
      }
    } catch (err) { /* ignore */ }
    return out;
  })()`;
  try {
    const raw = await withTimeout(mainWindow.webContents.executeJavaScript(script, true), 3500);
    const keys = raw ? sanitizeKeys(raw) : {};
    if (!keys[DATA_KEY]) {
      const stateJson = await captureInMemoryState();
      if (stateJson) keys[DATA_KEY] = stateJson;
    }
    return keys;
  } catch (err) {
    return null;
  }
}

async function captureLatestKeys() {
  const snap = await snapshotRenderer();
  if (snap && snap[DATA_KEY]) {
    saveUserDataFile(snap);
    return snap;
  }
  return lastKeys[DATA_KEY] ? lastKeys : null;
}

async function finalizeAndClose() {
  if (closing) return;
  closing = true;
  try {
    const keys = await captureLatestKeys();
    if (keys && keys[DATA_KEY]) {
      saveUserDataFile(keys);
      writeExitBackup(keys);
    }
  } catch (err) {
    console.error('[پروژه‌یار] خطا در ذخیره‌سازی هنگام بستن برنامه:', err);
  }
  readyToClose = true;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  else app.quit();
}

function registerIpc() {
  ipcMain.on('projectyar:get-initial', (event) => {
    event.returnValue = { keys: lastKeys };
  });
  ipcMain.on('projectyar:storage-sync', (_event, keys) => {
    const clean = sanitizeKeys(keys);
    if (!clean[DATA_KEY]) return;
    if (JSON.stringify(clean) !== JSON.stringify(lastKeys)) saveUserDataFile(clean);
  });
  ipcMain.on('projectyar:flush-sync', (event, keys) => {
    const clean = sanitizeKeys(keys);
    if (clean[DATA_KEY]) saveUserDataFile(clean);
    event.returnValue = true;
  });
}

/* ---------- منوی فارسی: پشتیبان‌گیری، بازیابی، خروج ---------- */

async function backupFromMenu() {
  try {
    const keys = await captureLatestKeys();
    if (!keys || !keys[DATA_KEY]) {
      await dialog.showMessageBox(mainWindow, { type: 'warning', title: 'پشتیبان‌گیری', message: 'داده‌ای برای پشتیبان‌گیری پیدا نشد.' });
      return;
    }
    const dir = backupDirectory();
    fs.mkdirSync(dir, { recursive: true });
    const defaultPath = path.join(dir, `${BACKUP_PREFIX}${fileStamp()}.json`);
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'پشتیبان‌گیری از داده‌های پروژه‌یار',
      defaultPath,
      filters: [{ name: 'فایل پشتیبان JSON', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return;
    fs.writeFileSync(result.filePath, JSON.stringify(buildPayload(keys), null, 2), 'utf8');
    if (path.resolve(path.dirname(result.filePath)).toLowerCase() === path.resolve(dir).toLowerCase()) {
      pruneBackups(dir);
    }
    await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'پشتیبان‌گیری',
      message: 'پشتیبان با موفقیت ذخیره شد.',
      detail: result.filePath,
    });
  } catch (err) {
    console.error('[پروژه‌یار] پشتیبان‌گیری ناموفق بود:', err);
    await dialog.showMessageBox(mainWindow, { type: 'error', title: 'پشتیبان‌گیری', message: 'ذخیره‌ی فایل پشتیبان ناموفق بود.' });
  }
}

async function restoreFromMenu() {
  try {
    const dir = backupDirectory();
    try { fs.mkdirSync(dir, { recursive: true }); } catch (err) { /* ignore */ }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'بازیابی از فایل پشتیبان',
      defaultPath: dir,
      properties: ['openFile'],
      filters: [{ name: 'فایل پشتیبان JSON', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePaths || !result.filePaths[0]) return;
    const file = result.filePaths[0];
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
      await dialog.showMessageBox(mainWindow, { type: 'error', title: 'بازیابی', message: 'فایل انتخاب‌شده JSON معتبر نیست.' });
      return;
    }
    const extracted = extractKeysFromPayload(parsed);
    let valid = false;
    if (extracted && extracted.keys[DATA_KEY]) {
      try {
        const data = JSON.parse(extracted.keys[DATA_KEY]);
        valid = !!data && typeof data === 'object'
          && Array.isArray(data.projects) && Array.isArray(data.franchises) && Array.isArray(data.tasks);
      } catch (err) { valid = false; }
    }
    if (!valid) {
      await dialog.showMessageBox(mainWindow, { type: 'error', title: 'بازیابی', message: 'ساختار فایل پشتیبان با این برنامه سازگار نیست.' });
      return;
    }
    const confirm = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      title: 'بازیابی داده‌ها',
      message: 'داده‌های فعلی با محتوای فایل پشتیبان جایگزین شود؟',
      buttons: ['بازیابی', 'انصراف'],
      defaultId: 1,
      cancelId: 1,
    });
    if (confirm.response !== 0) return;

    const merged = extracted.full ? extracted.keys : Object.assign({}, lastKeys, extracted.keys);
    saveUserDataFile(merged);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('projectyar:restore', { keys: extracted.keys, replaceAll: extracted.full });
    }
    await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'بازیابی',
      message: 'داده‌ها بازیابی شدند و صفحه بازخوانی می‌شود.',
    });
  } catch (err) {
    console.error('[پروژه‌یار] بازیابی ناموفق بود:', err);
    await dialog.showMessageBox(mainWindow, { type: 'error', title: 'بازیابی', message: 'بازیابی داده‌ها ناموفق بود.' });
  }
}

function buildMenu() {
  return Menu.buildFromTemplate([
    {
      label: 'پروژه‌یار',
      submenu: [
        { label: 'پشتیبان‌گیری', accelerator: 'CmdOrCtrl+S', click: () => { backupFromMenu(); } },
        { label: 'بازیابی', accelerator: 'CmdOrCtrl+O', click: () => { restoreFromMenu(); } },
        { type: 'separator' },
        { label: 'خروج', role: 'quit' },
      ],
    },
  ]);
}

/* ---------- پنجره و چرخه‌ی عمر برنامه ---------- */

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 980,
    minHeight: 640,
    show: false,
    title: 'پروژه‌یار',
    backgroundColor: '#eef2f8',
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      webviewTag: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    if (readyToClose) return;
    event.preventDefault();
    finalizeAndClose();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url || !url.startsWith(`${APP_ORIGIN}/`)) event.preventDefault();
  });

  mainWindow.loadURL(START_URL).catch((err) => {
    console.error('[پروژه‌یار] بارگذاری صفحه‌ی داشبورد ناموفق بود:', err);
  });
}

const hasLock = app.requestSingleInstanceLock();
if (!hasLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    lastKeys = loadInitialKeys();
    registerIpc();
    try {
      await startAppServer();
    } catch (err) {
      console.error('[پروژه‌یار] اجرای سرور محلی ناموفق بود:', err);
      const detail = err && err.code === 'EADDRINUSE'
        ? `پورت ${APP_PORT} روی 127.0.0.1 در حال استفاده است. برنامه‌ای را که این پورت را اشغال کرده ببندید و دوباره اجرا کنید.`
        : String((err && err.message) || err);
      dialog.showErrorBox('پروژه‌یار', `اجرای سرور محلی برنامه ناموفق بود.\n${detail}`);
      app.quit();
      return;
    }
    Menu.setApplicationMenu(buildMenu());
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  }).catch((err) => {
    console.error('[پروژه‌یار] خطای راه‌اندازی برنامه:', err);
    dialog.showErrorBox('پروژه‌یار', 'راه‌اندازی برنامه ناموفق بود.');
    app.quit();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('will-quit', () => {
    if (appServer) {
      try { appServer.close(); } catch (err) { /* ignore */ }
      appServer = null;
    }
  });
}
