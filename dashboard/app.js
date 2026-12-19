/* ==========================================================================
   پروژه‌یار — داشبورد مدیریت پروژه و فرانشیز (تک‌صفحه‌ای، فارسی، کاملاً آفلاین)
   HTML + CSS + JavaScript خالص؛ بدون سرور، بدون بیلد و بدون کتابخانه خارجی.
   داده‌ها در localStorage مرورگر ذخیره می‌شوند.
   ========================================================================== */
(function () {
  'use strict';

  /* ========================================================================
     ۱) ثابت‌ها و پیکربندی
     ======================================================================== */
  const STORAGE_KEY = 'py-data-v2';
  const THEME_KEY = 'py-theme';
  const APP_VERSION = '2.0.0';
  const DATA_VERSION = 2;

  const PROJECT_STATUSES = [
    { id: 'pending', label: 'در انتظار', badge: 'slate', color: '#64748b' },
    { id: 'active', label: 'در حال انجام', badge: 'blue', color: '#3b82f6' },
    { id: 'done', label: 'تکمیل', badge: 'green', color: '#10b981' },
    { id: 'onhold', label: 'متوقف', badge: 'amber', color: '#f59e0b' },
  ];
  const PROJECT_STATUS_MAP = Object.fromEntries(PROJECT_STATUSES.map((s) => [s.id, s]));
  const PROJECT_STATUS_ORDER = { active: 0, pending: 1, onhold: 2, done: 3 };

  const TASK_STATUSES = [
    { id: 'todo', label: 'انجام‌نشده', badge: 'slate' },
    { id: 'doing', label: 'در حال انجام', badge: 'blue' },
    { id: 'done', label: 'انجام‌شده', badge: 'green' },
  ];
  const TASK_STATUS_MAP = Object.fromEntries(TASK_STATUSES.map((s) => [s.id, s]));

  const PRIORITIES = [
    { id: 'low', label: 'کم', badge: 'slate', color: '#94a3b8' },
    { id: 'medium', label: 'متوسط', badge: 'blue', color: '#3b82f6' },
    { id: 'high', label: 'زیاد', badge: 'amber', color: '#f59e0b' },
    { id: 'urgent', label: 'فوری', badge: 'rose', color: '#ef4444' },
  ];
  const PRIORITY_MAP = Object.fromEntries(PRIORITIES.map((p) => [p.id, p]));
  const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };

  const PALETTE = ['#0d9488', '#4f46e5', '#db2777', '#d97706', '#0284c7', '#7c3aed', '#059669', '#e11d48'];

  const J_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  const WEEKDAYS = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];

  const PAGE_META = {
    dashboard: { title: 'داشبورد', sub: 'نمای کلی پروژه‌ها، فرانشیزها و بودجه' },
    franchises: { title: 'فرانشیزها', sub: 'مدیریت شعبه‌ها و فرانشیزهای تحت پوشش' },
    compare: { title: 'مقایسه شعبه‌ها', sub: 'مقایسه عملکرد و پیشرفت فرانشیزها' },
    projects: { title: 'پروژه‌ها', sub: 'مدیریت پروژه‌ها، بودجه و درصد پیشرفت' },
    tasks: { title: 'وظایف و چک‌لیست', sub: 'پیگیری وظایف پروژه‌ها به‌صورت چک‌لیستی' },
    settings: { title: 'تنظیمات و داده‌ها', sub: 'ظاهر، پشتیبان‌گیری JSON و اطلاعات برنامه' },
  };

  /* ========================================================================
     ۲) آیکون‌ها (SVG درون‌خطی، الهام‌گرفته از Lucide)
     ======================================================================== */
  const ICONS = {
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    folderPlus: '<path d="M12 10v6"/><path d="M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2 2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>',
    compare: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><path d="M11 18H8a2 2 0 0 1-2-2V9"/>',
    tasks: '<rect x="3" y="5" width="6" height="6" rx="1"/><path d="m3 17 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    cloudOff: '<path d="m2 2 20 20"/><path d="M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193"/><path d="M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07"/>',
    menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    edit: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    checkCircle: '<path d="M21.801 10A10 10 0 1 1 17 3.335"/><path d="m9 11 3 3L22 4"/>',
    circle: '<circle cx="12" cy="12" r="10"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 10 16 14"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    mapPin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>',
    activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    smartphone: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
    palette: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
    inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  };

  function icon(name, size = 18, strokeWidth = 2) {
    const body = ICONS[name] || ICONS.circle;
    return `<svg class="icon" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  function hydrateIcons(root = document) {
    root.querySelectorAll('[data-icon]').forEach((el) => {
      if (el.dataset.iconDone === '1') return;
      const name = el.dataset.icon;
      if (!ICONS[name]) return;
      const size = el.dataset.iconSize ? Number(el.dataset.iconSize) : 20;
      el.innerHTML = icon(name, size);
      el.dataset.iconDone = '1';
    });
  }

  /* ========================================================================
     ۳) ابزارهای عمومی
     ======================================================================== */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC_MAP[c]);

  const faDigits = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const enDigits = (s) => String(s).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

  function faNum(n) {
    const num = Number(n) || 0;
    return faDigits(Math.round(num).toLocaleString('en-US').replace(/,/g, '٬'));
  }
  function faDec(n, digits = 1) {
    let s = (Number(n) || 0).toFixed(digits);
    s = s.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1').replace('.', '٫');
    return faDigits(s);
  }
  function money(n) {
    const v = Math.round(Math.max(0, Number(n) || 0));
    const b = Math.floor(v / 1e9);
    const m = Math.round((v % 1e9) / 1e6);
    if (b > 0) return m > 0 ? `${faNum(b)} میلیارد و ${faNum(m)} میلیون تومان` : `${faNum(b)} میلیارد تومان`;
    if (v >= 1e6) return `${faNum(Math.round(v / 1e6))} میلیون تومان`;
    return `${faNum(v)} تومان`;
  }
  function moneyShort(n) {
    const v = Math.max(0, Number(n) || 0);
    if (v >= 1e9) return `${faDec(v / 1e9, 2)} میلیارد`;
    if (v >= 1e6) return `${faNum(Math.round(v / 1e6))} میلیون`;
    return faNum(v);
  }
  function moneyTiny(n) {
    const v = Math.max(0, Number(n) || 0);
    if (v >= 1e9) return `${faDec(v / 1e9, 2)} میلیارد`;
    if (v >= 1e6) return `${faNum(Math.round(v / 1e6))} م.ت`;
    return faNum(v);
  }
  const sum = (arr, key) => arr.reduce((acc, item) => acc + (Number(item[key]) || 0), 0);
  const average = (arr, key) => (arr.length ? arr.reduce((acc, item) => acc + (Number(item[key]) || 0), 0) / arr.length : 0);
  const uid = (prefix) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const pad2 = (n) => String(n).padStart(2, '0');
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  function normalizeFaText(s) {
    return String(s || '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  /* ---------- تاریخ (میلادی + شمسی) ---------- */
  function isoOf(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
  function todayISO() { return isoOf(new Date()); }
  function parseISO(iso) { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d); }
  function addDays(days, base = new Date()) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    d.setDate(d.getDate() + days);
    return isoOf(d);
  }
  function diffDays(fromISO, toISO) {
    return Math.round((parseISO(toISO) - parseISO(fromISO)) / 86400000);
  }
  function validDateStr(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parseISO(s).getTime()); }

  /* ---------- الگوریتم تقویم جلالی (بر پایه jalaali-js) ---------- */
  const J_BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1210, 1635, 2060, 2105, 2191, 2262, 2324, 2394, 2456, 3178];
  const jdiv = (a, b) => ~~(a / b);
  const jmod = (a, b) => a - ~~(a / b) * b;

  function jalCal(jy, withoutLeap) {
    const bl = J_BREAKS.length;
    const gy = jy + 621;
    let leapJ = -14;
    let jp = J_BREAKS[0];
    let jm, jump = 0, leap = -1, leapG, march, n, i;
    if (jy < jp || jy >= J_BREAKS[bl - 1]) throw new Error('سال جلالی نامعتبر است: ' + jy);
    for (i = 1; i < bl; i += 1) {
      jm = J_BREAKS[i];
      jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + jdiv(jump, 33) * 8 + jdiv(jmod(jump, 33), 4);
      jp = jm;
    }
    n = jy - jp;
    leapJ = leapJ + jdiv(n, 33) * 8 + jdiv(jmod(n, 33) + 3, 4);
    if (jmod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    leapG = jdiv(gy, 4) - jdiv((jdiv(gy, 100) + 1) * 3, 4) - 150;
    march = 20 + leapJ - leapG;
    if (!withoutLeap) {
      if (jump - n < 6) n = n - jump + jdiv(jump + 4, 33) * 33;
      leap = jmod(jmod(n + 1, 33) - 1, 4);
      if (leap === -1) leap = 4;
    }
    return { leap, gy, march };
  }
  function g2d(gy, gm, gd) {
    let d = jdiv((gy + jdiv(gm - 8, 6) + 100100) * 1461, 4) + jdiv(153 * jmod(gm + 9, 12) + 2, 5) + gd - 34840408;
    d = d - jdiv(jdiv(gy + 100100 + jdiv(gm - 8, 6), 100) * 3, 4) + 752;
    return d;
  }
  function d2g(jdn) {
    let j = 4 * jdn + 139361631;
    j = j + jdiv(jdiv(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    const i = jdiv(jmod(j, 1461), 4) * 5 + 308;
    const gd = jdiv(jmod(i, 153), 5) + 1;
    const gm = jmod(jdiv(i, 153), 12) + 1;
    const gy = jdiv(j, 1461) - 100100 + jdiv(8 - gm, 6);
    return { gy, gm, gd };
  }
  function d2j(jdn) {
    const gy = d2g(jdn).gy;
    let jy = gy - 621;
    const r = jalCal(jy, false);
    const jdn1f = g2d(gy, 3, r.march);
    let k = jdn - jdn1f;
    let jm, jd;
    if (k >= 0) {
      if (k <= 185) {
        jm = 1 + jdiv(k, 31);
        jd = jmod(k, 31) + 1;
        return { jy, jm, jd };
      }
      k -= 186;
    } else {
      jy -= 1;
      k += 179;
      if (r.leap === 1) k += 1;
    }
    jm = 7 + jdiv(k, 30);
    jd = jmod(k, 30) + 1;
    return { jy, jm, jd };
  }
  function toJalaali(gy, gm, gd) { return d2j(g2d(gy, gm, gd)); }
  function todayJalali() {
    const n = new Date();
    return toJalaali(n.getFullYear(), n.getMonth() + 1, n.getDate());
  }
  function formatJalali(iso, opts = {}) {
    if (!validDateStr(iso)) return '—';
    try {
      const [gy, gm, gd] = iso.split('-').map(Number);
      const j = toJalaali(gy, gm, gd);
      if (opts.short) return `${faNum(j.jd)} ${J_MONTHS[j.jm - 1]}`;
      return `${faNum(j.jd)} ${J_MONTHS[j.jm - 1]} ${faNum(j.jy)}`;
    } catch (e) {
      return '—';
    }
  }
  function relativeTime(isoDateLike) {
    const d = isoDateLike instanceof Date ? isoDateLike : new Date(isoDateLike);
    if (isNaN(d.getTime())) return '';
    const mins = Math.floor((Date.now() - d.getTime()) / 60000);
    if (mins < 1) return 'همین حالا';
    if (mins < 60) return `${faNum(mins)} دقیقه پیش`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${faNum(hours)} ساعت پیش`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${faNum(days)} روز پیش`;
    return formatJalali(isoOf(d));
  }

  /* ========================================================================
     ۴) داده‌های نمونه و مدیریت وضعیت
     ======================================================================== */
  function seedData() {
    const d = (n) => addDays(n);
    const ago = (hours) => new Date(Date.now() - hours * 3600000).toISOString();

    const franchises = [
      { id: 'f1', name: 'فرانشیز مرکزی تهران', code: 'THR-01', city: 'تهران', manager: 'حسین محمدنژاد', phone: '۰۲۱-۸۸۷۷۶۶۵۵', color: '#0d9488', openedAt: d(-920), description: 'دفتر مرکزی و شعبه اصلی برند؛ متولی پروژه‌های استراتژیک و توسعه فناوری.', createdAt: ago(920 * 24) },
      { id: 'f2', name: 'فرانشیز اصفهان', code: 'ISF-02', city: 'اصفهان', manager: 'سارا احمدی', phone: '۰۳۱-۳۶۶۵۵۴۴۳', color: '#4f46e5', openedAt: d(-430), description: 'شعبه فعال در حوزه دیجیتال مارکتینگ و خدمات مشتریان منطقه مرکزی.', createdAt: ago(430 * 24) },
      { id: 'f3', name: 'فرانشیز مشهد', code: 'MHD-03', city: 'مشهد', manager: 'رضا کریمی', phone: '۰۵۱-۳۸۴۴۳۳۲۲', color: '#db2777', openedAt: d(-215), description: 'شعبه در حال گسترش با تمرکز بر عملیات، زیرساخت و آموزش آنلاین.', createdAt: ago(215 * 24) },
      { id: 'f4', name: 'فرانشیز شیراز', code: 'SYZ-04', city: 'شیراز', manager: 'مریم موسوی', phone: '۰۷۱-۳۲۲۱۱۴۴۸', color: '#d97706', openedAt: d(-95), description: 'شعبه تازه‌تأسیس با تمرکز بر توسعه بازار جنوب و پیاده‌سازی CRM فروش.', createdAt: ago(95 * 24) },
    ];

    const projects = [
      { id: 'p1', title: 'راه‌اندازی فروشگاه آنلاین دیجی‌مارکت', franchiseId: 'f1', manager: 'حسین محمدنژاد', startDate: d(-60), endDate: d(25), budget: 850000000, progress: 65, status: 'active', description: 'طراحی و پیاده‌سازی فروشگاه اینترنتی با درگاه پرداخت و پنل فروشندگان.', createdAt: ago(60 * 24) },
      { id: 'p2', title: 'بازطراحی وب‌سایت شرکتی', franchiseId: 'f1', manager: 'مریم موسوی', startDate: d(-30), endDate: d(-3), budget: 320000000, progress: 45, status: 'active', description: 'به‌روزرسانی هویت بصری، معماری محتوا و تجربه کاربری وب‌سایت رسمی.', createdAt: ago(30 * 24) },
      { id: 'p3', title: 'استقرار سیستم انبار هوشمند', franchiseId: 'f1', manager: 'حسین محمدنژاد', startDate: d(-150), endDate: d(-20), budget: 480000000, progress: 100, status: 'done', description: 'پیاده‌سازی سامانه مدیریت انبار و اتصال بارکدخوان‌ها در شعبه مرکزی.', createdAt: ago(150 * 24) },
      { id: 'p4', title: 'نوسازی تجهیزات فروشگاه مرکزی', franchiseId: 'f1', manager: 'رضا کریمی', startDate: d(-90), endDate: d(10), budget: 600000000, progress: 35, status: 'onhold', description: 'تعویض تجهیزات قدیمی صندوق و قفسه‌ها؛ موقتاً به دلیل بررسی بودجه متوقف شده است.', createdAt: ago(90 * 24) },
      { id: 'p5', title: 'اپلیکیشن موبایل سلامت همراه', franchiseId: 'f2', manager: 'سارا احمدی', startDate: d(-40), endDate: d(50), budget: 1200000000, progress: 52, status: 'active', description: 'اپلیکیشن پیگیری سلامت، یادآور دارو و اتصال به پرونده الکترونیک سلامت.', createdAt: ago(40 * 24) },
      { id: 'p6', title: 'کمپین بازاریابی پاییزه', franchiseId: 'f2', manager: 'نگار رضایی', startDate: d(-70), endDate: d(-15), budget: 180000000, progress: 100, status: 'done', description: 'اجرای کمپین چندکاناله در شبکه‌های اجتماعی و گزارش عملکرد کامل.', createdAt: ago(70 * 24) },
      { id: 'p7', title: 'راه‌اندازی باشگاه مشتریان', franchiseId: 'f2', manager: 'سارا احمدی', startDate: d(5), endDate: d(75), budget: 400000000, progress: 0, status: 'pending', description: 'طراحی سطوح باشگاه مشتریان، قوانین امتیازدهی و باشگاه وفاداری.', createdAt: ago(6 * 24) },
      { id: 'p8', title: 'مهاجرت زیرساخت به ابر', franchiseId: 'f3', manager: 'رضا کریمی', startDate: d(-100), endDate: d(-6), budget: 560000000, progress: 40, status: 'onhold', description: 'انتقال سرورها و پایگاه داده به زیرساخت ابری؛ در انتظار تأیید نهایی.', createdAt: ago(100 * 24) },
      { id: 'p9', title: 'پلتفرم آموزش آنلاین دانا', franchiseId: 'f3', manager: 'نگار رضایی', startDate: d(-50), endDate: d(12), budget: 740000000, progress: 78, status: 'active', description: 'پلتفرم برگزاری دوره‌های آنلاین با پنل مدرس و فروش اشتراک.', createdAt: ago(50 * 24) },
      { id: 'p10', title: 'راه‌اندازی خط تولید محصول جدید', franchiseId: 'f3', manager: 'رضا کریمی', startDate: d(-20), endDate: d(35), budget: 950000000, progress: 30, status: 'active', description: 'انتخاب تأمین‌کننده، تدوین برنامه تولید و راه‌اندازی خط تولید محصول جدید.', createdAt: ago(20 * 24) },
      { id: 'p11', title: 'توسعه بازار منطقه جنوب', franchiseId: 'f4', manager: 'مریم موسوی', startDate: d(2), endDate: d(60), budget: 300000000, progress: 0, status: 'pending', description: 'برنامه توسعه فروش و جذب نمایندگی در استان‌های جنوبی کشور.', createdAt: ago(4 * 24) },
      { id: 'p12', title: 'پیاده‌سازی CRM فروش', franchiseId: 'f4', manager: 'مریم موسوی', startDate: d(-25), endDate: d(18), budget: 420000000, progress: 58, status: 'active', description: 'استقرار سامانه مدیریت ارتباط با مشتری و مهاجرت داده‌های فروش.', createdAt: ago(25 * 24) },
      { id: 'p13', title: 'پروژه پایلوت فرانشیز شیراز', franchiseId: 'f4', manager: 'مریم موسوی', startDate: d(-140), endDate: d(-30), budget: 250000000, progress: 100, status: 'done', description: 'اجرای موفق پایلوت راه‌اندازی شعبه و تحویل مستندات به تیم توسعه.', createdAt: ago(140 * 24) },
    ];

    const cl = (rows) => rows.map(([text, done]) => ({ id: uid('c'), text, done: !!done }));
    const T = (id, projectId, title, status, priority, assignee, dueDate, checklist) => ({
      id, projectId, title, status, priority, assignee, dueDate, checklist: cl(checklist), createdAt: ago(200),
    });

    const tasks = [
      T('t1', 'p1', 'طراحی صفحه محصول و سبد خرید', 'doing', 'high', 'سارا احمدی', d(-2), [['چیدمان صفحه محصول', true], ['اتصال به API محصولات', true], ['منطق افزودن به سبد خرید', false], ['تست نمایش در موبایل', false]]),
      T('t2', 'p1', 'اتصال درگاه پرداخت زرین‌پال', 'todo', 'high', 'رضا کریمی', d(4), [['ثبت‌نام و دریافت اطلاعات درگاه', true], ['پیاده‌سازی بازگشت از درگاه', false], ['تست پرداخت ناموفق', false]]),
      T('t3', 'p1', 'معماری و انتخاب تکنولوژی‌ها', 'done', 'medium', 'حسین محمدنژاد', d(-45), [['تدوین سند معماری', true], ['تأیید تیم فنی', true]]),
      T('t4', 'p1', 'تست امنیتی فروشگاه', 'todo', 'high', 'رضا کریمی', d(15), [['اسکن آسیب‌پذیری', false], ['رفع موارد بحرانی', false], ['تهیه گزارش نهایی', false]]),
      T('t5', 'p1', 'بهینه‌سازی سرعت صفحات', 'todo', 'low', 'سارا احمدی', d(10), [['فشرده‌سازی تصاویر', false], ['فعال‌سازی کش مرورگر', false]]),

      T('t6', 'p2', 'تدوین سند استراتژی محتوا', 'doing', 'high', 'نگار رضایی', d(-5), [['مصاحبه با مدیران واحدها', true], ['نگارش سند استراتژی', false]]),
      T('t7', 'p2', 'وایرفریم صفحات اصلی', 'todo', 'high', 'مریم موسوی', d(2), [['وایرفریم صفحه اصلی', false], ['وایرفریم صفحه خدمات', false], ['وایرفریم صفحه تماس', false]]),
      T('t8', 'p2', 'تحلیل سایت فعلی و رقبا', 'done', 'medium', 'مریم موسوی', d(-20), [['تهیه گزارش تحلیل', true], ['ارائه به تیم مدیریت', true]]),

      T('t9', 'p3', 'راه‌اندازی و آموزش کاربران انبار', 'done', 'high', 'حسین محمدنژاد', d(-22), [['آموزش انبارداران', true], ['تحویل مستندات کاربری', true]]),
      T('t10', 'p3', 'اتصال بارکدخوان‌ها', 'done', 'medium', 'رضا کریمی', d(-30), [['نصب و پیکربندی درایور', true], ['تست اسکن بارکد', true]]),

      T('t11', 'p4', 'برآورد هزینه تجهیزات جدید', 'doing', 'medium', 'رضا کریمی', d(5), [['استعلام قیمت از تأمین‌کنندگان', true], ['مقایسه پیشنهادها و انتخاب', false]]),

      T('t12', 'p5', 'طراحی جریان ثبت‌نام و پروفایل', 'done', 'high', 'سارا احمدی', d(-10), [['طراحی وایرفریم', true], ['تست کاربری با ۵ نفر', true]]),
      T('t13', 'p5', 'پیاده‌سازی داشبورد سلامت', 'doing', 'high', 'امیر حسینی', d(8), [['طراحی رابط کاربری', true], ['اتصال به API سلامت', false], ['نمودار فعالیت روزانه', false]]),
      T('t14', 'p5', 'یادآور دارو و نوتیفیکیشن‌ها', 'todo', 'urgent', 'امیر حسینی', d(-1), [['زمان‌بندی نوتیفیکیشن', false], ['تنظیمات یادآور برای کاربر', false], ['تست روی اندروید', false]]),
      T('t15', 'p5', 'تست بتا با کاربران واقعی', 'todo', 'medium', 'نگار رضایی', d(30), [['انتخاب تسترها', false], ['تهیه پرسشنامه بازخورد', false]]),

      T('t16', 'p6', 'اجرای کمپین شبکه‌های اجتماعی', 'done', 'medium', 'نگار رضایی', d(-18), [['تدوین تقویم محتوا', true], ['انتشار ۲۰ پست', true], ['گزارش عملکرد کمپین', true]]),

      T('t17', 'p7', 'تعریف سطوح باشگاه مشتریان', 'todo', 'medium', 'سارا احمدی', d(20), [['طراحی سطوح عضویت', false], ['تدوین قوانین امتیازدهی', false]]),

      T('t18', 'p8', 'راه‌اندازی محیط staging', 'doing', 'urgent', 'امیر حسینی', d(-4), [['ایجاد شبکه خصوصی', true], ['راه‌اندازی سرورهای آزمایشی', true], ['تست اتصال سرویس‌ها', false]]),
      T('t19', 'p8', 'مهاجرت پایگاه داده اصلی', 'todo', 'urgent', 'رضا کریمی', d(6), [['پشتیبان‌گیری کامل', true], ['انتقال داده‌ها', false], ['تست صحت داده‌ها', false]]),

      T('t20', 'p9', 'پیاده‌سازی پنل مدرس', 'done', 'high', 'مریم موسوی', d(-25), [['مدیریت دوره‌ها و فصل‌ها', true], ['گزارش پیشرفت دانشجویان', true]]),
      T('t21', 'p9', 'اتصال درگاه پرداخت و اشتراک', 'doing', 'high', 'سارا احمدی', d(3), [['نهایی‌سازی قرارداد درگاه', true], ['پیاده‌سازی API پرداخت', true], ['تست تسویه حساب', false]]),
      T('t22', 'p9', 'تست پذیرش و رفع باگ‌ها', 'todo', 'medium', 'نگار رضایی', d(9), [['نوشتن سناریوهای تست', false], ['رفع باگ‌های بحرانی', false]]),

      T('t23', 'p10', 'انتخاب تأمین‌کننده مواد اولیه', 'doing', 'high', 'رضا کریمی', d(7), [['استعلام از ۳ تأمین‌کننده', true], ['بازدید از کارخانه', false], ['امضای قرارداد', false]]),
      T('t24', 'p10', 'تدوین برنامه تولید', 'todo', 'medium', 'نگار رضایی', d(20), [['زمان‌بندی شیفت‌های تولید', false], ['برآورد ظرفیت ماهانه', false]]),

      T('t25', 'p12', 'پیاده‌سازی ماژول فروش', 'doing', 'high', 'مریم موسوی', d(5), [['مدیریت سرنخ‌های فروش', true], ['طراحی قیف فروش', false], ['گزارش پیش‌بینی فروش', false]]),
      T('t26', 'p12', 'مهاجرت داده‌های مشتریان', 'todo', 'high', 'مریم موسوی', d(-2), [['پاکسازی داده‌های قدیمی', true], ['انتقال آزمایشی', false], ['انتقال نهایی', false]]),

      T('t27', 'p13', 'تحویل و جمع‌بندی پروژه پایلوت', 'done', 'high', 'مریم موسوی', d(-32), [['تحویل خروجی‌ها به کارفرما', true], ['جلسه جمع‌بندی و مستندسازی', true]]),
    ];

    return { version: DATA_VERSION, franchises, projects, tasks };
  }

  const str = (v, d = '') => (typeof v === 'string' ? v : (v == null ? d : String(v)));
  const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
  const validColor = (c) => (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : PALETTE[0]);

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const src = raw.data && typeof raw.data === 'object' ? raw.data : raw;
    if (!Array.isArray(src.franchises) || !Array.isArray(src.projects) || !Array.isArray(src.tasks)) return null;

    const franchises = src.franchises
      .filter((f) => f && typeof f === 'object' && f.id)
      .map((f, i) => ({
        id: String(f.id),
        name: str(f.name, 'فرانشیز بدون نام').slice(0, 120) || 'فرانشیز بدون نام',
        code: str(f.code, 'BR-' + pad2(i + 1)).slice(0, 30),
        city: str(f.city, '').slice(0, 60),
        manager: str(f.manager, '').slice(0, 100),
        phone: str(f.phone, '').slice(0, 40),
        color: validColor(f.color),
        openedAt: validDateStr(f.openedAt) ? f.openedAt : '',
        description: str(f.description, '').slice(0, 1000),
        createdAt: str(f.createdAt, new Date().toISOString()),
      }));

    const franchiseIds = new Set(franchises.map((f) => f.id));
    const projects = src.projects
      .filter((p) => p && typeof p === 'object' && p.id)
      .map((p) => {
        const fid = franchiseIds.has(p.franchiseId) ? p.franchiseId : (franchises[0] ? franchises[0].id : null);
        if (!fid) return null;
        const progress = clamp(Math.round(Number(p.progress) || 0), 0, 100);
        return {
          id: String(p.id),
          title: str(p.title, 'پروژه بدون عنوان').slice(0, 160) || 'پروژه بدون عنوان',
          franchiseId: fid,
          manager: str(p.manager, '').slice(0, 100),
          startDate: validDateStr(p.startDate) ? p.startDate : '',
          endDate: validDateStr(p.endDate) ? p.endDate : '',
          budget: num(p.budget),
          progress,
          status: PROJECT_STATUS_MAP[p.status] ? p.status : 'pending',
          description: str(p.description, '').slice(0, 1500),
          createdAt: str(p.createdAt, new Date().toISOString()),
        };
      })
      .filter(Boolean);

    const projectIds = new Set(projects.map((p) => p.id));
    const tasks = src.tasks
      .filter((t) => t && typeof t === 'object' && t.id)
      .map((t) => {
        const pid = projectIds.has(t.projectId) ? t.projectId : null;
        if (!pid) return null;
        const checklist = Array.isArray(t.checklist)
          ? t.checklist
              .filter((c) => c && typeof c === 'object' && str(c.text).trim())
              .slice(0, 60)
              .map((c, i) => ({ id: str(c.id, 'c' + i), text: str(c.text).trim().slice(0, 180), done: !!c.done }))
          : [];
        const allDone = checklist.length > 0 && checklist.every((c) => c.done);
        let status = TASK_STATUS_MAP[t.status] ? t.status : 'todo';
        if (allDone) status = 'done';
        else if (status === 'done') status = 'doing';
        return {
          id: String(t.id),
          projectId: pid,
          title: str(t.title, 'وظیفه بدون عنوان').slice(0, 160) || 'وظیفه بدون عنوان',
          status,
          priority: PRIORITY_MAP[t.priority] ? t.priority : 'medium',
          assignee: str(t.assignee, '').slice(0, 100),
          dueDate: validDateStr(t.dueDate) ? t.dueDate : '',
          checklist,
          createdAt: str(t.createdAt, new Date().toISOString()),
        };
      })
      .filter(Boolean);

    return { version: DATA_VERSION, franchises, projects, tasks };
  }

  let storageOk = true;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return seedData();
      const normalized = normalizeState(JSON.parse(raw));
      if (!normalized) throw new Error('ساختار داده نامعتبر است');
      return normalized;
    } catch (err) {
      storageOk = false;
      console.warn('[پروژه‌یار] بازخوانی داده‌ها ناموفق بود؛ داده‌های نمونه بارگذاری شد.', err);
      return seedData();
    }
  }

  let state = loadState();
  const ui = {
    view: null,
    projectFilters: { q: '', franchise: 'all', status: 'all' },
    taskFilters: { q: '', franchise: 'all', project: 'all', status: 'all' },
    installPrompt: null,
    lastSaved: new Date(),
    loadWarning: storageOk ? '' : 'ذخیره‌سازی محلی در دسترس نبود؛ داده‌های نمونه بارگذاری شد.',
  };

  const freshProjectFilters = () => ({ q: '', franchise: 'all', status: 'all' });
  const freshTaskFilters = () => ({ q: '', franchise: 'all', project: 'all', status: 'all' });

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      ui.lastSaved = new Date();
      storageOk = true;
      return true;
    } catch (err) {
      storageOk = false;
      console.warn('[پروژه‌یار] ذخیره‌سازی محلی ناموفق بود.', err);
      toast('ذخیره‌سازی محلی ناموفق بود؛ ممکن است فضای مرورگر پر یا حالت ناشناس فعال باشد.', 'error');
      return false;
    }
  }

  /* ---------- کمک‌تابع‌های داده ---------- */
  const getFranchise = (id) => state.franchises.find((f) => f.id === id) || null;
  const getProject = (id) => state.projects.find((p) => p.id === id) || null;
  const getTask = (id) => state.tasks.find((t) => t.id === id) || null;
  const franchiseProjects = (fid) => state.projects.filter((p) => p.franchiseId === fid);
  const projectTasks = (pid) => state.tasks.filter((t) => t.projectId === pid);
  const projectName = (p) => (p ? p.title : 'بدون پروژه');

  function isDelayed(p) {
    return p.status !== 'done' && !!p.endDate && p.endDate < todayISO();
  }
  function dueState(p) {
    // وضعیت زمانی پروژه: overdue / soon / normal / done / none
    if (p.status === 'done') return { key: 'done', days: 0 };
    if (!p.endDate) return { key: 'none', days: 0 };
    if (p.status === 'pending' && p.startDate && p.startDate > todayISO()) return { key: 'normal', days: diffDays(todayISO(), p.endDate) };
    const days = diffDays(todayISO(), p.endDate);
    if (days < 0) return { key: 'overdue', days: -days };
    if (days <= 7) return { key: 'soon', days };
    return { key: 'normal', days };
  }
  function franchiseStats(f) {
    const list = franchiseProjects(f.id);
    const done = list.filter((p) => p.status === 'done').length;
    const active = list.filter((p) => p.status === 'active').length;
    const delayed = list.filter(isDelayed).length;
    return {
      list,
      count: list.length,
      done,
      active,
      delayed,
      avg: list.length ? Math.round(average(list, 'progress')) : 0,
      budget: sum(list, 'budget'),
    };
  }
  function allPeople() {
    const set = new Set();
    state.franchises.forEach((f) => { if (f.manager) set.add(f.manager); });
    state.projects.forEach((p) => { if (p.manager) set.add(p.manager); });
    state.tasks.forEach((t) => { if (t.assignee) set.add(t.assignee); });
    return Array.from(set);
  }
  function avatar(name, size = '') {
    const n = String(name || '').trim();
    if (!n) return '';
    const parts = n.split(/\s+/);
    const initials = (parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '');
    let h = 0;
    for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
    return `<span class="avatar ${size ? 'avatar-' + size : ''}" style="--av-h:${h % 360}" title="${esc(n)}">${esc(initials)}</span>`;
  }
  function emptyState(iconName, title, text, actionHtml = '') {
    return `<div class="empty"><span class="empty-icon">${icon(iconName, 26)}</span><strong>${esc(title)}</strong><p>${esc(text)}</p>${actionHtml}</div>`;
  }
  function branchChip(f) {
    if (!f) return '<span class="branch-chip"><span class="dot" style="background:#94a3b8"></span>بدون فرانشیز</span>';
    return `<span class="branch-chip" style="--bc:${esc(f.color)}"><span class="dot"></span>${esc(f.name)}</span>`;
  }
  function checklistProgress(t) {
    const total = t.checklist.length;
    const done = t.checklist.filter((c) => c.done).length;
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }
  function projectDuePill(p) {
    const st = dueState(p);
    if (st.key === 'overdue') return `<span class="due-pill is-overdue">${icon('clock', 12)}${faNum(st.days)} روز تأخیر</span>`;
    if (st.key === 'soon') return `<span class="due-pill is-today">${icon('clock', 12)}${st.days === 0 ? 'مهلت امروز' : `${faNum(st.days)} روز مانده`}</span>`;
    if (st.key === 'done') return `<span class="due-pill is-done">${icon('checkCircle', 12)}تکمیل شد</span>`;
    if (st.key === 'none') return '<span class="due-pill">بدون تاریخ پایان</span>';
    return `<span class="due-pill">${icon('calendar', 12)}${formatJalali(p.endDate, { short: true })}</span>`;
  }


  /* ========================================================================
     ۵) مسیریابی و رندر کلی
     ======================================================================== */
  function currentView() {
    const v = (location.hash || '').replace(/^#\/?/, '');
    return RENDERERS[v] ? v : 'dashboard';
  }

  function navigate(view) {
    closeSidebar();
    const target = RENDERERS[view] ? view : 'dashboard';
    const currentHash = (location.hash || '').replace(/^#\/?/, '');
    if (currentView() === target && currentHash === target) {
      if (ui.view !== target) render();
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      location.hash = target;
    }
  }

  function updateBadges() {
    const b1 = document.querySelector('[data-badge="franchises"]');
    const b2 = document.querySelector('[data-badge="projects"]');
    const b3 = document.querySelector('[data-badge="tasks"]');
    if (b1) b1.textContent = faNum(state.franchises.length);
    if (b2) b2.textContent = faNum(state.projects.length);
    if (b3) b3.textContent = faNum(state.tasks.filter((t) => t.status !== 'done').length);
  }

  function render() {
    const viewName = currentView();
    const changed = viewName !== ui.view;
    ui.view = viewName;

    $$('.nav-item').forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.classList.toggle('active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    const meta = PAGE_META[viewName];
    $('#page-title').textContent = meta.title;
    $('#page-subtitle').textContent = meta.sub;

    const theme = currentTheme();
    const themeBtn = $('#theme-btn');
    themeBtn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon', 19);
    themeBtn.setAttribute('aria-label', theme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تاریک');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#0b1526' : '#0d9488');

    const viewEl = $('#view');
    const activeEl = document.activeElement;
    const activeId = activeEl && activeEl.id && activeEl.closest && activeEl.closest('#view') ? activeEl.id : null;
    const keepCaret = activeEl && activeEl.dataset ? activeEl.dataset.input === '1' : false;

    viewEl.classList.toggle('no-anim', !changed);
    viewEl.innerHTML = RENDERERS[viewName]();
    hydrateIcons(viewEl);

    if (activeId) {
      const el = document.getElementById(activeId);
      if (el && el !== document.activeElement && typeof el.focus === 'function') {
        el.focus({ preventScroll: true });
        if (keepCaret && typeof el.setSelectionRange === 'function') {
          try { const n = el.value.length; el.setSelectionRange(n, n); } catch (e) { /* ignore */ }
        }
      }
    }

    updateBadges();
    updateNetChip();
    if (AFTER_RENDER[viewName]) AFTER_RENDER[viewName]();
    if (changed) window.scrollTo(0, 0);
  }

  /* ========================================================================
     ۶) داشبورد
     ======================================================================== */
  function statusDonut(projects) {
    const total = projects.length;
    const r = 70;
    const C = 2 * Math.PI * r;
    let offset = 0;
    const segs = PROJECT_STATUSES.map((s) => {
      const count = projects.filter((p) => p.status === s.id).length;
      const len = total ? (count / total) * C : 0;
      const seg = count
        ? `<circle class="donut-seg" cx="90" cy="90" r="${r}" stroke="${s.color}" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"><title>${s.label}: ${faNum(count)}</title></circle>`
        : '';
      offset += len;
      return seg;
    }).join('');
    const legend = PROJECT_STATUSES.map((s) => {
      const count = projects.filter((p) => p.status === s.id).length;
      const pct = total ? Math.round((count / total) * 100) : 0;
      return `<li><span class="dot" style="background:${s.color}"></span><span class="lbl">${s.label}</span><span class="val">${faNum(count)}</span><span class="pct">${faNum(pct)}٪</span></li>`;
    }).join('');
    return `<div class="donut-layout">
      <div class="donut-wrap">
        <svg viewBox="0 0 180 180" role="img" aria-label="نمودار وضعیت پروژه‌ها">
          <circle class="donut-track" cx="90" cy="90" r="${r}"></circle>${segs}
        </svg>
        <div class="donut-center"><strong>${faNum(total)}</strong><span>پروژه</span></div>
      </div>
      <ul class="donut-legend">${legend}</ul>
    </div>`;
  }

  function branchProgressChart() {
    if (!state.franchises.length) {
      return emptyState('store', 'هنوز فرانشیزی تعریف نشده', 'برای مشاهده نمودار پیشرفت، اولین فرانشیز یا شعبه را ایجاد کنید.', `<button type="button" class="btn btn-primary btn-sm" data-action="new-franchise">${icon('plus', 15)} فرانشیز جدید</button>`);
    }
    if (!state.projects.length) {
      return emptyState('folderPlus', 'هنوز پروژه‌ای ثبت نشده', 'پس از تعریف پروژه برای شعبه‌ها، نمودار پیشرفت هر شعبه اینجا نمایش داده می‌شود.', `<button type="button" class="btn btn-primary btn-sm" data-action="new-project">${icon('plus', 15)} پروژه جدید</button>`);
    }
    const rows = state.franchises.map((f) => {
      const st = franchiseStats(f);
      return `<div class="bb-row">
        <div class="bb-name">
          <span class="dot" style="background:${esc(f.color)}"></span>
          <div><strong>${esc(f.name)}</strong><span>${esc(f.city || f.code)} • ${faNum(st.count)} پروژه${st.delayed ? ` • ${faNum(st.delayed)} دارای تأخیر` : ''}</span></div>
        </div>
        <div class="bb-track" role="img" aria-label="${esc(f.name)}: میانگین پیشرفت ${faNum(st.avg)} درصد"><i style="width:${st.avg}%;--bb:${esc(f.color)}"></i></div>
        <span class="bb-val">${faNum(st.avg)}٪</span>
      </div>`;
    }).join('');
    const overallAvg = Math.round(average(state.projects, 'progress'));
    return `<div class="branch-bars">${rows}</div>
      <div class="branch-bars-foot">${icon('info', 14)} میانگین پیشرفت کل مجموعه: <b style="color:var(--text-2)">${faNum(overallAvg)}٪</b> • بر اساس میانگین ساده درصد پیشرفت پروژه‌های هر شعبه</div>`;
  }

  function renderDashboard() {
    const now = new Date();
    const hour = now.getHours();
    const greeting = hour < 12 ? 'صبح بخیر' : hour < 17 ? 'وقت بخیر' : hour < 20 ? 'عصر بخیر' : 'شب بخیر';
    const jT = todayJalali();
    const todayLabel = `${WEEKDAYS[now.getDay()]} ${faNum(jT.jd)} ${J_MONTHS[jT.jm - 1]} ${faNum(jT.jy)}`;

    const projects = state.projects;
    const total = projects.length;
    const avgProgress = total ? Math.round(average(projects, 'progress')) : 0;
    const totalBudget = sum(projects, 'budget');
    const delayed = projects.filter(isDelayed).sort((a, b) => dueState(b).days - dueState(a).days);
    const active = projects.filter((p) => p.status === 'active');
    const done = projects.filter((p) => p.status === 'done');
    const attention = projects
      .filter((p) => ['overdue', 'soon'].includes(dueState(p).key))
      .sort((a, b) => {
        const ra = dueState(a).key === 'overdue' ? 0 : 1;
        const rb = dueState(b).key === 'overdue' ? 0 : 1;
        if (ra !== rb) return ra - rb;
        return ra === 0 ? dueState(b).days - dueState(a).days : dueState(a).days - dueState(b).days;
      })
      .slice(0, 5);

    const heroLine = total
      ? delayed.length
        ? `${faNum(total)} پروژه در ${faNum(state.franchises.length)} فرانشیز دارید؛ ${faNum(delayed.length)} پروژه از تاریخ پایان گذشته و نیازمند پیگیری است.`
        : `${faNum(total)} پروژه در ${faNum(state.franchises.length)} فرانشیز دارید و همه پروژه‌ها طبق برنامه پیش می‌روند.`
      : 'برای شروع، اولین فرانشیز و پروژه خود را تعریف کنید تا گزارش‌ها به‌صورت خودکار ساخته شوند.';

    const hero = `<section class="hero">
      <div class="hero-content">
        <span class="hero-eyebrow">${icon('calendar', 14)} امروز، ${todayLabel}</span>
        <h2>${greeting}، حسین جان 👋</h2>
        <p>${heroLine}</p>
      </div>
      <div class="hero-actions">
        <button type="button" class="btn btn-light" data-action="new-project">${icon('plus', 17)}<span>پروژه جدید</span></button>
        <button type="button" class="btn btn-glass" data-action="new-franchise">${icon('store', 17)}<span>فرانشیز جدید</span></button>
      </div>
    </section>`;

    const kpis = [
      { label: 'تعداد پروژه‌ها', value: faNum(total), sub: total ? `${faNum(active.length)} در حال انجام • ${faNum(done.length)} تکمیل‌شده` : 'هنوز پروژه‌ای ثبت نشده', iconName: 'folder', tone: 'teal' },
      { label: 'میانگین پیشرفت', value: `${faNum(avgProgress)}٪`, sub: total ? `میانگین ${faNum(total)} پروژه فعال و تکمیل‌شده` : 'در انتظار ثبت اولین پروژه', iconName: 'target', tone: 'indigo' },
      { label: 'مجموع بودجه', value: money(totalBudget), money: true, sub: total ? `میانگین ${moneyShort(totalBudget / total)} تومان برای هر پروژه` : 'بودجه‌ای ثبت نشده است', iconName: 'wallet', tone: 'amber' },
      { label: 'پروژه‌های دارای تأخیر', value: faNum(delayed.length), sub: delayed.length ? 'از تاریخ پایان گذشته‌اند' : 'همه پروژه‌ها طبق برنامه‌اند', iconName: 'alert', tone: 'rose' },
    ];
    const kpiHtml = `<div class="kpi-grid">${kpis.map((k) => `<article class="card kpi tone-${k.tone}">
      <span class="kpi-icon">${icon(k.iconName, 22)}</span>
      <div class="kpi-body">
        <div class="kpi-label">${k.label}</div>
        <div class="kpi-value ${k.money ? 'kpi-money' : ''}">${k.value}</div>
        <div class="kpi-sub">${k.sub}</div>
      </div>
    </article>`).join('')}</div>`;

    const charts = `<div class="charts-grid">
      <section class="card card-pad">
        <div class="card-head">
          <div><h3>نمودار پیشرفت هر شعبه</h3><p>میانگین درصد پیشرفت پروژه‌های هر فرانشیز</p></div>
          <button type="button" class="card-link" data-action="goto" data-view="compare">مقایسه کامل ${icon('chevronLeft', 14)}</button>
        </div>
        ${branchProgressChart()}
      </section>
      <section class="card card-pad">
        <div class="card-head"><div><h3>وضعیت پروژه‌ها</h3><p>توزیع پروژه‌ها بر اساس وضعیت</p></div></div>
        ${total ? statusDonut(projects) : emptyState('folder', 'هنوز پروژه‌ای ندارید', 'با ایجاد اولین پروژه، نمودار وضعیت اینجا نمایش داده می‌شود.')}
      </section>
    </div>`;

    const attentionRows = attention.map((p) => {
      const f = getFranchise(p.franchiseId);
      const st = dueState(p);
      return `<button type="button" class="upcoming-row" data-action="edit-project" data-id="${p.id}" title="ویرایش پروژه">
        <span class="prio-bar" style="--pc:${st.key === 'overdue' ? '#ef4444' : '#f59e0b'}"></span>
        <span class="upcoming-main">
          <strong>${esc(p.title)}</strong>
          <span>${esc(f ? f.name : 'بدون فرانشیز')} • ${esc(p.manager || 'بدون مسئول')} • پیشرفت ${faNum(p.progress)}٪</span>
        </span>
        ${projectDuePill(p)}
      </button>`;
    }).join('');

    const budgetByBranch = state.franchises
      .map((f) => ({ f, budget: sum(franchiseProjects(f.id), 'budget'), count: franchiseProjects(f.id).length }))
      .filter((x) => x.budget > 0)
      .sort((a, b) => b.budget - a.budget);
    const budgetBar = budgetByBranch.map((x) => `<i style="width:${totalBudget ? ((x.budget / totalBudget) * 100).toFixed(2) : 0}%;background:${esc(x.f.color)}" title="${esc(x.f.name)}: ${money(x.budget)}"></i>`).join('');
    const budgetList = budgetByBranch.slice(0, 5).map((x) => {
      const share = totalBudget ? Math.round((x.budget / totalBudget) * 100) : 0;
      return `<li class="budget-item">
        <span class="dot" style="background:${esc(x.f.color)}"></span>
        <span class="name">${esc(x.f.name)}</span>
        <span class="nums"><b>${moneyShort(x.budget)}</b> تومان • ${faNum(x.count)} پروژه</span>
        <span class="badge no-dot b-slate">${faNum(share)}٪</span>
      </li>`;
    }).join('');
    const budgetHtml = totalBudget > 0
      ? `<div class="budget-top">
          <div><div class="lbl">مجموع بودجه پروژه‌ها</div><div class="big">${money(totalBudget)}</div></div>
          <div class="budget-nums">
            <div><span class="lbl">تعداد پروژه</span><b>${faNum(total)}</b></div>
            <div><span class="lbl">میانگین هر پروژه</span><b>${moneyShort(total / total)} تومان</b></div>
          </div>
        </div>
        <div class="budget-bar" role="img" aria-label="نمودار سهم بودجه هر فرانشیز">${budgetBar}</div>
        <ul class="budget-list">${budgetList}</ul>`
      : emptyState('wallet', 'بودجه‌ای ثبت نشده', 'با ایجاد یا ویرایش پروژه‌ها، بودجه آن‌ها را وارد کنید.');

    return `${hero}${kpiHtml}${charts}
      <div class="dash-grid">
        <section class="card card-pad">
          <div class="card-head">
            <div><h3>پروژه‌های نیازمند توجه</h3><p>پروژه‌های دارای تأخیر و پروژه‌هایی که تا ۷ روز دیگر به پایان می‌رسند</p></div>
            ${delayed.length ? `<span class="badge b-rose">${faNum(delayed.length)} دارای تأخیر</span>` : ''}
          </div>
          ${attentionRows || emptyState('checkCircle', 'همه‌چیز طبق برنامه است', 'در حال حاضر هیچ پروژه دارای تأخیر یا نزدیک به مهلت وجود ندارد.')}
        </section>
        <section class="card card-pad">
          <div class="card-head"><div><h3>بودجه به تفکیک فرانشیز</h3><p>سهم هر شعبه از مجموع بودجه پروژه‌ها</p></div></div>
          ${budgetHtml}
        </section>
      </div>`;
  }

  /* ========================================================================
     ۷) فرانشیزها
     ======================================================================== */
  function branchCard(f) {
    const st = franchiseStats(f);
    return `<article class="branch-card" style="--bc:${esc(f.color)};--pc:${esc(f.color)}">
      <div class="branch-top">
        <span class="branch-icon">${icon('store', 22)}</span>
        <div>
          <h3>${esc(f.name)}</h3>
          <div class="branch-code">
            <span>${icon('mapPin', 13)} ${esc(f.city || 'بدون شهر')}</span>
            <span>${esc(f.code || '')}</span>
          </div>
        </div>
        <span class="badge no-dot b-teal">${faNum(st.count)} پروژه</span>
      </div>
      <p class="branch-desc">${esc(f.description || 'بدون توضیحات')}</p>
      <div class="branch-meta">
        <span>${icon('user', 13)} مدیر: ${esc(f.manager || '—')}</span>
        ${f.phone ? `<span>${icon('phone', 13)} ${esc(f.phone)}</span>` : ''}
        ${f.openedAt ? `<span>${icon('calendar', 13)} افتتاح: ${formatJalali(f.openedAt, { short: true })}</span>` : ''}
      </div>
      <div class="branch-stats">
        <div class="branch-stat"><b>${faNum(st.avg)}٪</b><span>میانگین پیشرفت</span></div>
        <div class="branch-stat"><b title="${esc(money(st.budget))}">${moneyTiny(st.budget)}</b><span>مجموع بودجه</span></div>
        <div class="branch-stat"><b>${faNum(st.count)}</b><span>تعداد پروژه</span></div>
        <div class="branch-stat ${st.delayed ? 'is-danger' : ''}"><b>${faNum(st.delayed)}</b><span>دارای تأخیر</span></div>
      </div>
      <div class="project-progress-row"><span>پیشرفت کلی شعبه</span><b>${faNum(st.avg)}٪</b></div>
      <div class="progress lg"><i style="width:${st.avg}%"></i></div>
      <div class="branch-foot">
        <button type="button" class="btn btn-soft btn-sm" data-action="franchise-projects" data-id="${f.id}" title="مشاهده پروژه‌های ${esc(f.name)}">${icon('folder', 15)} مشاهده پروژه‌ها</button>
        <div class="project-actions">
          <button type="button" class="icon-btn sm" data-action="edit-franchise" data-id="${f.id}" title="ویرایش فرانشیز" aria-label="ویرایش ${esc(f.name)}">${icon('edit', 16)}</button>
          <button type="button" class="icon-btn sm danger" data-action="delete-franchise" data-id="${f.id}" title="حذف فرانشیز" aria-label="حذف ${esc(f.name)}">${icon('trash', 16)}</button>
        </div>
      </div>
    </article>`;
  }

  function renderFranchises() {
    const list = state.franchises;
    const withDelay = list.filter((f) => franchiseStats(f).delayed > 0).length;
    return `<div class="section-head">
        <div><h2>${icon('store', 18)} فرانشیزها و شعبه‌ها</h2><p>${faNum(list.length)} فرانشیز • ${faNum(state.projects.length)} پروژه • ${faNum(withDelay)} شعبه دارای پروژه تأخیردار</p></div>
        <button type="button" class="btn btn-primary" data-action="new-franchise">${icon('plus', 17)}<span>فرانشیز جدید</span></button>
      </div>
      ${list.length
        ? `<div class="project-grid">${list.map(branchCard).join('')}</div>`
        : `<div class="card">${emptyState('store', 'هنوز فرانشیزی تعریف نشده است', 'اولین شعبه یا فرانشیز را ایجاد کنید تا بتوانید پروژه‌ها را به آن اختصاص دهید.', `<button type="button" class="btn btn-primary btn-sm" data-action="new-franchise">${icon('plus', 15)} ایجاد فرانشیز</button>`)}</div>`}`;
  }


  /* ========================================================================
     ۸) مقایسه شعبه‌ها
     ======================================================================== */
  function renderCompare() {
    const list = state.franchises.map((f) => ({ f, st: franchiseStats(f) }));
    const head = `<div class="section-head">
      <div><h2>${icon('compare', 18)} مقایسه شعبه‌ها</h2><p>مقایسه میانگین پیشرفت، تعداد پروژه‌ها، بودجه و تأخیر فرانشیزها</p></div>
      <button type="button" class="btn btn-ghost btn-sm" data-action="goto" data-view="franchises">${icon('store', 15)} مدیریت فرانشیزها</button>
    </div>`;
    if (!list.length) {
      return `${head}<div class="card">${emptyState('store', 'فرانشیزی برای مقایسه وجود ندارد', 'ابتدا حداقل یک فرانشیز و چند پروژه برای آن تعریف کنید.', `<button type="button" class="btn btn-primary btn-sm" data-action="new-franchise">${icon('plus', 15)} ایجاد فرانشیز</button>`)}</div>`;
    }

    const ranked = list.slice().sort((a, b) => b.st.avg - a.st.avg || b.st.count - a.st.count);
    const totalBudget = sum(state.projects, 'budget');
    const totalProjects = state.projects.length;
    const overallAvg = totalProjects ? Math.round(average(state.projects, 'progress')) : 0;
    const totalDelayed = state.projects.filter(isDelayed).length;

    const rows = ranked.map(({ f, st }, i) => {
      const chips = PROJECT_STATUSES
        .map((s) => ({ s, c: st.list.filter((p) => p.status === s.id).length }))
        .filter((x) => x.c > 0)
        .map((x) => `<span class="chip">${x.s.label}: ${faNum(x.c)}</span>`)
        .join('') || '<span class="muted">—</span>';
      return `<tr>
        <td><span class="rank ${i === 0 ? 'top1' : i === 1 ? 'top2' : i === 2 ? 'top3' : ''}">${faNum(i + 1)}</span></td>
        <td><span class="cmp-branch"><span class="dot" style="background:${esc(f.color)}"></span><span>${esc(f.name)}<small>${esc(f.city || '')}${f.code ? ' • ' + esc(f.code) : ''}</small></span></span></td>
        <td>${faNum(st.count)}</td>
        <td><div class="cmp-bar"><div class="progress" style="--pc:${esc(f.color)}"><i style="width:${st.avg}%"></i></div><b>${faNum(st.avg)}٪</b></div></td>
        <td title="${esc(money(st.budget))}" class="nowrap">${moneyShort(st.budget)} <span class="muted">تومان</span></td>
        <td>${st.delayed ? `<span class="badge b-rose">${faNum(st.delayed)} پروژه</span>` : '<span class="badge b-green no-dot">بدون تأخیر</span>'}</td>
        <td><div class="cmp-status-chips">${chips}</div></td>
      </tr>`;
    }).join('');

    const table = `<div class="card table-wrap">
      <table class="table compare-table">
        <thead><tr><th>رتبه</th><th>فرانشیز</th><th>تعداد پروژه</th><th>میانگین پیشرفت</th><th>مجموع بودجه</th><th>دارای تأخیر</th><th>ترکیب وضعیت</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td></td><td>مجموع / میانگین کل</td><td>${faNum(totalProjects)}</td><td><div class="cmp-bar"><b style="width:auto">${faNum(overallAvg)}٪</b></div></td><td class="nowrap">${moneyShort(totalBudget)} <span class="muted">تومان</span></td><td>${faNum(totalDelayed)}</td><td></td></tr></tfoot>
      </table>
    </div>`;

    const cols = list.map(({ f, st }) => {
      const shortName = f.name.replace(/^فرانشیز\s*/, '') || f.name;
      return `<div class="cb-col">
        <span class="cb-val">${faNum(st.avg)}٪</span>
        <div class="cb-track" role="img" aria-label="${esc(f.name)}: میانگین پیشرفت ${faNum(st.avg)} درصد"><div class="cb-fill" style="height:${st.avg}%;--cb:${esc(f.color)}"></div></div>
        <span class="cb-label" title="${esc(f.name)}">${esc(shortName)}</span>
      </div>`;
    }).join('');
    const chart = `<section class="card card-pad">
      <div class="card-head"><div><h3>نمودار مقایسه پیشرفت</h3><p>میانگین درصد پیشرفت پروژه‌های هر شعبه</p></div><span class="chip">${icon('target', 13)} میانگین کل ${faNum(overallAvg)}٪</span></div>
      <div class="compare-bars">${cols}</div>
    </section>`;

    const breakdown = list.map(({ f, st }) => {
      const items = st.list.slice().sort((a, b) => PROJECT_STATUS_ORDER[a.status] - PROJECT_STATUS_ORDER[b.status] || (a.endDate || '9999').localeCompare(b.endDate || '9999'));
      return `<article class="card breakdown-card" style="--pc:${esc(f.color)}">
        <div class="breakdown-head">
          <span class="dot" style="background:${esc(f.color)}"></span>
          <strong>${esc(f.name)}</strong>
          <span class="chip">${faNum(st.count)} پروژه</span>
          <span class="chip">${faNum(st.avg)}٪</span>
        </div>
        ${items.length
          ? `<div class="breakdown-list">${items.map((p) => `<div class="breakdown-item">
              <span class="name" title="${esc(p.title)}">${esc(p.title)}</span>
              <span class="badge no-dot b-${PROJECT_STATUS_MAP[p.status].badge}">${PROJECT_STATUS_MAP[p.status].label}</span>
              <div class="progress"><i style="width:${p.progress}%"></i></div>
              <b>${faNum(p.progress)}٪</b>
            </div>`).join('')}</div>`
          : '<div class="muted" style="font-size:12px">هنوز پروژه‌ای برای این شعبه ثبت نشده است.</div>'}
      </article>`;
    }).join('');

    return `${head}
      <div class="compare-stack">${table}${chart}</div>
      <div class="section-head" style="margin-top:4px"><div><h3 style="font-size:14.5px;font-weight:800">جزئیات پروژه‌های هر شعبه</h3></div></div>
      <div class="breakdown-grid">${breakdown}</div>`;
  }

  /* ========================================================================
     ۹) پروژه‌ها
     ======================================================================== */
  function filteredProjects() {
    const f = ui.projectFilters;
    const q = normalizeFaText(f.q);
    return state.projects
      .filter((p) => {
        if (f.franchise !== 'all' && p.franchiseId !== f.franchise) return false;
        if (f.status !== 'all' && p.status !== f.status) return false;
        if (q) {
          const fr = getFranchise(p.franchiseId);
          const hay = normalizeFaText([p.title, p.description, p.manager, fr ? fr.name : '', fr ? fr.city : ''].join(' '));
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => PROJECT_STATUS_ORDER[a.status] - PROJECT_STATUS_ORDER[b.status] || (a.endDate || '9999-12-31').localeCompare(b.endDate || '9999-12-31'));
  }

  function projectCard(p) {
    const f = getFranchise(p.franchiseId);
    const st = PROJECT_STATUS_MAP[p.status] || PROJECT_STATUS_MAP.pending;
    const delayed = isDelayed(p);
    const ts = projectTasks(p.id);
    const clDone = ts.reduce((acc, t) => acc + t.checklist.filter((c) => c.done).length, 0);
    const clTotal = ts.reduce((acc, t) => acc + t.checklist.length, 0);
    const due = dueState(p);
    return `<article class="project-card" style="--pc:${esc(f ? f.color : '#0d9488')}">
      <div class="project-top">
        <span class="project-icon">${icon('folder', 21)}</span>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end">
          ${delayed ? `<span class="badge b-rose">${faNum(due.days)} روز تأخیر</span>` : ''}
          <span class="badge b-${st.badge}">${st.label}</span>
        </div>
      </div>
      <div>
        <h3>${esc(p.title)}</h3>
        <p class="project-desc">${esc(p.description || 'بدون توضیحات')}</p>
      </div>
      <div class="project-meta">
        <span>${icon('store', 14)} ${esc(f ? f.name : 'بدون فرانشیز')}</span>
        <span>${icon('user', 14)} ${esc(p.manager || 'بدون مسئول')}</span>
        <span>${icon('calendar', 14)} ${formatJalali(p.startDate, { short: true })} تا ${formatJalali(p.endDate, { short: true })}</span>
      </div>
      <div class="project-progress-row"><span>درصد پیشرفت</span><b>${faNum(p.progress)}٪</b></div>
      <div class="progress lg"><i style="width:${p.progress}%"></i></div>
      <div class="project-stats">
        <span class="chip">${icon('wallet', 12)} ${moneyShort(p.budget)} تومان</span>
        <span class="chip">${icon('tasks', 12)} ${faNum(ts.length)} وظیفه</span>
        ${clTotal ? `<span class="chip">${icon('check', 12)} ${faNum(clDone)} از ${faNum(clTotal)} مورد چک‌لیست</span>` : ''}
      </div>
      <div class="project-foot">
        <span>${projectDuePill(p)}</span>
        <div class="project-actions">
          <button type="button" class="btn btn-soft btn-sm" data-action="project-tasks" data-id="${p.id}" title="وظایف و چک‌لیست ${esc(p.title)}">${icon('tasks', 15)} وظایف</button>
          <button type="button" class="icon-btn sm" data-action="edit-project" data-id="${p.id}" title="ویرایش پروژه" aria-label="ویرایش ${esc(p.title)}">${icon('edit', 16)}</button>
          <button type="button" class="icon-btn sm danger" data-action="delete-project" data-id="${p.id}" title="حذف پروژه" aria-label="حذف ${esc(p.title)}">${icon('trash', 16)}</button>
        </div>
      </div>
    </article>`;
  }

  function renderProjects() {
    const f = ui.projectFilters;
    const list = filteredProjects();
    const hasFilter = !!(f.q.trim() || f.franchise !== 'all' || f.status !== 'all');
    const franchiseOpts = [{ value: 'all', label: 'همه فرانشیزها' }, ...state.franchises.map((x) => ({ value: x.id, label: x.name }))];
    const statusOpts = [{ value: 'all', label: 'همه وضعیت‌ها' }, ...PROJECT_STATUSES.map((s) => ({ value: s.id, label: s.label }))];
    const options = (items, selected) => items.map((o) => `<option value="${esc(o.value)}" ${o.value === selected ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
    const activeFranchise = f.franchise !== 'all' ? getFranchise(f.franchise) : null;

    return `<div class="section-head">
        <div><h2>${icon('folder', 18)} پروژه‌ها</h2><p>${faNum(state.projects.length)} پروژه • ${faNum(state.projects.filter((p) => p.status === 'active').length)} در حال انجام • ${faNum(state.projects.filter(isDelayed).length)} دارای تأخیر</p></div>
        <button type="button" class="btn btn-primary" data-action="new-project">${icon('plus', 17)}<span>پروژه جدید</span></button>
      </div>
      <div class="card page-toolbar">
        <div class="search-box"><span data-icon="search"></span><input id="project-search" class="input" type="search" placeholder="جستجو در عنوان، مدیر، شعبه…" value="${esc(f.q)}" data-input="1" data-pfilter="q" autocomplete="off" aria-label="جستجوی پروژه‌ها"></div>
        <div class="select-wrap"><span data-icon="store"></span><select class="input" data-pfilter="franchise" aria-label="فیلتر بر اساس فرانشیز">${options(franchiseOpts, f.franchise)}</select></div>
        <div class="select-wrap"><span data-icon="circle"></span><select class="input" data-pfilter="status" aria-label="فیلتر بر اساس وضعیت">${options(statusOpts, f.status)}</select></div>
        ${hasFilter ? `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-project-filters">${icon('x', 14)} پاک کردن فیلترها</button>` : ''}
        ${activeFranchise ? `<span class="results-note" style="margin-inline-start:auto">${branchChip(activeFranchise)}</span>` : ''}
      </div>
      <div class="results-note">نمایش <b>${faNum(list.length)}</b> از <b>${faNum(state.projects.length)}</b> پروژه${hasFilter ? ' (فیلترشده)' : ''}</div>
      ${list.length
        ? `<div class="project-grid">${list.map(projectCard).join('')}</div>`
        : (state.projects.length
            ? `<div class="card">${emptyState('inbox', 'پروژه‌ای با این فیلترها پیدا نشد', 'عبارت جستجو یا فیلتر شعبه و وضعیت را تغییر دهید.', `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-project-filters">${icon('refresh', 15)} پاک کردن فیلترها</button>`)}</div>`
            : `<div class="card">${emptyState('folderPlus', 'هنوز پروژه‌ای تعریف نشده است', 'اولین پروژه را ایجاد کنید، به یک فرانشیز اختصاص دهید و بودجه و درصد پیشرفت آن را مشخص کنید.', `<button type="button" class="btn btn-primary btn-sm" data-action="new-project">${icon('plus', 15)} ایجاد پروژه</button>`)}</div>`)}`;
  }

  /* ========================================================================
     ۱۰) وظایف و چک‌لیست
     ======================================================================== */
  function filteredTasks() {
    const f = ui.taskFilters;
    const q = normalizeFaText(f.q);
    return state.tasks
      .filter((t) => {
        const p = getProject(t.projectId);
        if (!p) return false;
        if (f.project !== 'all' && t.projectId !== f.project) return false;
        if (f.franchise !== 'all' && p.franchiseId !== f.franchise) return false;
        if (f.status !== 'all' && t.status !== f.status) return false;
        if (q) {
          const fr = getFranchise(p.franchiseId);
          const hay = normalizeFaText([t.title, t.assignee, p.title, fr ? fr.name : '', t.checklist.map((c) => c.text).join(' ')].join(' '));
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const da = a.status === 'done' ? 1 : 0;
        const db = b.status === 'done' ? 1 : 0;
        if (da !== db) return da - db;
        return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31') || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      });
  }

  function taskCard(t) {
    const p = getProject(t.projectId);
    const f = p ? getFranchise(p.franchiseId) : null;
    const pr = PRIORITY_MAP[t.priority] || PRIORITY_MAP.medium;
    const ts = TASK_STATUS_MAP[t.status] || TASK_STATUS_MAP.todo;
    const done = t.status === 'done';
    const cp = checklistProgress(t);
    const overdue = !done && t.dueDate && t.dueDate < todayISO();
    const items = t.checklist.map((c) => `<li class="check-item ${c.done ? 'done' : ''}">
        <label class="check-label">
          <input type="checkbox" class="check-input" data-check-toggle="1" data-task="${t.id}" data-item="${c.id}" ${c.done ? 'checked' : ''}>
          <span class="check-text">${esc(c.text)}</span>
        </label>
      </li>`).join('');
    return `<article class="card task-card ${done ? 'is-done' : ''}" style="--pc:${esc(f ? f.color : '#0d9488')}">
      <div class="tc-head">
        <button type="button" class="icon-btn xs task-check tc-check" data-action="toggle-task-done" data-id="${t.id}" aria-pressed="${done}" title="${done ? 'بازگردانی به انجام‌نشده' : 'علامت‌گذاری به‌عنوان انجام‌شده'}" aria-label="${done ? 'بازگردانی به انجام‌نشده' : 'علامت‌گذاری به‌عنوان انجام‌شده'}" style="color:${done ? 'var(--green)' : 'var(--text-3)'}">${icon(done ? 'checkCircle' : 'circle', 20)}</button>
        <div class="tc-main">
          <div class="tc-title-row">
            <h3 class="tc-title">${esc(t.title)}</h3>
            <span class="badge no-dot b-${pr.badge}">${pr.label}</span>
            <span class="badge no-dot b-${ts.badge}">${ts.label}</span>
          </div>
          <div class="tc-meta">
            ${p ? `<span class="proj-chip"><i class="dot" style="background:${esc(f ? f.color : '#94a3b8')}"></i><span>${esc(p.title)}</span></span>` : ''}
            ${f ? branchChip(f) : ''}
            ${t.assignee ? `<span class="assignee-cell">${avatar(t.assignee, 'sm')}${esc(t.assignee)}</span>` : '<span>بدون مسئول</span>'}
            ${t.dueDate ? `<span class="due-pill ${overdue ? 'is-overdue' : ''}">${icon('clock', 12)}${formatJalali(t.dueDate, { short: true })}${overdue ? ` • ${faNum(diffDays(t.dueDate, todayISO()))} روز تأخیر` : ''}</span>` : ''}
          </div>
        </div>
        <div class="tc-actions">
          <span class="chip" title="موارد انجام‌شده از کل چک‌لیست">${faNum(cp.done)} از ${faNum(cp.total)} مورد</span>
          <button type="button" class="icon-btn xs" data-action="edit-task" data-id="${t.id}" title="ویرایش وظیفه" aria-label="ویرایش ${esc(t.title)}">${icon('edit', 16)}</button>
          <button type="button" class="icon-btn xs danger" data-action="delete-task" data-id="${t.id}" title="حذف وظیفه" aria-label="حذف ${esc(t.title)}">${icon('trash', 16)}</button>
        </div>
      </div>
      <div class="tc-progress"><div class="progress"><i style="width:${cp.pct}%"></i></div><b>${faNum(cp.pct)}٪</b></div>
      ${t.checklist.length ? `<ul class="checklist">${items}</ul>` : '<div class="check-empty">هنوز موردی در چک‌لیست این وظیفه ثبت نشده است.</div>'}
      <form class="check-add" data-add-check="${t.id}">
        <input class="input" id="check-add-${t.id}" data-input="1" type="text" name="text" maxlength="160" placeholder="افزودن مورد جدید به چک‌لیست…" autocomplete="off" aria-label="افزودن مورد جدید به چک‌لیست ${esc(t.title)}">
        <button type="submit" class="btn btn-soft btn-sm" title="افزودن مورد">${icon('plus', 15)} افزودن</button>
      </form>
    </article>`;
  }

  function renderTasks() {
    const f = ui.taskFilters;
    const list = filteredTasks();
    const hasFilter = !!(f.q.trim() || f.franchise !== 'all' || f.project !== 'all' || f.status !== 'all');
    const franchiseOpts = [{ value: 'all', label: 'همه فرانشیزها' }, ...state.franchises.map((x) => ({ value: x.id, label: x.name }))];
    const projectOpts = [{ value: 'all', label: 'همه پروژه‌ها' }, ...state.projects.filter((p) => f.franchise === 'all' || p.franchiseId === f.franchise).map((p) => ({ value: p.id, label: p.title }))];
    const statusOpts = [{ value: 'all', label: 'همه وضعیت‌ها' }, ...TASK_STATUSES.map((s) => ({ value: s.id, label: s.label }))];
    const options = (items, selected) => items.map((o) => `<option value="${esc(o.value)}" ${o.value === selected ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
    const totalItems = state.tasks.reduce((acc, t) => acc + t.checklist.length, 0);
    const doneItems = state.tasks.reduce((acc, t) => acc + t.checklist.filter((c) => c.done).length, 0);

    return `<div class="section-head">
        <div><h2>${icon('tasks', 18)} وظایف و چک‌لیست‌ها</h2><p>${faNum(state.tasks.length)} وظیفه • ${faNum(doneItems)} از ${faNum(totalItems)} مورد چک‌لیست انجام شده</p></div>
        <button type="button" class="btn btn-primary" data-action="new-task">${icon('plus', 17)}<span>وظیفه جدید</span></button>
      </div>
      <div class="card page-toolbar">
        <div class="search-box"><span data-icon="search"></span><input id="task-search" class="input" type="search" placeholder="جستجو در وظیفه، چک‌لیست، مسئول…" value="${esc(f.q)}" data-input="1" data-tfilter="q" autocomplete="off" aria-label="جستجوی وظایف"></div>
        <div class="select-wrap"><span data-icon="store"></span><select class="input" data-tfilter="franchise" aria-label="فیلتر بر اساس فرانشیز">${options(franchiseOpts, f.franchise)}</select></div>
        <div class="select-wrap"><span data-icon="folder"></span><select class="input" data-tfilter="project" aria-label="فیلتر بر اساس پروژه">${options(projectOpts, f.project)}</select></div>
        <div class="select-wrap"><span data-icon="circle"></span><select class="input" data-tfilter="status" aria-label="فیلتر بر اساس وضعیت">${options(statusOpts, f.status)}</select></div>
        ${hasFilter ? `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-task-filters">${icon('x', 14)} پاک کردن فیلترها</button>` : ''}
      </div>
      <div class="results-note">نمایش <b>${faNum(list.length)}</b> از <b>${faNum(state.tasks.length)}</b> وظیفه${hasFilter ? ' (فیلترشده)' : ''}</div>
      ${list.length
        ? `<div class="task-cards">${list.map(taskCard).join('')}</div>`
        : (state.tasks.length
            ? `<div class="card">${emptyState('inbox', 'وظیفه‌ای با این فیلترها پیدا نشد', 'عبارت جستجو یا فیلتر شعبه، پروژه و وضعیت را تغییر دهید.', `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-task-filters">${icon('refresh', 15)} پاک کردن فیلترها</button>`)}</div>`
            : `<div class="card">${emptyState('tasks', 'هنوز وظیفه‌ای ثبت نشده است', 'برای هر پروژه وظیفه تعریف کنید و مراحل انجام آن را به‌صورت چک‌لیست بنویسید.', `<button type="button" class="btn btn-primary btn-sm" data-action="new-task">${icon('plus', 15)} ایجاد وظیفه</button>`)}</div>`)}`;
  }


  /* ========================================================================
     ۱۱) تنظیمات و داده‌ها
     ======================================================================== */
  function renderSettings() {
    const theme = currentTheme();
    let dataSize = '۰';
    try { dataSize = faDec(new Blob([JSON.stringify(state)]).size / 1024, 1); } catch (e) { /* ignore */ }
    const online = navigator.onLine !== false;
    const isFile = location.protocol === 'file:';
    let swText = 'در حال آماده‌سازی…';
    if (isFile) swText = 'اجرای مستقیم فایل (بدون نیاز به سرور)';
    else if (!('serviceWorker' in navigator)) swText = 'توسط مرورگر پشتیبانی نمی‌شود';
    else if (navigator.serviceWorker.controller) swText = 'فعال — نسخه آفلاین آماده است';
    else swText = 'ثبت شده؛ پس از اولین بازدید کامل فعال می‌شود';
    const swActive = !isFile && 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;
    const lastSavedText = ui.lastSaved ? relativeTime(ui.lastSaved.toISOString()) : '—';
    const installHint = ui.installPrompt
      ? 'برنامه را مثل یک اپلیکیشن مستقل روی دستگاه نصب کنید.'
      : 'برای نصب، از منوی مرورگر گزینه «Install app» یا «افزودن به صفحه اصلی» را انتخاب کنید. در حالت آفلاین می‌توانید فایل index.html را نیز مستقیم باز کنید.';
    const totalChecklist = state.tasks.reduce((acc, t) => acc + t.checklist.length, 0);

    return `<div class="section-head">
        <div><h2>${icon('settings', 18)} تنظیمات و داده‌ها</h2><p>ظاهر، پشتیبان‌گیری JSON، نصب آفلاین و اطلاعات برنامه</p></div>
      </div>
      <div class="settings-grid">
      <section class="card card-pad settings-card">
        <h3>${icon('palette', 18)} ظاهر داشبورد</h3>
        <p>تم مورد علاقه خود را انتخاب کنید. انتخاب شما روی همین دستگاه ذخیره می‌شود و در بازدیدهای بعدی حفظ می‌شود.</p>
        <div class="theme-options" role="group" aria-label="انتخاب تم">
          <button type="button" class="theme-option ${theme === 'light' ? 'active' : ''}" data-action="set-theme" data-theme="light" aria-pressed="${theme === 'light'}">
            <span class="theme-preview light" aria-hidden="true"><i></i><i></i></span>
            <span>تم روشن</span>
            ${theme === 'light' ? `<span style="margin-inline-start:auto">${icon('checkCircle', 18)}</span>` : ''}
          </button>
          <button type="button" class="theme-option ${theme === 'dark' ? 'active' : ''}" data-action="set-theme" data-theme="dark" aria-pressed="${theme === 'dark'}">
            <span class="theme-preview dark" aria-hidden="true"><i></i><i></i></span>
            <span>تم تاریک</span>
            ${theme === 'dark' ? `<span style="margin-inline-start:auto">${icon('checkCircle', 18)}</span>` : ''}
          </button>
        </div>
      </section>

      <section class="card card-pad settings-card">
        <h3>${icon('database', 18)} داده‌ها و پشتیبان‌گیری</h3>
        <p>تمام فرانشیزها، پروژه‌ها و چک‌لیست‌ها به‌صورت محلی در مرورگر شما (localStorage) نگهداری می‌شوند و هیچ داده‌ای به سرور ارسال نمی‌شود. برای انتقال یا نگهداری نسخه پشتیبان، از خروجی JSON استفاده کنید.</p>
        <div class="data-stats">
          <div class="data-stat"><b>${faNum(state.franchises.length)}</b><span>فرانشیز</span></div>
          <div class="data-stat"><b>${faNum(state.projects.length)}</b><span>پروژه</span></div>
          <div class="data-stat"><b>${faNum(state.tasks.length)}</b><span>وظیفه</span></div>
          <div class="data-stat"><b>${faNum(totalChecklist)}</b><span>مورد چک‌لیست</span></div>
          <div class="data-stat"><b>${dataSize}</b><span>کیلوبایت داده</span></div>
          <div class="data-stat"><b>${faNum(allPeople().length)}</b><span>نفر تیم</span></div>
        </div>
        <div class="settings-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-action="export-data">${icon('download', 16)} خروجی پشتیبان (JSON)</button>
          <label class="btn btn-ghost btn-sm file-btn">${icon('upload', 16)} بازیابی از فایل<input type="file" id="import-file" accept="application/json,.json" aria-label="انتخاب فایل پشتیبان JSON"></label>
          <button type="button" class="btn btn-soft btn-sm" data-action="reset-data">${icon('refresh', 16)} بازنشانی داده‌های نمونه</button>
          <button type="button" class="btn btn-danger-soft btn-sm" data-action="clear-data">${icon('trash', 16)} حذف همه داده‌ها</button>
        </div>
        <p class="muted" style="font-size:11.5px">آخرین ذخیره‌سازی: ${lastSavedText}${storageOk ? '' : ' • ذخیره‌سازی محلی در دسترس نیست'}</p>
      </section>

      <section class="card card-pad settings-card">
        <h3>${icon('smartphone', 18)} نصب و کار آفلاین</h3>
        <p>این برنامه یک وب‌اپ پیشرونده (PWA) است؛ پس از اولین بارگذاری، تمام فایل‌ها (از جمله فونت وزیرمتن) در حافظه نهان مرورگر ذخیره می‌شوند و بدون اینترنت هم اجرا می‌شود.</p>
        <ul class="about-list">
          <li><span>وضعیت اینترنت</span><b class="status-line ${online ? '' : 'off'}"><span class="dot"></span>${online ? 'آنلاین' : 'آفلاین'}</b></li>
          <li><span>سرویس‌ور آفلاین</span><b style="font-weight:600;text-align:left">${esc(swText)}</b></li>
          <li><span>ذخیره‌سازی محلی</span><b>${storageOk ? 'فعال' : 'غیرفعال'}</b></li>
        </ul>
        <div>
          <button type="button" class="btn ${ui.installPrompt ? 'btn-primary' : 'btn-ghost'} btn-sm" data-action="install-app" ${ui.installPrompt ? '' : 'disabled'}>${icon('download', 16)} نصب برنامه روی دستگاه</button>
        </div>
        <p class="muted" style="font-size:11.5px" id="install-hint">${esc(installHint)}</p>
      </section>

      <section class="card card-pad settings-card">
        <h3>${icon('info', 18)} درباره پروژه‌یار</h3>
        <p>داشبورد مدیریت پروژه و فرانشیز، تک‌صفحه‌ای، فارسی و راست‌به‌چپ که بدون هیچ سرور یا کتابخانه خارجی کار می‌کند؛ مناسب استفاده تیمی روی GitHub Pages یا حتی به‌صورت کاملاً آفلاین.</p>
        <ul class="about-list">
          <li><span>نسخه برنامه</span><b>${faDigits(APP_VERSION)}</b></li>
          <li><span>مدیر محصول</span><b>حسین محمدنژاد — مدیر واحد</b></li>
          <li><span>اعضای تیم</span><b>${faNum(allPeople().length)} نفر</b></li>
          <li><span>فناوری‌ها</span><b>HTML • CSS • JavaScript خالص</b></li>
          <li><span>فونت</span><b>وزیرمتن (محلی، بدون CDN)</b></li>
          <li><span>وضعیت سرویس‌ور</span><b>${swActive ? 'فعال' : 'غیرفعال'}</b></li>
          <li><span>مجوز</span><b>MIT</b></li>
        </ul>
      </section>
      </div>`;
  }


  /* ========================================================================
     ۱۲) مودال‌ها
     ======================================================================== */
  let lastFocused = null;
  let modalKeyHandler = null;

  function openModal(html, opts = {}) {
    const root = $('#modal-root');
    if (!root.querySelector('.modal-backdrop')) lastFocused = document.activeElement;
    root.innerHTML = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal ${opts.small ? 'modal-sm' : ''}" role="dialog" aria-modal="true" aria-label="${esc(opts.label || 'پنجره گفتگو')}">${html}</div>
    </div>`;
    document.body.classList.add('modal-open');
    hydrateIcons(root);
    if (opts.onMount) opts.onMount(root);
    const focusTarget = root.querySelector('[autofocus]') || root.querySelector('.modal-body input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), .modal-body select, .modal-body textarea') || root.querySelector('.modal-foot .btn-primary') || root.querySelector('.modal-foot .btn');
    if (focusTarget) {
      try { focusTarget.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }

  function closeModal() {
    const root = $('#modal-root');
    if (!root.innerHTML) return;
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (modalKeyHandler) { document.removeEventListener('keydown', modalKeyHandler, true); modalKeyHandler = null; }
    if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused)) {
      try { lastFocused.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    lastFocused = null;
  }

  function openConfirm({ title, text, confirmLabel = 'تأیید', cancelLabel = 'انصراف', iconName = 'alert', onConfirm }) {
    openModal(`<div class="confirm-body">
        <span class="confirm-icon">${icon(iconName, 26)}</span>
        <h2>${esc(title)}</h2>
        <p>${text}</p>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost push" data-action="close-modal">${esc(cancelLabel)}</button>
          <button type="button" class="btn btn-danger" data-action="confirm-yes">${esc(confirmLabel)}</button>
        </div>
      </div>`, { small: true, label: title, onMount: (root) => {
        const btn = root.querySelector('[data-action="confirm-yes"]');
        if (btn) btn.addEventListener('click', () => { const fn = pendingConfirm; pendingConfirm = null; closeModal(); if (fn) fn(); });
      } });
    pendingConfirm = onConfirm;
  }
  let pendingConfirm = null;

  function modalHead(title, sub) {
    return `<div class="modal-head">
      <div><h2 id="modal-title">${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
      <button type="button" class="icon-btn sm" data-action="close-modal" aria-label="بستن پنجره" title="بستن">${icon('x', 18)}</button>
    </div>`;
  }

  function fieldError(id, msg) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('show', !!msg);
  }
  function markInvalid(input, bad) {
    if (!input) return;
    input.classList.toggle('invalid', !!bad);
    if (bad) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  }

  function refreshDatalist(id, names) {
    const dl = document.getElementById(id);
    if (!dl) return;
    dl.innerHTML = names.map((n) => `<option value="${esc(n)}"></option>`).join('');
  }

  /* ---------------------------------------------------------------- فرانشیز */
  function openFranchiseModal(id) {
    const editing = id ? getFranchise(id) : null;
    const f = editing || {
      name: '', code: '', city: '', manager: '', phone: '', openedAt: todayISO(),
      color: PALETTE[state.franchises.length % PALETTE.length], description: '',
    };
    openModal(`${modalHead(editing ? 'ویرایش فرانشیز' : 'افزودن فرانشیز جدید', editing ? 'اطلاعات این شعبه را به‌روزرسانی کنید.' : 'شعبه یا فرانشیز جدید را تعریف کنید و سپس پروژه‌ها را به آن اختصاص دهید.')}
      <form id="franchise-form" novalidate>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field">
              <label for="ff-name">نام فرانشیز <span class="req">*</span></label>
              <input class="input" id="ff-name" name="name" type="text" maxlength="120" value="${esc(f.name)}" placeholder="مثلاً فرانشیز تبریز" required>
              <span class="field-error" id="ff-name-err"></span>
            </div>
            <div class="field">
              <label for="ff-city">شهر</label>
              <input class="input" id="ff-city" name="city" type="text" maxlength="60" value="${esc(f.city)}" placeholder="مثلاً تبریز">
            </div>
            <div class="field">
              <label for="ff-manager">مدیر شعبه</label>
              <input class="input" id="ff-manager" name="manager" type="text" maxlength="100" value="${esc(f.manager)}" placeholder="نام و نام خانوادگی" list="people-list" autocomplete="off">
            </div>
            <div class="field">
              <label for="ff-phone">تلفن تماس</label>
              <input class="input" id="ff-phone" name="phone" type="text" maxlength="40" value="${esc(f.phone)}" placeholder="۰۲۱-۱۲۳۴۵۶۷۸">
            </div>
            <div class="field">
              <label for="ff-code">کد شعبه</label>
              <input class="input" id="ff-code" name="code" type="text" maxlength="30" value="${esc(f.code)}" placeholder="مثلاً TBZ-05">
            </div>
            <div class="field">
              <label for="ff-opened">تاریخ افتتاح</label>
              <input class="input" id="ff-opened" name="openedAt" type="date" value="${esc(f.openedAt)}" data-jalali-for="ff-opened-hint">
              <span class="jalali-hint" id="ff-opened-hint"></span>
            </div>
            <div class="field full">
              <span class="label">رنگ شاخص شعبه</span>
              <div class="swatches" role="radiogroup" aria-label="رنگ شاخص شعبه">
                ${PALETTE.map((c) => `<input class="swatch-input" type="radio" name="color" id="ff-color-${c.slice(1)}" value="${c}" ${c === f.color ? 'checked' : ''}><label class="swatch" for="ff-color-${c.slice(1)}" style="--sw:${c}" title="${c}"><span class="sr-only">${c}</span></label>`).join('')}
              </div>
            </div>
            <div class="field full">
              <label for="ff-desc">توضیحات</label>
              <textarea class="input" id="ff-desc" name="description" rows="2" maxlength="1000" placeholder="حوزه فعالیت یا توضیح کوتاه درباره این شعبه…">${esc(f.description)}</textarea>
            </div>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost push" data-action="close-modal">انصراف</button>
          <button type="submit" class="btn btn-primary">${icon('check', 16)} ${editing ? 'ذخیره تغییرات' : 'ایجاد فرانشیز'}</button>
        </div>
      </form>`, {
      label: editing ? 'ویرایش فرانشیز' : 'فرانشیز جدید',
      onMount: (root) => {
        refreshDatalist('people-list', allPeople());
        updateJalaliHint(root.querySelector('#ff-opened'));
      },
    });
  }

  function submitFranchiseForm(form) {
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const nameInput = form.querySelector('#ff-name');
    markInvalid(nameInput, !name);
    fieldError('ff-name-err', name ? '' : 'نام فرانشیز را وارد کنید.');
    if (!name) { nameInput.focus(); return; }
    const editId = form.dataset.id || '';
    const colorInput = form.querySelector('input[name="color"]:checked');
    const data = {
      name: name.slice(0, 120),
      code: String(fd.get('code') || '').trim().slice(0, 30) || ('BR-' + pad2(state.franchises.length + 1)),
      city: String(fd.get('city') || '').trim().slice(0, 60),
      manager: String(fd.get('manager') || '').trim().slice(0, 100),
      phone: String(fd.get('phone') || '').trim().slice(0, 40),
      color: validColor(colorInput ? colorInput.value : PALETTE[0]),
      openedAt: validDateStr(String(fd.get('openedAt') || '')) ? String(fd.get('openedAt')) : '',
      description: String(fd.get('description') || '').trim().slice(0, 1000),
    };
    if (editId) {
      const target = getFranchise(editId);
      if (!target) { closeModal(); return; }
      Object.assign(target, data);
      toast(`فرانشیز «${target.name}» به‌روزرسانی شد.`, 'success');
    } else {
      state.franchises.push({ id: uid('f'), ...data, createdAt: new Date().toISOString() });
      toast(`فرانشیز «${data.name}» ایجاد شد.`, 'success');
    }
    save();
    closeModal();
    render();
  }

  /* ---------------------------------------------------------------- پروژه */
  function openProjectModal(id, presetFranchiseId) {
    if (!state.franchises.length) {
      toast('ابتدا یک فرانشیز یا شعبه تعریف کنید.', 'info');
      openFranchiseModal();
      return;
    }
    const editing = id ? getProject(id) : null;
    const p = editing || {
      title: '', franchiseId: (presetFranchiseId && getFranchise(presetFranchiseId)) ? presetFranchiseId : (ui.projectFilters.franchise !== 'all' && getFranchise(ui.projectFilters.franchise) ? ui.projectFilters.franchise : state.franchises[0].id),
      manager: '', startDate: todayISO(), endDate: addDays(30), budget: 0, progress: 0, status: 'pending', description: '',
    };
    const budgetM = p.budget ? Math.round(p.budget / 1e6) : '';
    openModal(`${modalHead(editing ? 'ویرایش پروژه' : 'تعریف پروژه جدید', editing ? 'مشخصات، بودجه و درصد پیشرفت پروژه را به‌روزرسانی کنید.' : 'پروژه را به یک فرانشیز اختصاص دهید و بازه زمانی، بودجه و وضعیت آن را مشخص کنید.')}
      <form id="project-form" novalidate>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field full">
              <label for="pf-title">عنوان پروژه <span class="req">*</span></label>
              <input class="input" id="pf-title" name="title" type="text" maxlength="160" value="${esc(p.title)}" placeholder="مثلاً راه‌اندازی فروشگاه آنلاین" required>
              <span class="field-error" id="pf-title-err"></span>
            </div>
            <div class="field">
              <label for="pf-franchise">فرانشیز / شعبه <span class="req">*</span></label>
              <select class="input" id="pf-franchise" name="franchiseId" required>
                ${state.franchises.map((f) => `<option value="${esc(f.id)}" ${f.id === p.franchiseId ? 'selected' : ''}>${esc(f.name)}${f.city ? ` — ${esc(f.city)}` : ''}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="pf-manager">مسئول پروژه</label>
              <input class="input" id="pf-manager" name="manager" type="text" maxlength="100" value="${esc(p.manager)}" placeholder="نام مسئول پروژه" list="people-list" autocomplete="off">
            </div>
            <div class="field">
              <label for="pf-start">تاریخ شروع</label>
              <input class="input" id="pf-start" name="startDate" type="date" value="${esc(p.startDate)}" data-jalali-for="pf-start-hint">
              <span class="jalali-hint" id="pf-start-hint"></span>
            </div>
            <div class="field">
              <label for="pf-end">تاریخ پایان</label>
              <input class="input" id="pf-end" name="endDate" type="date" value="${esc(p.endDate)}" data-jalali-for="pf-end-hint">
              <span class="jalali-hint" id="pf-end-hint"></span>
              <span class="field-error" id="pf-end-err"></span>
            </div>
            <div class="field">
              <label for="pf-budget">بودجه <span class="hint">(میلیون تومان)</span></label>
              <input class="input" id="pf-budget" name="budget" type="number" min="0" step="1" inputmode="numeric" value="${budgetM}" placeholder="مثلاً 850">
              <span class="field-error" id="pf-budget-err"></span>
            </div>
            <div class="field">
              <label for="pf-status">وضعیت پروژه</label>
              <select class="input" id="pf-status" name="status">
                ${PROJECT_STATUSES.map((s) => `<option value="${s.id}" ${s.id === p.status ? 'selected' : ''}>${s.label}</option>`).join('')}
              </select>
            </div>
            <div class="field full">
              <label for="pf-progress">درصد پیشرفت</label>
              <div class="range-row">
                <input id="pf-progress" name="progress" type="range" min="0" max="100" step="1" value="${clamp(Math.round(Number(p.progress) || 0), 0, 100)}" aria-describedby="pf-progress-num">
                <output class="range-num input" id="pf-progress-num" for="pf-progress">${faNum(p.progress)}٪</output>
              </div>
              <span class="hint">اگر وضعیت را «تکمیل» انتخاب کنید، پیشرفت به‌صورت خودکار ۱۰۰٪ می‌شود.</span>
            </div>
            <div class="field full">
              <label for="pf-desc">توضیحات</label>
              <textarea class="input" id="pf-desc" name="description" rows="2" maxlength="1500" placeholder="هدف پروژه، دامنه کار و نکات مهم…">${esc(p.description)}</textarea>
            </div>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost push" data-action="close-modal">انصراف</button>
          <button type="submit" class="btn btn-primary">${icon('check', 16)} ${editing ? 'ذخیره تغییرات' : 'ایجاد پروژه'}</button>
        </div>
      </form>`, {
      label: editing ? 'ویرایش پروژه' : 'پروژه جدید',
      onMount: (root) => {
        refreshDatalist('people-list', allPeople());
        root.querySelectorAll('input[data-jalali-for]').forEach(updateJalaliHint);
      },
    });
  }

  function submitProjectForm(form) {
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim();
    const titleInput = form.querySelector('#pf-title');
    markInvalid(titleInput, !title);
    fieldError('pf-title-err', title ? '' : 'عنوان پروژه را وارد کنید.');
    if (!title) { titleInput.focus(); return; }
    const franchiseId = String(fd.get('franchiseId') || '');
    if (!getFranchise(franchiseId)) { toast('فرانشیز انتخاب‌شده معتبر نیست.', 'error'); return; }
    const startDate = String(fd.get('startDate') || '');
    const endDate = String(fd.get('endDate') || '');
    const endInput = form.querySelector('#pf-end');
    let dateBad = false;
    if (startDate && endDate && endDate < startDate) {
      dateBad = true;
      markInvalid(endInput, true);
      fieldError('pf-end-err', 'تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.');
    } else {
      markInvalid(endInput, false);
      fieldError('pf-end-err', '');
    }
    const budgetM = Number(enDigits(String(fd.get('budget') || '0')));
    if (!Number.isFinite(budgetM) || budgetM < 0) {
      markInvalid(form.querySelector('#pf-budget'), true);
      fieldError('pf-budget-err', 'بودجه را به‌صورت عدد مثبت وارد کنید.');
      dateBad = true;
    } else {
      markInvalid(form.querySelector('#pf-budget'), false);
      fieldError('pf-budget-err', '');
    }
    if (dateBad) return;
    let status = PROJECT_STATUS_MAP[fd.get('status')] ? String(fd.get('status')) : 'pending';
    let progress = clamp(Math.round(Number(enDigits(String(fd.get('progress') || '0')))) || 0, 0, 100);
    if (status === 'done') progress = 100;
    const data = {
      title: title.slice(0, 160),
      franchiseId,
      manager: String(fd.get('manager') || '').trim().slice(0, 100),
      startDate: validDateStr(startDate) ? startDate : '',
      endDate: validDateStr(endDate) ? endDate : '',
      budget: Math.round(budgetM * 1e6),
      progress,
      status,
      description: String(fd.get('description') || '').trim().slice(0, 1500),
    };
    const editId = form.dataset.id || '';
    if (editId) {
      const target = getProject(editId);
      if (!target) { closeModal(); return; }
      Object.assign(target, data);
      toast(`پروژه «${target.title}» به‌روزرسانی شد.`, 'success');
    } else {
      state.projects.push({ id: uid('p'), ...data, createdAt: new Date().toISOString() });
      toast(`پروژه «${data.title}» ایجاد شد.`, 'success');
    }
    save();
    closeModal();
    render();
  }

  /* ---------------------------------------------------------------- وظیفه و چک‌لیست */
  function clRowHtml(item) {
    return `<div class="cl-row">
      <input class="check-input" type="checkbox" ${item && item.done ? 'checked' : ''} aria-label="انجام شد">
      <input class="input" type="text" maxlength="180" placeholder="شرح مورد چک‌لیست…" value="${esc(item ? item.text : '')}" autocomplete="off">
      <button type="button" class="icon-btn xs danger" data-action="cl-remove" title="حذف مورد" aria-label="حذف مورد">${icon('trash', 15)}</button>
    </div>`;
  }

  function openTaskModal(id, defaults = {}) {
    if (!state.projects.length) {
      toast('برای ثبت وظیفه ابتدا یک پروژه ایجاد کنید.', 'info');
      openProjectModal();
      return;
    }
    const editing = id ? getTask(id) : null;
    const t = editing || {
      title: '', projectId: defaults.projectId && getProject(defaults.projectId) ? defaults.projectId : state.projects[0].id,
      status: 'todo', priority: 'medium', assignee: '', dueDate: defaults.dueDate || '', checklist: [],
    };
    if (defaults.projectId && getProject(defaults.projectId)) t.projectId = defaults.projectId;
    const groups = {};
    state.projects.forEach((p) => { (groups[p.franchiseId] = groups[p.franchiseId] || []).push(p); });
    const projOptions = Object.keys(groups).map((fid) => {
      const f = getFranchise(fid);
      return `<optgroup label="${esc(f ? f.name : 'بدون فرانشیز')}">${groups[fid].map((p) => `<option value="${esc(p.id)}" ${p.id === t.projectId ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}</optgroup>`;
    }).join('');

    openModal(`${modalHead(editing ? 'ویرایش وظیفه' : 'وظیفه جدید', 'مراحل انجام کار را به‌صورت چک‌لیست تعریف کنید؛ با تیک‌زدن همه موارد، وضعیت وظیفه خودکار «انجام‌شده» می‌شود.')}
      <form id="task-form" novalidate>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field full">
              <label for="tf-title">عنوان وظیفه <span class="req">*</span></label>
              <input class="input" id="tf-title" name="title" type="text" maxlength="160" value="${esc(t.title)}" placeholder="مثلاً طراحی صفحه محصول" required>
              <span class="field-error" id="tf-title-err"></span>
            </div>
            <div class="field">
              <label for="tf-project">پروژه <span class="req">*</span></label>
              <select class="input" id="tf-project" name="projectId" required>${projOptions}</select>
            </div>
            <div class="field">
              <label for="tf-assignee">مسئول انجام</label>
              <input class="input" id="tf-assignee" name="assignee" type="text" maxlength="100" value="${esc(t.assignee)}" placeholder="نام مسئول" list="people-list" autocomplete="off">
            </div>
            <div class="field">
              <label for="tf-priority">اولویت</label>
              <select class="input" id="tf-priority" name="priority">
                ${PRIORITIES.map((x) => `<option value="${x.id}" ${x.id === t.priority ? 'selected' : ''}>${x.label}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="tf-status">وضعیت</label>
              <select class="input" id="tf-status" name="status">
                ${TASK_STATUSES.map((s) => `<option value="${s.id}" ${s.id === t.status ? 'selected' : ''}>${s.label}</option>`).join('')}
              </select>
            </div>
            <div class="field full">
              <label for="tf-due">مهلت انجام <span class="hint">(اختیاری)</span></label>
              <input class="input" id="tf-due" name="dueDate" type="date" value="${esc(t.dueDate)}" data-jalali-for="tf-due-hint">
              <span class="jalali-hint" id="tf-due-hint"></span>
            </div>
            <div class="field full">
              <span class="label">چک‌لیست مراحل انجام</span>
              <div class="cl-editor" id="cl-editor">
                ${t.checklist.length ? t.checklist.map(clRowHtml).join('') : clRowHtml(null)}
              </div>
              <span class="cl-empty">موارد را وارد کنید، سپس با دکمه «افزودن مورد» یا کلید Enter مورد بعدی را اضافه کنید. موارد خالی ذخیره نمی‌شوند.</span>
              <button type="button" class="btn btn-soft btn-sm cl-add-btn" data-action="cl-add">${icon('plus', 15)} افزودن مورد</button>
            </div>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost push" data-action="close-modal">انصراف</button>
          <button type="submit" class="btn btn-primary">${icon('check', 16)} ${editing ? 'ذخیره تغییرات' : 'ایجاد وظیفه'}</button>
        </div>
      </form>`, {
      label: editing ? 'ویرایش وظیفه' : 'وظیفه جدید',
      onMount: (root) => {
        root.querySelector('#task-form').dataset.id = editing ? editing.id : '';
        refreshDatalist('people-list', allPeople());
        updateJalaliHint(root.querySelector('#tf-due'));
      },
    });
  }

  function submitTaskForm(form) {
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim();
    const titleInput = form.querySelector('#tf-title');
    markInvalid(titleInput, !title);
    fieldError('tf-title-err', title ? '' : 'عنوان وظیفه را وارد کنید.');
    if (!title) { titleInput.focus(); return; }
    const projectId = String(fd.get('projectId') || '');
    if (!getProject(projectId)) { toast('پروژه انتخاب‌شده معتبر نیست.', 'error'); return; }

    const seen = new Set();
    const checklist = [];
    form.querySelectorAll('#cl-editor .cl-row').forEach((row) => {
      const text = String(row.querySelector('input[type="text"]').value || '').trim().slice(0, 180);
      if (!text) return;
      const cb = row.querySelector('input[type="checkbox"]');
      checklist.push({ id: 'c' + (++clSeq).toString(36) + Date.now().toString(36).slice(-3), text, done: !!(cb && cb.checked) });
    });

    let status = TASK_STATUS_MAP[fd.get('status')] ? String(fd.get('status')) : 'todo';
    const doneCount = checklist.filter((c) => c.done).length;
    if (checklist.length && doneCount === checklist.length) status = 'done';
    else if (status === 'done' && checklist.length) status = doneCount > 0 ? 'doing' : 'todo';
    else if (status === 'todo' && doneCount > 0) status = 'doing';

    const dueDate = String(fd.get('dueDate') || '');
    const data = {
      projectId,
      title: title.slice(0, 160),
      status,
      priority: PRIORITY_MAP[fd.get('priority')] ? String(fd.get('priority')) : 'medium',
      assignee: String(fd.get('assignee') || '').trim().slice(0, 100),
      dueDate: validDateStr(dueDate) ? dueDate : '',
      checklist,
    };
    const editId = form.dataset.id || '';
    if (editId) {
      const target = getTask(editId);
      if (!target) { closeModal(); return; }
      Object.assign(target, data);
      toast(`وظیفه «${target.title}» به‌روزرسانی شد.`, 'success');
    } else {
      const t = { id: uid('t'), ...data, createdAt: new Date().toISOString() };
      state.tasks.push(t);
      const f = ui.taskFilters;
      const visible = (f.project === 'all' || f.project === projectId) && (f.franchise === 'all' || (getProject(projectId).franchiseId === f.franchise)) && (f.status === 'all' || f.status === t.status) && !f.q.trim();
      if (!visible) ui.taskFilters = freshTaskFilters();
      toast(`وظیفه «${t.title}» ایجاد شد.`, 'success');
    }
    save();
    closeModal();
    render();
  }
  let clSeq = 0;

  function updateJalaliHint(input) {
    if (!input) return;
    const hint = document.getElementById(input.dataset.jalaliFor);
    if (!hint) return;
    hint.textContent = validDateStr(input.value) ? `معادل شمسی: ${formatJalali(input.value)}` : (input.value ? '' : 'تاریخی انتخاب نشده است');
  }

  /* ---------------------------------------------------------------- حذف‌ها */
  function askDeleteFranchise(id) {
    const f = getFranchise(id);
    if (!f) return;
    const count = franchiseProjects(id).length;
    openConfirm({
      title: `حذف فرانشیز «${f.name}»؟`,
      text: count
        ? `این فرانشیز دارای <b>${faNum(count)} پروژه</b> و وظایف مربوط به آن‌ها است. با حذف فرانشیز، همه پروژه‌ها و وظایف این شعبه نیز حذف می‌شوند. این عمل قابل بازگشت نیست.`
        : 'با حذف این فرانشیز، اطلاعات آن برای همیشه پاک می‌شود. این عمل قابل بازگشت نیست.',
      confirmLabel: 'حذف فرانشیز',
      iconName: 'trash',
      onConfirm: () => {
        const pids = new Set(franchiseProjects(id).map((p) => p.id));
        state.projects = state.projects.filter((p) => !pids.has(p.id));
        state.tasks = state.tasks.filter((t) => !pids.has(t.projectId));
        state.franchises = state.franchises.filter((x) => x.id !== id);
        if (ui.projectFilters.franchise === id) ui.projectFilters.franchise = 'all';
        if (ui.taskFilters.franchise === id) ui.taskFilters.franchise = 'all';
        if (ui.taskFilters.project && pids.has(ui.taskFilters.project)) ui.taskFilters.project = 'all';
        save();
        toast(`فرانشیز «${f.name}» حذف شد.`, 'success');
        render();
      },
    });
  }

  function askDeleteProject(id) {
    const p = getProject(id);
    if (!p) return;
    const count = projectTasks(id).length;
    openConfirm({
      title: `حذف پروژه «${p.title}»؟`,
      text: count
        ? `این پروژه <b>${faNum(count)} وظیفه</b> دارد که همراه آن حذف می‌شوند. این عمل قابل بازگشت نیست.`
        : 'با حذف این پروژه، اطلاعات آن برای همیشه پاک می‌شود. این عمل قابل بازگشت نیست.',
      confirmLabel: 'حذف پروژه',
      iconName: 'trash',
      onConfirm: () => {
        state.projects = state.projects.filter((x) => x.id !== id);
        state.tasks = state.tasks.filter((t) => t.projectId !== id);
        if (ui.taskFilters.project === id) ui.taskFilters.project = 'all';
        save();
        toast(`پروژه «${p.title}» حذف شد.`, 'success');
        render();
      },
    });
  }

  function askDeleteTask(id) {
    const t = getTask(id);
    if (!t) return;
    openConfirm({
      title: 'حذف این وظیفه؟',
      text: `وظیفه «<b>${esc(t.title)}</b>» و ${faNum(t.checklist.length)} مورد چک‌لیست آن حذف می‌شوند. این عمل قابل بازگشت نیست.`,
      confirmLabel: 'حذف وظیفه',
      iconName: 'trash',
      onConfirm: () => {
        state.tasks = state.tasks.filter((x) => x.id !== id);
        save();
        toast('وظیفه حذف شد.', 'success');
        render();
      },
    });
  }


  /* ========================================================================
     ۱۳) تم، اعلان‌ها، نوار کناری و شبکه
     ======================================================================== */
  function currentTheme() {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
    return 'light';
  }
  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', t === 'dark' ? '#0b1526' : '#0d9488');
  }
  function setTheme(theme, announce) {
    const t = theme === 'dark' ? 'dark' : 'light';
    applyTheme(t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* ignore */ }
    if (ui.view) render();
    if (announce) toast(t === 'dark' ? 'تم تاریک فعال شد.' : 'تم روشن فعال شد.', 'info');
  }

  function toast(message, type = 'info') {
    const root = $('#toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const ic = type === 'success' ? 'checkCircle' : type === 'error' ? 'alert' : 'info';
    el.innerHTML = `<span class="t-icon">${icon(ic, 18)}</span><span>${esc(message)}</span>`;
    root.appendChild(el);
    while (root.children.length > 4) root.removeChild(root.firstElementChild);
    setTimeout(() => {
      el.classList.add('leaving');
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 240);
    }, 3200);
  }

  function openSidebar() {
    const sb = $('#sidebar'); const bd = $('#sidebar-backdrop');
    if (sb) sb.classList.add('open');
    if (bd) bd.classList.add('show');
  }
  function closeSidebar() {
    const sb = $('#sidebar'); const bd = $('#sidebar-backdrop');
    if (sb) sb.classList.remove('open');
    if (bd) bd.classList.remove('show');
  }
  function toggleSidebar() {
    const sb = $('#sidebar');
    if (sb && sb.classList.contains('open')) closeSidebar(); else openSidebar();
  }

  function updateNetChip() {
    const chip = $('#net-chip');
    if (!chip) return;
    const online = navigator.onLine !== false;
    chip.textContent = online ? 'آنلاین' : 'آفلاین';
    chip.classList.toggle('offline', !online);
    chip.title = online ? 'اتصال اینترنت برقرار است (برنامه بدون اینترنت هم کار می‌کند)' : 'آفلاین هستید؛ داده‌ها محلی ذخیره می‌شوند و برنامه کار می‌کند';
  }

  /* ========================================================================
     ۱۴) پشتیبان‌گیری JSON
     ======================================================================== */
  function exportData() {
    try {
      const payload = {
        app: 'projectyar',
        version: DATA_VERSION,
        exportedAt: new Date().toISOString(),
        data: state,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `projectyar-backup-${todayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast('فایل پشتیبان JSON دانلود شد.', 'success');
    } catch (err) {
      console.error(err);
      toast('تهیه خروجی ناموفق بود.', 'error');
    }
  }

  function importDataFromText(text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch (e) { toast('فایل انتخاب‌شده JSON معتبر نیست.', 'error'); return; }
    const normalized = normalizeState(parsed);
    if (!normalized) { toast('ساختار فایل پشتیبان با این برنامه سازگار نیست.', 'error'); return; }
    const nf = normalized.franchises.length;
    const np = normalized.projects.length;
    const nt = normalized.tasks.length;
    openConfirm({
      title: 'بازیابی داده‌ها از فایل پشتیبان',
      text: `فایل شامل <b>${faNum(nf)} فرانشیز</b>، <b>${faNum(np)} پروژه</b> و <b>${faNum(nt)} وظیفه</b> است. با تأیید، داده‌های فعلی جایگزین می‌شوند.`,
      confirmLabel: 'بازیابی داده‌ها',
      iconName: 'upload',
      onConfirm: () => {
        state = normalized;
        ui.projectFilters = freshProjectFilters();
        ui.taskFilters = freshTaskFilters();
        save();
        toast('داده‌ها با موفقیت بازیابی شدند.', 'success');
        render();
      },
    });
  }

  function askResetData() {
    openConfirm({
      title: 'بازنشانی به داده‌های نمونه؟',
      text: 'همه تغییرات فعلی شما پاک و داده‌های نمونه اولیه (۴ فرانشیز، ۱۳ پروژه و ۲۷ وظیفه) جایگزین می‌شود. برای نگه‌داشتن نسخه فعلی، ابتدا خروجی JSON بگیرید.',
      confirmLabel: 'بازنشانی داده‌ها',
      iconName: 'refresh',
      onConfirm: () => {
        state = seedData();
        ui.projectFilters = freshProjectFilters();
        ui.taskFilters = freshTaskFilters();
        save();
        toast('داده‌های نمونه بازنشانی شد.', 'success');
        render();
      },
    });
  }

  function askClearData() {
    openConfirm({
      title: 'حذف همه داده‌ها؟',
      text: 'همه فرانشیزها، پروژه‌ها و وظایف حذف می‌شوند و فهرست خالی می‌شود. این عمل قابل بازگشت نیست؛ در صورت نیاز ابتدا خروجی پشتیبان بگیرید.',
      confirmLabel: 'حذف همه داده‌ها',
      iconName: 'trash',
      onConfirm: () => {
        state = { version: DATA_VERSION, franchises: [], projects: [], tasks: [] };
        ui.projectFilters = freshProjectFilters();
        ui.taskFilters = freshTaskFilters();
        save();
        toast('همه داده‌ها حذف شدند.', 'success');
        render();
      },
    });
  }

  /* ========================================================================
     ۱۵) عملیات (اکشن‌ها)
     ======================================================================== */
  function clearTaskFilters() {
    ui.taskFilters = freshTaskFilters();
    render();
    const s = $('#task-search'); if (s) s.focus({ preventScroll: true });
  }
  function clearProjectFilters() {
    ui.projectFilters = freshProjectFilters();
    render();
    const s = $('#project-search'); if (s) s.focus({ preventScroll: true });
  }

  function toggleTaskDone(id) {
    const t = getTask(id);
    if (!t) return;
    if (t.status === 'done') {
      t.checklist.forEach((c) => { c.done = false; });
      t.status = 'todo';
      toast(`وظیفه «${t.title}» به انجام‌نشده برگشت.`, 'info');
    } else {
      t.checklist.forEach((c) => { c.done = true; });
      t.status = 'done';
      toast(`وظیفه «${t.title}» انجام شد. 🎉`, 'success');
    }
    save();
    render();
  }

  const ACTIONS = {
    'close-modal': () => closeModal(),
    'toggle-sidebar': () => toggleSidebar(),
    'close-sidebar': () => closeSidebar(),
    'toggle-theme': () => setTheme(currentTheme() === 'dark' ? 'light' : 'dark', true),
    'set-theme': (el) => setTheme(el.dataset.theme, false),
    goto: (el) => navigate(el.dataset.view),
    'new-franchise': () => openFranchiseModal(),
    'edit-franchise': (el) => openFranchiseModal(el.dataset.id),
    'delete-franchise': (el) => askDeleteFranchise(el.dataset.id),
    'franchise-projects': (el) => {
      const f = getFranchise(el.dataset.id);
      ui.projectFilters = { ...freshProjectFilters(), franchise: el.dataset.id };
      navigate('projects');
      if (f) toast(`پروژه‌های «${f.name}» نمایش داده می‌شود.`, 'info');
    },
    'new-project': (el) => openProjectModal(null, el.dataset.franchise || null),
    'edit-project': (el) => openProjectModal(el.dataset.id),
    'delete-project': (el) => askDeleteProject(el.dataset.id),
    'project-tasks': (el) => {
      const p = getProject(el.dataset.id);
      if (!p) return;
      ui.taskFilters = { ...freshTaskFilters(), project: p.id };
      navigate('tasks');
    },
    'new-task': (el) => openTaskModal(null, { projectId: el.dataset.project || (ui.taskFilters.project !== 'all' ? ui.taskFilters.project : null), dueDate: el.dataset.due || '' }),
    'edit-task': (el) => openTaskModal(el.dataset.id),
    'delete-task': (el) => askDeleteTask(el.dataset.id),
    'toggle-task-done': (el) => toggleTaskDone(el.dataset.id),
    'clear-task-filters': () => clearTaskFilters(),
    'clear-project-filters': () => clearProjectFilters(),
    'cl-add': () => {
      const editor = $('#cl-editor');
      if (!editor) return;
      editor.insertAdjacentHTML('beforeend', clRowHtml(null));
      const rows = editor.querySelectorAll('.cl-row');
      const last = rows[rows.length - 1];
      if (last) last.querySelector('input[type="text"]').focus();
    },
    'cl-remove': (el) => {
      const editor = $('#cl-editor');
      const row = el.closest('.cl-row');
      if (!editor || !row) return;
      if (editor.querySelectorAll('.cl-row').length <= 1) {
        row.querySelector('input[type="text"]').value = '';
        row.querySelector('input[type="checkbox"]').checked = false;
        return;
      }
      row.remove();
    },
    'export-data': () => exportData(),
    'reset-data': () => askResetData(),
    'clear-data': () => askClearData(),
    'install-app': async () => {
      const evt = ui.installPrompt;
      if (!evt) return;
      try {
        evt.prompt();
        const choice = await evt.userChoice;
        if (choice && choice.outcome === 'accepted') toast('برنامه روی دستگاه نصب شد.', 'success');
        else toast('نصب برنامه لغو شد.', 'info');
      } catch (e) { toast('نصب برنامه در این مرورگر ممکن نشد.', 'error'); }
      ui.installPrompt = null;
      if (ui.view === 'settings') render();
    },
  };

  /* ========================================================================
     ۱۶) رویدادها
     ======================================================================== */
  let searchTimer = null;
  function scheduleSearchRender() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const el = document.activeElement;
      const caret = el && el.dataset && el.dataset.input === '1' && typeof el.selectionStart === 'number' ? el.selectionStart : null;
      render();
      if (caret !== null) {
        const n = document.getElementById(el.id);
        if (n && typeof n.setSelectionRange === 'function') { try { n.setSelectionRange(caret, caret); } catch (e) { /* ignore */ } }
      }
    }, 160);
  }

  function onDocumentClick(event) {
    const skip = event.target.closest('.skip-link');
    if (skip) {
      event.preventDefault();
      const v = $('#view'); if (v) v.focus();
      return;
    }

    // بستن مودال با کلیک روی پس‌زمینه
    if (event.target.matches && event.target.matches('[data-modal-backdrop]')) { closeModal(); return; }

    const navBtn = event.target.closest('.nav-item[data-view]');
    if (navBtn) { event.preventDefault(); navigate(navBtn.dataset.view); return; }

    const actionEl = event.target.closest('[data-action]');
    if (actionEl) {
      const action = actionEl.dataset.action;
      if (ACTIONS[action]) {
        event.preventDefault();
        ACTIONS[action](actionEl);
      }
      return;
    }

    // کلیک روی کارت وظیفه در جایی غیر از دکمه‌ها → ویرایش
    const card = event.target.closest('.task-card');
    if (card && !event.target.closest('button, a, input, select, textarea, label, form')) {
      const editBtn = card.querySelector('[data-action="edit-task"]');
      if (editBtn) openTaskModal(editBtn.dataset.id);
    }
  }

  function onDocumentChange(event) {
    const el = event.target;
    if (el.matches && el.matches('#import-file')) {
      const file = el.files && el.files[0];
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) { toast('حجم فایل پشتیبان بیش از حد مجاز (۸ مگابایت) است.', 'error'); el.value = ''; return; }
      const reader = new FileReader();
      reader.onload = () => { importDataFromText(String(reader.result || '')); el.value = ''; };
      reader.onerror = () => { toast('خواندن فایل ناموفق بود.', 'error'); el.value = ''; };
      reader.readAsText(file, 'utf-8');
      return;
    }
    if (el.matches && el.matches('[data-jalali-for]')) { updateJalaliHint(el); return; }
    if (el.matches && el.matches('[data-pfilter]')) { ui.projectFilters[el.dataset.pfilter] = el.value; render(); return; }
    if (el.matches && el.matches('[data-tfilter]')) {
      const key = el.dataset.tfilter;
      ui.taskFilters[key] = el.value;
      if (key === 'franchise' && ui.taskFilters.project !== 'all') {
        const p = getProject(ui.taskFilters.project);
        if (!p || (el.value !== 'all' && p.franchiseId !== el.value)) ui.taskFilters.project = 'all';
      }
      render();
      return;
    }
    if (el.matches && el.matches('#pf-status')) {
      const form = el.closest('form');
      const range = form && form.querySelector('#pf-progress');
      const out = form && form.querySelector('#pf-progress-num');
      if (el.value === 'done' && range) {
        range.value = 100;
        if (out) out.textContent = `${faNum(100)}٪`;
      }
      return;
    }
    if (el.matches && el.matches('[data-check-toggle]')) {
      const t = getTask(el.dataset.task);
      if (!t) return;
      const item = t.checklist.find((c) => c.id === el.dataset.item);
      if (!item) return;
      item.done = !!el.checked;
      const doneCount = t.checklist.filter((c) => c.done).length;
      const total = t.checklist.length;
      if (total && doneCount === total) {
        if (t.status !== 'done') { t.status = 'done'; toast(`همه موارد «${t.title}» انجام شد. 🎉`, 'success'); }
      } else if (t.status === 'done') {
        t.status = doneCount > 0 ? 'doing' : 'todo';
      } else if (doneCount > 0 && t.status === 'todo') {
        t.status = 'doing';
      } else if (doneCount === 0 && t.status === 'doing') {
        t.status = 'todo';
      }
      save();
      render();
    }
  }

  function onDocumentInput(event) {
    const el = event.target;
    if (!el.matches) return;
    if (el.id === 'pf-progress') {
      const out = el.closest('form') && el.closest('form').querySelector('#pf-progress-num');
      if (out) out.textContent = `${faNum(el.value)}٪`;
      return;
    }
    if (el.matches('[data-pfilter="q"]')) {
      const pos = el.selectionStart;
      ui.projectFilters.q = el.value;
      scheduleSearchRender();
      void pos;
      return;
    }
    if (el.matches('[data-tfilter="q"]')) {
      ui.taskFilters.q = el.value;
      scheduleSearchRender();
      return;
    }
  }

  function onDocumentSubmit(event) {
    const form = event.target;
    if (!form || form.tagName !== 'FORM') return;
    if (form.id === 'global-search') {
      event.preventDefault();
      const input = $('#global-search-input');
      const q = String(input ? input.value : '').trim();
      if (!q) { toast('عبارتی برای جستجو وارد کنید.', 'info'); return; }
      ui.projectFilters = { ...freshProjectFilters(), q };
      if (input) input.value = '';
      navigate('projects');
      return;
    }
    if (form.id === 'franchise-form') { event.preventDefault(); submitFranchiseForm(form); return; }
    if (form.id === 'project-form') { event.preventDefault(); submitProjectForm(form); return; }
    if (form.id === 'task-form') { event.preventDefault(); submitTaskForm(form); return; }
    if (form.matches('[data-add-check]')) {
      event.preventDefault();
      const taskId = form.dataset.addCheck;
      const t = getTask(taskId);
      const input = form.querySelector('input[name="text"]');
      const text = String(input ? input.value : '').trim();
      if (!t) return;
      if (!text) { if (input) input.focus(); return; }
      t.checklist.push({ id: 'c' + (++clSeq).toString(36) + Date.now().toString(36).slice(-3), text: text.slice(0, 180), done: false });
      if (t.status === 'done') t.status = 'doing';
      save();
      render();
      const again = document.getElementById('check-add-' + taskId);
      if (again) again.focus();
    }
  }

  function onDocumentKeydown(event) {
    const root = $('#modal-root');
    const modalOpen = !!(root && root.querySelector('.modal-backdrop'));
    if (modalOpen) {
      if (event.key === 'Escape') { event.preventDefault(); closeModal(); return; }
      if (event.key === 'Tab') {
        const modal = root.querySelector('.modal');
        const focusables = Array.from(modal.querySelectorAll('button:not([disabled]), [href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
          .filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
      if (event.key === 'Enter' && event.target && event.target.matches && event.target.matches('#cl-editor input[type="text"]')) {
        event.preventDefault();
        const editor = event.target.closest('#cl-editor');
        const rows = Array.from(editor.querySelectorAll('.cl-row'));
        const idx = rows.indexOf(event.target.closest('.cl-row'));
        const next = rows[idx + 1];
        if (next) next.querySelector('input[type="text"]').focus();
        else ACTIONS['cl-add']();
      }
      return;
    }
  }

  function bindEvents() {
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('change', onDocumentChange);
    document.addEventListener('input', onDocumentInput);
    document.addEventListener('submit', onDocumentSubmit);
    document.addEventListener('keydown', onDocumentKeydown);
    window.addEventListener('hashchange', render);
    window.addEventListener('online', () => { updateNetChip(); toast('اتصال اینترنت برقرار شد.', 'info'); if (ui.view === 'settings') render(); });
    window.addEventListener('offline', () => { updateNetChip(); toast('اینترنت قطع شد؛ برنامه به‌صورت آفلاین کار می‌کند.', 'info'); if (ui.view === 'settings') render(); });
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      ui.installPrompt = e;
      if (ui.view === 'settings') render();
    });
    window.addEventListener('appinstalled', () => {
      ui.installPrompt = null;
      toast('پروژه‌یار روی دستگاه نصب شد. 🎉', 'success');
      if (ui.view === 'settings') render();
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        reg.addEventListener('updatefound', () => {
          const sw = reg.installing;
          if (!sw) return;
          sw.addEventListener('statechange', () => {
            if (sw.state === 'installed' && navigator.serviceWorker.controller) {
              toast('نسخه جدید برنامه آماده است؛ صفحه را یک‌بار تازه‌سازی کنید.', 'info');
            }
          });
        });
      }).catch((err) => console.warn('[پروژه‌یار] ثبت سرویس‌ور ناموفق بود:', err));
    });
  }

  /* ========================================================================
     ۱۷) راه‌اندازی
     ======================================================================== */
  const RENDERERS = {
    dashboard: renderDashboard,
    franchises: renderFranchises,
    compare: renderCompare,
    projects: renderProjects,
    tasks: renderTasks,
    settings: renderSettings,
  };
  const AFTER_RENDER = {};

  function init() {
    hydrateIcons(document);
    bindEvents();
    applyTheme(currentTheme());
    render();
    registerServiceWorker();
    if (ui.loadWarning) toast(ui.loadWarning, 'error');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
