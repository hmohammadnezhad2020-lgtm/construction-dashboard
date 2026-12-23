'use strict';

const { ipcRenderer } = require('electron');

const DATA_KEY = 'py-data-v3';
const MANAGED_PREFIX = 'py-';

function isManagedKey(key) {
  return typeof key === 'string' && (key === DATA_KEY || key.indexOf(MANAGED_PREFIX) === 0);
}

function collectKeys() {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!isManagedKey(key)) continue;
    const value = localStorage.getItem(key);
    if (typeof value === 'string') out[key] = value;
  }
  return out;
}

// اگر localStorage خالی/بدون داده بود، پیش از اجرای اسکریپت‌های داشبورد از فایل userData بازیابی کن
function restoreInitialIfNeeded() {
  let initial;
  try {
    initial = ipcRenderer.sendSync('projectyar:get-initial');
  } catch (err) {
    return;
  }
  const keys = initial && initial.keys && typeof initial.keys === 'object' ? initial.keys : {};
  if (!keys[DATA_KEY] || typeof keys[DATA_KEY] !== 'string') return;
  let hasData = false;
  try {
    hasData = !!localStorage.getItem(DATA_KEY);
  } catch (err) {
    return;
  }
  if (hasData) return;
  try {
    Object.keys(keys).forEach((key) => {
      if (!isManagedKey(key) || typeof keys[key] !== 'string') return;
      try {
        if (key === DATA_KEY || localStorage.getItem(key) === null) localStorage.setItem(key, keys[key]);
      } catch (err) { /* ignore */ }
    });
  } catch (err) { /* ignore */ }
}

restoreInitialIfNeeded();

let lastSent = '';

function sendSnapshot(force) {
  let keys;
  try {
    keys = collectKeys();
  } catch (err) {
    return;
  }
  if (!keys[DATA_KEY]) return;
  const serialized = JSON.stringify(keys);
  if (!force && serialized === lastSent) return;
  lastSent = serialized;
  try {
    ipcRenderer.send('projectyar:storage-sync', keys);
  } catch (err) { /* ignore */ }
}

setInterval(() => sendSnapshot(false), 400);

window.addEventListener('DOMContentLoaded', () => {
  sendSnapshot(true);
  setTimeout(() => sendSnapshot(true), 900);
});
window.addEventListener('load', () => sendSnapshot(true));

window.addEventListener('beforeunload', () => {
  try {
    const keys = collectKeys();
    if (keys[DATA_KEY]) ipcRenderer.sendSync('projectyar:flush-sync', keys);
  } catch (err) { /* ignore */ }
});

ipcRenderer.on('projectyar:restore', (_event, payload) => {
  try {
    const keys = payload && payload.keys && typeof payload.keys === 'object' ? payload.keys : null;
    if (!keys) return;
    if (payload.replaceAll) {
      const remove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (isManagedKey(key)) remove.push(key);
      }
      remove.forEach((key) => localStorage.removeItem(key));
    }
    Object.keys(keys).forEach((key) => {
      if (isManagedKey(key) && typeof keys[key] === 'string') localStorage.setItem(key, keys[key]);
    });
    lastSent = '';
    window.location.reload();
  } catch (err) {
    console.error('[پروژه‌یار] بازیابی داده‌ها در صفحه ناموفق بود:', err);
  }
});
