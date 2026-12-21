/* ==========================================================================
   پروژه‌یار — داشبورد مدیریت پروژه‌ی احداث (تک‌صفحه‌ای، فارسی، کاملاً آفلاین)
   HTML + CSS + JavaScript خالص؛ بدون سرور، بدون بیلد و بدون کتابخانه خارجی.
   داده‌ها در localStorage مرورگر ذخیره می‌شوند.
   ========================================================================== */
(function () {
  'use strict';

  /* ========================================================================
     ۱) ثابت‌ها و پیکربندی
     ======================================================================== */
  const STORAGE_KEY = 'py-data-v3';
  const THEME_KEY = 'py-theme';
  const APP_VERSION = '3.3.0';
  const DATA_VERSION = 3;

  const PROJECT_STATUSES = [
    { id: 'notstarted', label: 'شروع‌نشده', badge: 'slate', color: '#64748b' },
    { id: 'active', label: 'در حال انجام', badge: 'blue', color: '#3b82f6' },
    { id: 'done', label: 'تکمیل', badge: 'green', color: '#10b981' },
    { id: 'onhold', label: 'متوقف', badge: 'amber', color: '#f59e0b' },
  ];
  const PROJECT_STATUS_MAP = Object.fromEntries(PROJECT_STATUSES.map((s) => [s.id, s]));
  const PROJECT_STATUS_ORDER = { active: 0, notstarted: 1, onhold: 2, done: 3 };

  // وضعیت اقدامات باقیمانده (پیگیری اقدامات)؛ مستقل از وضعیت خود فعالیت است
  const ACTION_STATUSES = [
    { id: 'open', label: 'باز', badge: 'slate', color: '#64748b' },
    { id: 'following', label: 'در حال پیگیری', badge: 'blue', color: '#3b82f6' },
    { id: 'overdue', label: 'معوق', badge: 'rose', color: '#ef4444' },
    { id: 'closed', label: 'بسته‌شده', badge: 'green', color: '#10b981' },
  ];
  const ACTION_STATUS_MAP = Object.fromEntries(ACTION_STATUSES.map((s) => [s.id, s]));
  const ACTION_STATUS_ORDER = { overdue: 0, following: 1, open: 2, closed: 3 };
  const ACTION_STATUS_ALIASES = {
    open: ['باز', 'باز است', 'در انتظار', 'در انتظار اقدام', 'در انتظار پیگیری', 'شروع نشده', 'شروع‌نشده', 'open', 'pending', 'new', 'todo', 'to do', 'awaiting'],
    following: ['در حال پیگیری', 'درحال پیگیری', 'در دست پیگیری', 'در حال اقدام', 'در حال انجام', 'در دست اقدام', 'پیگیری', 'following', 'follow up', 'in progress', 'inprogress', 'doing', 'ongoing', 'under follow up'],
    closed: ['بسته شده', 'بسته‌شده', 'بسته', 'تکمیل شده', 'تکمیل‌شده', 'انجام شده', 'پایان یافته', 'مختومه', 'closed', 'close', 'done', 'completed', 'complete', 'finished', 'resolved'],
    overdue: ['معوق', 'معوقه', 'عقب افتاده', 'عقب‌افتاده', 'سررسید گذشته', 'گذشته از موعد', 'دارای تاخیر', 'دارای تأخیر', 'تاخیر', 'تأخیر', 'overdue', 'late', 'delayed', 'past due'],
  };
  const actionStatusKey = (v) => normalizeFaText(String(v == null ? '' : v)).replace(/[\s*:：()（）_\-–—.%٪/\\]+/g, '');
  const ACTION_STATUS_LOOKUP = (() => {
    const out = {};
    Object.keys(ACTION_STATUS_ALIASES).forEach((id) => {
      ACTION_STATUS_ALIASES[id].forEach((a) => { out[actionStatusKey(a)] = id; });
    });
    return out;
  })();
  const defaultActionStatusForProject = (projectStatus) => (projectStatus === 'done' ? 'closed' : projectStatus === 'active' ? 'following' : projectStatus === 'onhold' ? 'overdue' : 'open');
  function normalizeActionStatus(raw, projectStatus) {
    const k = actionStatusKey(raw);
    if (k && ACTION_STATUS_LOOKUP[k]) return ACTION_STATUS_LOOKUP[k];
    return defaultActionStatusForProject(projectStatus);
  }

  const DISCIPLINES = [
    { id: 'civil', label: 'عمران', color: '#0d9488' },
    { id: 'mechanical', label: 'مکانیکال', color: '#4f46e5' },
    { id: 'piping', label: 'لوله‌کشی', color: '#0284c7' },
    { id: 'electrical', label: 'برق', color: '#d97706' },
    { id: 'instrumentation', label: 'ابزار دقیق', color: '#7c3aed' },
    { id: 'painting', label: 'رنگ و عایق', color: '#db2777' },
    { id: 'precommissioning', label: 'پیش‌راه‌اندازی', color: '#059669' },
  ];
  const DISCIPLINE_MAP = Object.fromEntries(DISCIPLINES.map((d) => [d.id, d]));

  const DEFAULT_GROUP_LABEL = { singular: 'واحد', plural: 'واحدها' };
  const GROUP_LABEL_PRESETS = [
    { singular: 'واحد', plural: 'واحدها' },
    { singular: 'ناحیه', plural: 'ناحیه‌ها' },
    { singular: 'رشته', plural: 'رشته‌ها' },
    { singular: 'پیمانکار', plural: 'پیمانکاران' },
  ];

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
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    arrowLeft: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    gantt: '<rect x="3" y="4" width="8" height="4" rx="1"/><rect x="10" y="10" width="11" height="4" rx="1"/><rect x="6" y="16" width="9" height="4" rx="1"/>',
    hardHat: '<path d="M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v2z"/><path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5"/><path d="M4 15v-3a6 6 0 0 1 6-6"/><path d="M14 6a6 6 0 0 1 6 6v3"/>',
    building: '<rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>',
    tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
    fileSpreadsheet: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h2"/><path d="M14 13h2"/><path d="M8 17h2"/><path d="M14 17h2"/>',
    clipboardCheck: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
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
  // سال و شناسه‌های عددی بدون جداکننده‌ی هزارگان (۱۴۰۵ نه ۱٬۴۰۵)
  function faYear(y) {
    return faDigits(String(Math.round(Number(y) || 0)));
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
      return `${faNum(j.jd)} ${J_MONTHS[j.jm - 1]} ${faYear(j.jy)}`;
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
    const settings = { groupLabel: { ...DEFAULT_GROUP_LABEL } };

    // سناریوی نمونه: پروژه‌ی احداث مجتمع مسکونی–تجاری «آفتاب» با ۵ واحد و ۷ رشته‌ی کاری
    const franchises = [
      { id: 'f1', name: 'واحد مسکونی A', code: 'BLK-A', city: 'تهران', manager: 'امیر حسینی', phone: '۰۲۱-۸۸۷۷۶۶۵۵', color: '#0d9488', openedAt: d(-390), description: 'برج مسکونی ۱۲ طبقه در ضلع شمالی مجتمع؛ در مرحله اسکلت و تأسیسات.', createdAt: ago(390 * 24) },
      { id: 'f2', name: 'واحد مسکونی B', code: 'BLK-B', city: 'تهران', manager: 'سارا احمدی', phone: '۰۲۱-۸۸۷۷۶۶۴۴', color: '#4f46e5', openedAt: d(-350), description: 'برج مسکونی ۱۰ طبقه در ضلع شرقی؛ هماهنگ با برنامه‌ی برج A.', createdAt: ago(350 * 24) },
      { id: 'f3', name: 'واحد تجاری', code: 'COM-C', city: 'تهران', manager: 'رضا کریمی', phone: '۰۲۱-۸۸۷۷۶۶۳۳', color: '#db2777', openedAt: d(-320), description: 'پلاک‌های تجاری طبقه همکف و اول با نمای شیشه‌ای و نورپردازی نما.', createdAt: ago(320 * 24) },
      { id: 'f4', name: 'واحد اداری', code: 'OFF-D', city: 'تهران', manager: 'نگار رضایی', phone: '۰۲۱-۸۸۷۷۶۶۲۲', color: '#d97706', openedAt: d(-300), description: 'دفاتر اداری طبقات بالا، سالن کنفرانس و اتاق سرور.', createdAt: ago(300 * 24) },
      { id: 'f5', name: 'محوطه و پارکینگ', code: 'SIT-E', city: 'تهران', manager: 'مریم موسوی', phone: '۰۲۱-۸۸۷۷۶۶۱۱', color: '#0284c7', openedAt: d(-280), description: 'پارکینگ طبقاتی، معابر، محوطه‌سازی و تأسیسات مشاعات مجتمع.', createdAt: ago(280 * 24) },
    ];

    const P = (id, title, franchiseId, discipline, contractor, manager, ps, pe, as, ae, pp, ap, status, description, action = null) => {
      const act = action || {};
      const actionStatus = ACTION_STATUS_MAP[act.status] ? act.status : defaultActionStatusForProject(status);
      return {
        id, title, franchiseId, discipline, contractor, manager,
        plannedStart: d(ps), plannedEnd: d(pe),
        actualStart: as == null ? '' : d(as), actualEnd: ae == null ? '' : d(ae),
        plannedProgress: pp, actualProgress: ap, status,
        actionStatus,
        followUpDate: act.follow != null ? d(act.follow) : '',
        followUpRef: act.ref || '',
        lastAction: act.action || '',
        updatedAt: act.updated != null ? d(act.updated) : '',
        description,
        createdAt: ago(Math.max(10, -ps) * 24),
      };
    };

    const projects = [
      // واحد مسکونی A
      P('p1', 'گودبرداری و پایدارسازی جداره', 'f1', 'civil', 'شرکت عمران آبان', 'امیر حسینی', -185, -125, -187, -130, 100, 100, 'done', 'خاکبرداری، اجرای شمع و نیلینگ برای پایدارسازی جداره گود.'),
      P('p2', 'فونداسیون و اسکلت بتنی برج A', 'f1', 'civil', 'شرکت عمران آبان', 'امیر حسینی', -120, 15, -118, null, 82, 64, 'active', 'اجرای فونداسیون، ستون‌ها و سقف‌های بتنی برج A.', { status: 'overdue', follow: -2, ref: 'امیر حسینی / دفتر فنی', action: 'پیگیری تأمین میلگرد و برنامه‌ی بتن‌ریزی سقف طبقه‌ی بعد', updated: -1 }),
      P('p3', 'سفت‌کاری و دیوارچینی برج A', 'f1', 'civil', 'پیمانکار ساختمانی پارس', 'حسین محمدنژاد', 20, 80, null, null, 0, 0, 'notstarted', 'دیوارچینی داخلی و خارجی، عایق‌کاری و اجرای بازشوها.'),
      P('p4', 'لوله‌کشی آب و فاضلاب برج A', 'f1', 'piping', 'تأسیسات نوین', 'سارا احمدی', -75, -10, -73, null, 100, 82, 'active', 'اجرای رایزرها، لوله‌کشی آب سرد و گرم و فاضلاب بهداشتی.', { status: 'following', follow: 3, ref: 'سارا احمدی / دفتر فنی', action: 'هماهنگی تست فشار و بازرسی لوله‌کشی رایزرها', updated: -1 }),
      P('p5', 'نصب آسانسورهای برج A', 'f1', 'mechanical', 'آسانسور البرز', 'حسین محمدنژاد', -40, 30, -38, null, 50, 35, 'onhold', 'نصب و تنظیم آسانسورها؛ به دلیل تأخیر تحویل قطعات متوقف شده است.', { status: 'overdue', follow: -5, ref: 'حسین محمدنژاد / واحد خرید', action: 'مکاتبه با آسانسور البرز برای تعیین تکلیف تحویل قطعات', updated: -2 }),
      P('p6', 'نازک‌کاری و کف‌پوش واحدها', 'f1', 'civil', 'پیمانکار داخلی آرکا', 'حسین محمدنژاد', -25, 45, -23, null, 35, 37, 'active', 'گچ‌کاری، کف‌سازی، کابینت و پوشش‌های داخلی واحدهای برج A.', { status: 'following', follow: 6, ref: 'حسین محمدنژاد', action: 'تأیید نمونه‌ی کف‌پوش و کابینت توسط کارفرما', updated: -1 }),
      // واحد مسکونی B
      P('p7', 'فونداسیون و اسکلت بتنی برج B', 'f2', 'civil', 'شرکت عمران آبان', 'امیر حسینی', -110, -5, -108, null, 100, 96, 'active', 'اجرای فونداسیون و اسکلت بتنی برج B؛ در مرحله‌ی پایانی.'),
      P('p8', 'سیستم گرمایش و سرمایش برج B', 'f2', 'mechanical', 'تأسیسات نوین', 'سارا احمدی', -50, 40, -48, null, 48, 48, 'active', 'خرید و نصب چیلر، هواسازها و اجرای کانال‌کشی تأسیسات برج B.', { status: 'following', follow: 1, ref: 'سارا احمدی / دفتر فنی', action: 'پیگیری تحویل هواساز طبقه‌ی دوم', updated: 0 }),
      P('p9', 'رنگ و پوشش ضدحریق اسکلت برج B', 'f2', 'painting', 'پوشش صنعتی البرز', 'امیر حسینی', -25, 15, -24, null, 60, 62, 'active', 'رنگ‌آمیزی و پوشش ضدحریق اسکلت و سازه‌های فلزی برج B.'),
      P('p10', 'عایق‌کاری حرارتی لوله‌ها و کانال‌ها', 'f2', 'painting', 'پوشش صنعتی البرز', 'سارا احمدی', 5, 55, null, null, 0, 0, 'notstarted', 'عایق‌کاری لوله‌ها و کانال‌های تأسیساتی برج B.', { status: 'open', follow: 9, ref: 'سارا احمدی', action: 'دریافت استعلام قیمت عایق‌کاری از پیمانکار', updated: -3 }),
      // واحد تجاری
      P('p11', 'کانال‌کشی و هواسازهای پلاک‌های تجاری', 'f3', 'mechanical', 'تأسیسات نوین', 'سارا احمدی', -20, 50, -18, null, 30, 31, 'active', 'اجرای کانال‌کشی، هواساز و فن‌کویل‌های پلاک‌های تجاری.', { status: 'following', follow: 4, ref: 'سارا احمدی', action: 'هماهنگی با کارفرما برای تأیید مدل فن‌کویل‌ها', updated: -1 }),
      P('p12', 'سیستم اطفای حریق پلاک‌های تجاری', 'f3', 'mechanical', 'ایمن‌سازان آتش', 'سارا احمدی', -10, 45, -8, null, 28, 28, 'active', 'نصب اسپرینکلر، جعبه‌های آتش‌نشانی و سیستم اعلام حریق پلاک‌ها.', { status: 'overdue', follow: -3, ref: 'سارا احمدی / ایمنی', action: 'پیگیری تأییدیه‌ی آتش‌نشانی برای اسپرینکلرها', updated: -2 }),
      P('p13', 'احداث معابر و آسفالت محوطه تجاری', 'f3', 'civil', 'شرکت عمران آبان', 'مریم موسوی', -95, -45, -93, -40, 100, 100, 'done', 'زیرسازی، جدول‌گذاری و آسفالت معابر پیرامون پلاک‌های تجاری.'),
      P('p14', 'روشنایی و نمای شیشه‌ای پلاک‌های تجاری', 'f3', 'electrical', 'برق و صنعت پارس', 'رضا کریمی', -30, 25, -28, null, 48, 52, 'active', 'نورپردازی نما، روشنایی فروشگاه‌ها و تابلوهای فرعی برق.', { status: 'following', follow: 2, ref: 'رضا کریمی', action: 'ارسال نمونه‌ی چراغ‌های نما برای تأیید کارفرما', updated: -1 }),
      // واحد اداری
      P('p15', 'پست برق و تابلوی اصلی فشار ضعیف', 'f4', 'electrical', 'برق و صنعت پارس', 'رضا کریمی', -60, 5, -58, null, 80, 70, 'active', 'نصب ترانسفورماتور، تابلوهای اصلی و کابل‌کشی feeders.', { status: 'following', follow: 0, ref: 'رضا کریمی / هماهنگی برق', action: 'ثبت درخواست انشعاب و هماهنگی بازدید کارشناس', updated: 0 }),
      P('p16', 'سیستم هوشمند ساختمان (BMS) و ابزار دقیق', 'f4', 'instrumentation', 'سامانه‌های هوشمند آریا', 'رضا کریمی', -15, 60, -12, null, 30, 33, 'active', 'نصب سنسورها، کنترلرها و یکپارچه‌سازی سامانه BMS.', { status: 'open', follow: 12, ref: 'نگار رضایی', action: 'جمع‌آوری پیشنهادهای پیمانکاران BMS', updated: -4 }),
      P('p17', 'روشنایی و شبکه برق دفترها', 'f4', 'electrical', 'برق و صنعت پارس', 'رضا کریمی', -30, 35, -27, null, 40, 38, 'active', 'اجرای روشنایی، پریزهای دفترها و شبکه‌های فشار ضعیف طبقات اداری.'),
      P('p18', 'پیش‌راه‌اندازی تأسیسات برقی و هوشمند', 'f4', 'precommissioning', 'سامانه‌های هوشمند آریا', 'نگار رضایی', 65, 105, null, null, 0, 0, 'notstarted', 'تست مدارها، راه‌اندازی BMS و تنظیم سناریوهای هوشمند.', { status: 'open', follow: 20, ref: 'نگار رضایی', action: 'تعیین چک‌لیست تست‌های پیش‌راه‌اندازی', updated: -1 }),
      // محوطه و پارکینگ
      P('p19', 'دیوار حصار و سردر ورودی', 'f5', 'civil', 'شرکت عمران آبان', 'مریم موسوی', -130, -80, -132, -78, 100, 100, 'done', 'اجرای دیوار حصار پیرامونی، سردر ورودی و اتاق نگهبانی.'),
      P('p20', 'تهویه و اطفای حریق پارکینگ', 'f5', 'mechanical', 'ایمن‌سازان آتش', 'سارا احمدی', -30, 30, -28, null, 50, 38, 'active', 'نصب فن‌های جت، کانال تهویه و اسپرینکلر پارکینگ طبقاتی.', { status: 'overdue', follow: -1, ref: 'سارا احمدی / ایمنی', action: 'پیگیری سفارش اسپرینکلر و تأیید نقشه‌ها', updated: -1 }),
      P('p21', 'پیش‌راه‌اندازی و تست یکپارچه مجتمع', 'f5', 'precommissioning', 'تأسیسات نوین', 'حسین محمدنژاد', 95, 125, null, null, 0, 0, 'notstarted', 'تست یکپارچه سیستم‌ها، رفع نواقص و آماده‌سازی تحویل موقت مجتمع.', { status: 'open', follow: 18, ref: 'حسین محمدنژاد', action: 'برنامه‌ریزی جلسه‌ی هماهنگی تحویل موقت', updated: -2 }),
    ];

    const cl = (rows) => rows.map(([text, done]) => ({ id: uid('c'), text, done: !!done }));
    const T = (id, projectId, title, status, priority, assignee, dueDate, rows) => {
      const checklist = cl(rows);
      const doneCount = checklist.filter((c) => c.done).length;
      let st = status;
      if (checklist.length && doneCount === checklist.length) st = 'done';
      else if (st === 'done' && checklist.length) st = doneCount > 0 ? 'doing' : 'todo';
      else if (st === 'todo' && doneCount > 0) st = 'doing';
      return { id, projectId, title, status: st, priority, assignee, dueDate, checklist, createdAt: ago(200) };
    };

    const tasks = [
      T('t1', 'p1', 'خاک‌برداری و حمل نخاله', 'done', 'high', 'امیر حسینی', d(-150), [['پیاده‌سازی مسیر دسترسی', true], ['خاک‌برداری تا تراز ۶- متر', true], ['حمل نخاله به محل مجاز', true]]),
      T('t2', 'p1', 'اجرای شمع‌ها و نیلینگ', 'done', 'high', 'امیر حسینی', d(-135), [['حفاری شمع‌ها', true], ['بتن‌ریزی شمع‌ها', true], ['نصب نیلینگ و مش‌بندی', true]]),
      T('t3', 'p2', 'آرماتوربندی و قالب‌بندی فونداسیون', 'done', 'high', 'امیر حسینی', d(-90), [['قالب‌بندی پی‌ها', true], ['آرماتوربندی', true], ['بازرسی و تأیید ناظر', true]]),
      T('t4', 'p2', 'بتن‌ریزی سقف طبقه سوم', 'doing', 'high', 'امیر حسینی', d(4), [['آماده‌سازی قالب و شمع‌بندی', true], ['آرماتوربندی سقف', true], ['بتن‌ریزی', false], ['عمل‌آوری و بازکردن قالب', false]]),
      T('t5', 'p2', 'کنترل کیفیت بتن و نمونه‌گیری', 'doing', 'medium', 'نگار رضایی', d(-3), [['نمونه‌گیری از بتن آماده', true], ['ارسال به آزمایشگاه', false], ['ثبت نتایج کنترل کیفیت', false]]),
      T('t6', 'p2', 'تأمین میلگرد و مصالح اسکلت', 'todo', 'medium', 'نگار رضایی', d(10), [['دریافت پیش‌فاکتور میلگرد', true], ['تأیید سفارش خرید', false]]),
      T('t7', 'p3', 'تهیه نقشه‌های اجرایی سفت‌کاری', 'todo', 'medium', 'نگار رضایی', d(20), [['بازبینی نقشه‌های معماری', false], ['تأیید مشاور', false]]),
      T('t8', 'p3', 'برنامه‌ریزی تأمین بلوک و ملات', 'todo', 'low', 'حسین محمدنژاد', d(28), [['استعلام از تولیدکنندگان', false], ['زمان‌بندی تحویل', false]]),
      T('t9', 'p6', 'اجرای گچ‌کاری طبقات', 'doing', 'medium', 'امیر حسینی', d(5), [['گچ‌کاری طبقه اول', true], ['گچ‌کاری طبقه دوم', true], ['گچ‌کاری طبقه سوم', false]]),
      T('t10', 'p6', 'انتخاب کف‌پوش و کابینت', 'todo', 'high', 'نگار رضایی', d(-2), [['دریافت نمونه از برندها', true], ['تصویب کارفرما', false]]),
      T('t11', 'p4', 'اجرای رایزرهای آب و فاضلاب', 'doing', 'high', 'سارا احمدی', d(-8), [['لوله‌کشی رایزرهای آب', true], ['لوله‌کشی فاضلاب', true], ['تست افت فشار', false], ['عایق‌کاری لوله‌ها', false]]),
      T('t12', 'p4', 'نصب پمپ‌های بوستر و مخزن آب', 'todo', 'medium', 'سارا احمدی', d(12), [['انتخاب پمپ‌ها', true], ['نصب و راه‌اندازی', false]]),
      T('t13', 'p8', 'خرید و تحویل چیلر', 'done', 'high', 'سارا احمدی', d(-15), [['دریافت پیش‌فاکتور', true], ['امضای قرارداد خرید', true], ['تحویل در کارگاه', true]]),
      T('t14', 'p8', 'کانال‌کشی و نصب هواسازها', 'doing', 'high', 'امیر حسینی', d(6), [['ساخت کانال‌ها', true], ['نصب هواساز طبقه اول', true], ['نصب هواساز طبقه دوم', false]]),
      T('t15', 'p8', 'اجرای لوله‌کشی مسی و عایق‌گذاری', 'doing', 'medium', 'سارا احمدی', d(18), [['لوله‌کشی مسیر چیلر', false], ['عایق‌گذاری', false]]),
      T('t16', 'p8', 'تست و راه‌اندازی سیستم سرمایش', 'todo', 'high', 'سارا احمدی', d(35), [['شست‌وشوی مدار', false], ['تست عملکرد چیلر', false], ['تنظیم دمای اتاق‌ها', false]]),
      T('t17', 'p20', 'طراحی و تأیید نقشه‌های اطفای حریق', 'done', 'medium', 'نگار رضایی', d(-10), [['تهیه نقشه اسپرینکلر', true], ['تأیید آتش‌نشانی', true]]),
      T('t18', 'p20', 'خرید اسپرینکلر و لوله‌های آتش‌نشانی', 'todo', 'urgent', 'سارا احمدی', d(8), [['استعلام از تأمین‌کنندگان', true], ['ثبت سفارش خرید', false], ['تحویل به کارگاه', false]]),
      T('t19', 'p20', 'نصب فن‌های جت پارکینگ', 'todo', 'medium', 'رضا کریمی', d(22), [['نصب ریل‌های نگه‌دارنده', false], ['نصب و کابل‌کشی فن‌ها', false]]),
      T('t20', 'p15', 'نصب ترانسفورماتور و تابلو اصلی', 'doing', 'high', 'رضا کریمی', d(-5), [['اجرای فونداسیون ترانس', true], ['نصب ترانسفورماتور', true], ['نصب تابلو اصلی', false], ['تست عایقی', false]]),
      T('t21', 'p15', 'کابل‌کشی feeders اصلی', 'doing', 'medium', 'رضا کریمی', d(7), [['کابل‌کشی مسیرهای اصلی', true], ['کابل‌اندازه و شماره‌گذاری', false]]),
      T('t22', 'p15', 'هماهنگی اتصال به شبکه توزیع', 'todo', 'high', 'نگار رضایی', d(15), [['ارسال درخواست انشعاب', true], ['پیگیری بازدید کارشناس', false]]),
      T('t23', 'p17', 'اجرای روشنایی دفترها', 'doing', 'medium', 'رضا کریمی', d(9), [['نصب لوله‌های برق', true], ['سیم‌کشی و نصب چراغ‌ها', false]]),
      T('t24', 'p17', 'نصب پریزها و تابلوهای مشاعات', 'todo', 'low', 'امیر حسینی', d(16), [['نصب تابلوهای فرعی', false], ['تست مدارها', false]]),
      T('t25', 'p16', 'تدوین RFP و انتخاب پیمانکار BMS', 'todo', 'medium', 'نگار رضایی', d(25), [['تدوین شرح خدمات', false], ['استعلام از پیمانکاران', false], ['ارزیابی و انتخاب', false]]),
      T('t26', 'p13', 'زیرسازی و آسفالت محوطه تجاری', 'done', 'high', 'مریم موسوی', d(-50), [['خاک‌برداری و زیرسازی', true], ['اجرای آسفالت بیندر', true], ['اجرای آسفالت توپکا', true], ['خط‌کشی و علائم', true]]),
      T('t27', 'p5', 'نصب و تنظیم آسانسور برج A', 'doing', 'high', 'حسین محمدنژاد', d(-2), [['تحویل قطعات به کارگاه', true], ['نصب ریل و کابین', false], ['تست ایمنی و تنظیم', false]]),
    ];

    return { version: DATA_VERSION, settings, franchises, disciplines: DISCIPLINES.map((d) => ({ ...d })), projects, tasks };
  }

  const str = (v, d = '') => (typeof v === 'string' ? v : (v == null ? d : String(v)));
  const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
  const validColor = (c) => (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : PALETTE[0]);

  function jalaaliToGregorian(jy, jm, jd) {
    const r = jalCal(jy, true);
    const jdn = g2d(r.gy, 3, r.march) + (jm - 1) * 31 - jdiv(jm, 7) * (jm - 7) + jd - 1;
    return d2g(jdn);
  }

  function progressSummary(list) {
    const total = list.length;
    const done = list.filter((p) => p.status === 'done').length;
    const active = list.filter((p) => p.status === 'active').length;
    const notStarted = list.filter((p) => p.status === 'notstarted').length;
    const onHold = list.filter((p) => p.status === 'onhold').length;
    const delayed = list.filter(isDelayed).length;
    const remaining = total - done;
    const avgActual = total ? Math.round(average(list, 'actualProgress')) : 0;
    const avgPlanned = total ? Math.round(average(list, 'plannedProgress')) : 0;
    return { total, done, active, notStarted, onHold, delayed, remaining, avgActual, avgPlanned, deviation: avgActual - avgPlanned };
  }

  function normalizeGroupLabel(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    let singular = str(src.singular, '').replace(/\s+/g, ' ').trim().slice(0, 30);
    let plural = str(src.plural, '').replace(/\s+/g, ' ').trim().slice(0, 30);
    if (!singular) singular = DEFAULT_GROUP_LABEL.singular;
    if (!plural) {
      const preset = GROUP_LABEL_PRESETS.find((p) => p.singular === singular);
      plural = preset ? preset.plural : singular + 'ها';
    }
    return { singular, plural };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const src = raw.data && typeof raw.data === 'object' ? raw.data : raw;
    if (!Array.isArray(src.franchises) || !Array.isArray(src.projects) || !Array.isArray(src.tasks)) return null;

    const groupLabel = normalizeGroupLabel(src.settings && src.settings.groupLabel);

    // رشته‌های کاری: هفت رشته‌ی پیش‌فرض + رشته‌های سفارشی ساخته‌شده در واردسازی/ویرایش
    const disciplines = DISCIPLINES.map((d) => ({ ...d }));
    const seenDisciplineIds = new Set(disciplines.map((d) => d.id));
    (Array.isArray(src.disciplines) ? src.disciplines : []).forEach((d) => {
      if (!d || typeof d !== 'object') return;
      const id = str(d.id).trim().slice(0, 40);
      const label = str(d.label).trim().slice(0, 60);
      if (!id || !label || seenDisciplineIds.has(id)) return;
      seenDisciplineIds.add(id);
      disciplines.push({ id, label, color: validColor(d.color) });
    });
    const disciplineMap = Object.fromEntries(disciplines.map((d) => [d.id, d]));

    const franchises = src.franchises
      .filter((f) => f && typeof f === 'object' && f.id)
      .map((f, i) => ({
        id: String(f.id),
        name: str(f.name, 'بدون نام').slice(0, 120) || 'بدون نام',
        code: str(f.code, 'G-' + pad2(i + 1)).slice(0, 30),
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
        const baseStatus = p.status === 'pending' ? 'notstarted' : p.status;
        const status = PROJECT_STATUS_MAP[baseStatus] ? baseStatus : 'notstarted';
        const plannedProgress = clamp(Math.round(Number(p.plannedProgress != null ? p.plannedProgress : p.progress) || 0), 0, 100);
        let actualProgress = clamp(Math.round(Number(p.actualProgress != null ? p.actualProgress : p.progress) || 0), 0, 100);
        if (status === 'done') actualProgress = 100;
        const plannedStart = validDateStr(p.plannedStart) ? p.plannedStart : (validDateStr(p.startDate) ? p.startDate : '');
        let plannedEnd = validDateStr(p.plannedEnd) ? p.plannedEnd : (validDateStr(p.endDate) ? p.endDate : '');
        if (plannedStart && plannedEnd && plannedEnd < plannedStart) plannedEnd = plannedStart;
        const actualStart = validDateStr(p.actualStart) ? p.actualStart : '';
        let actualEnd = validDateStr(p.actualEnd) ? p.actualEnd : '';
        if (actualStart && actualEnd && actualEnd < actualStart) actualEnd = '';
        return {
          id: String(p.id),
          title: str(p.title, 'فعالیت بدون عنوان').slice(0, 160) || 'فعالیت بدون عنوان',
          franchiseId: fid,
          discipline: disciplineMap[p.discipline] ? p.discipline : 'civil',
          contractor: str(p.contractor, '').slice(0, 120),
          manager: str(p.manager, '').slice(0, 100),
          plannedStart,
          plannedEnd,
          actualStart,
          actualEnd,
          plannedProgress,
          actualProgress,
          status,
          actionStatus: normalizeActionStatus(p.actionStatus, status),
          followUpDate: validDateStr(p.followUpDate) ? p.followUpDate : '',
          followUpRef: str(p.followUpRef, '').trim().slice(0, 120),
          lastAction: str(p.lastAction, '').trim().slice(0, 1500),
          updatedAt: validDateStr(p.updatedAt) ? p.updatedAt : '',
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

    return { version: DATA_VERSION, settings: { groupLabel }, franchises, disciplines, projects, tasks };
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
    projectFilters: { q: '', franchise: 'all', discipline: 'all', contractor: 'all', status: 'all' },
    taskFilters: { q: '', franchise: 'all', project: 'all', status: 'all' },
    followUpFilters: { q: '', franchise: 'all', discipline: 'all', actionStatus: 'all', due: 'all' },
    installPrompt: null,
    lastSaved: new Date(),
    loadWarning: storageOk ? '' : 'ذخیره‌سازی محلی در دسترس نبود؛ داده‌های نمونه بارگذاری شد.',
  };

  const freshProjectFilters = () => ({ q: '', franchise: 'all', discipline: 'all', contractor: 'all', status: 'all' });
  const freshTaskFilters = () => ({ q: '', franchise: 'all', project: 'all', status: 'all' });
  const freshFollowUpFilters = () => ({ q: '', franchise: 'all', discipline: 'all', actionStatus: 'all', due: 'all' });

  /* ---------- نام گروه‌بندی (در تنظیمات قابل تغییر است) ---------- */
  function groupLabel() {
    const g = state && state.settings && state.settings.groupLabel;
    return g && g.singular && g.plural ? g : DEFAULT_GROUP_LABEL;
  }
  const gSingular = () => groupLabel().singular;
  const gPlural = () => groupLabel().plural;
  function withIndefinite(word) {
    const w = String(word || '').trim();
    return /[هة]$/.test(w) ? w + 'ای' : w + 'ی';
  }
  const gIndef = () => withIndefinite(gSingular());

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
  function actionStatusOf(p) {
    const id = p && ACTION_STATUS_MAP[p.actionStatus] ? p.actionStatus : 'open';
    return ACTION_STATUS_MAP[id];
  }
  function followUpDueState(p) {
    if (!p || !p.followUpDate) return { key: 'none', days: 0 };
    if (actionStatusOf(p).id === 'closed') return { key: 'closed', days: 0 };
    const days = diffDays(todayISO(), p.followUpDate);
    if (days < 0) return { key: 'overdue', days: -days };
    if (days === 0) return { key: 'today', days: 0 };
    if (days <= 7) return { key: 'soon', days };
    return { key: 'later', days };
  }
  const getTask = (id) => state.tasks.find((t) => t.id === id) || null;
  const franchiseProjects = (fid) => state.projects.filter((p) => p.franchiseId === fid);
  const projectTasks = (pid) => state.tasks.filter((t) => t.projectId === pid);
  const projectName = (p) => (p ? p.title : 'بدون فعالیت');
  function disciplineList() {
    return state && Array.isArray(state.disciplines) && state.disciplines.length ? state.disciplines : DISCIPLINES;
  }
  function disciplineOf(id) {
    const list = disciplineList();
    return list.find((d) => d.id === id) || list[0] || DISCIPLINES[0];
  }
  const disciplineLabel = (id) => disciplineOf(id).label;

  function allContractors() {
    const set = new Set();
    state.projects.forEach((p) => { if (p.contractor) set.add(p.contractor); });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fa'));
  }
  function projectDeviation(p) {
    return Math.round((Number(p.actualProgress) || 0) - (Number(p.plannedProgress) || 0));
  }
  function devText(dev) {
    const d = Math.round(Number(dev) || 0);
    return `${d > 0 ? '+' : d < 0 ? '−' : ''}${faNum(Math.abs(d))}٪`;
  }
  function devBadge(dev, withWord = false) {
    const d = Math.round(Number(dev) || 0);
    const cls = d < 0 ? 'is-neg' : d > 0 ? 'is-pos' : 'is-zero';
    return `<span class="dev-pill ${cls}">${withWord ? 'انحراف ' : ''}${devText(d)}</span>`;
  }
  // فعالیت دارای تأخیر: تکمیل‌نشده و (عقب‌تر از برنامه یا گذشته از پایان برنامه‌ای یا شروع‌نشده پس از شروع برنامه‌ای)
  function isDelayed(p) {
    if (!p || p.status === 'done') return false;
    if (projectDeviation(p) < 0) return true;
    const today = todayISO();
    if (p.plannedEnd && p.plannedEnd < today) return true;
    if (p.status === 'notstarted' && p.plannedStart && p.plannedStart < today) return true;
    return false;
  }
  function isFinishedLate(p) {
    return !!(p && p.status === 'done' && p.plannedEnd && p.actualEnd && p.actualEnd > p.plannedEnd);
  }
  function dueState(p) {
    // وضعیت زمانی فعالیت بر اساس پایان برنامه‌ای
    if (p.status === 'done') return { key: 'done', days: 0 };
    if (!p.plannedEnd) return { key: 'none', days: 0 };
    const days = diffDays(todayISO(), p.plannedEnd);
    if (days < 0) return { key: 'overdue', days: -days };
    if (days <= 7) return { key: 'soon', days };
    return { key: 'normal', days };
  }
  function franchiseStats(f) {
    const list = franchiseProjects(f.id);
    const done = list.filter((p) => p.status === 'done').length;
    const active = list.filter((p) => p.status === 'active').length;
    const delayed = list.filter(isDelayed).length;
    const remaining = list.filter((p) => p.status !== 'done').length;
    const avgActual = list.length ? Math.round(average(list, 'actualProgress')) : 0;
    const avgPlanned = list.length ? Math.round(average(list, 'plannedProgress')) : 0;
    return {
      list, count: list.length, done, active, delayed, remaining,
      avgActual, avgPlanned, avg: avgActual, deviation: avgActual - avgPlanned,
    };
  }
  function disciplineStats() {
    return disciplineList().map((d) => {
      const list = state.projects.filter((p) => p.discipline === d.id);
      const delayed = list.filter(isDelayed).length;
      const avgActual = list.length ? Math.round(average(list, 'actualProgress')) : 0;
      const avgPlanned = list.length ? Math.round(average(list, 'plannedProgress')) : 0;
      return { d, list, count: list.length, delayed, avgActual, avgPlanned, deviation: avgActual - avgPlanned };
    });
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
    if (!f) return `<span class="branch-chip"><span class="dot" style="background:#94a3b8"></span>بدون ${esc(gSingular())}</span>`;
    return `<span class="branch-chip" style="--bc:${esc(f.color)}"><span class="dot"></span>${esc(f.name)}</span>`;
  }
  function disciplineChip(id) {
    const d = disciplineOf(id);
    return `<span class="disc-chip" style="--dc:${esc(d.color)}"><span class="dot"></span>${esc(d.label)}</span>`;
  }
  function checklistProgress(t) {
    const total = t.checklist.length;
    const done = t.checklist.filter((c) => c.done).length;
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }
  function projectDuePill(p) {
    const st = dueState(p);
    if (p.status === 'done') {
      return isFinishedLate(p)
        ? `<span class="due-pill is-late-done">${icon('checkCircle', 12)}تکمیل با ${faNum(diffDays(p.plannedEnd, p.actualEnd))} روز تأخیر</span>`
        : `<span class="due-pill is-done">${icon('checkCircle', 12)}تکمیل‌شده</span>`;
    }
    if (st.key === 'overdue') return `<span class="due-pill is-overdue">${icon('clock', 12)}${faNum(st.days)} روز تأخیر</span>`;
    if (st.key === 'soon') return `<span class="due-pill is-today">${icon('clock', 12)}${st.days === 0 ? 'پایان برنامه امروز' : `${faNum(st.days)} روز مانده`}</span>`;
    if (st.key === 'none') return '<span class="due-pill">بدون پایان برنامه‌ای</span>';
    return `<span class="due-pill">${icon('calendar', 12)}پایان برنامه: ${formatJalali(p.plannedEnd, { short: true })}</span>`;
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

  function pageMeta(view) {
    const gs = gSingular();
    const gp = gPlural();
    const map = {
      dashboard: { title: 'داشبورد', sub: 'نمای کلی فعالیت‌ها، پیشرفت برنامهای و واقعی و تأخیرها' },
      franchises: { title: gp, sub: `مدیریت ${gp} و مشاهده پیشرفت هر ${gs}` },
      compare: { title: `مقایسه ${gp}`, sub: `مقایسه پیشرفت، تأخیر و وضعیت ${gp}` },
      projects: { title: 'فعالیت‌ها', sub: 'مدیریت فعالیت‌های احداث، پیشرفت برنامه‌ای و واقعی' },
      gantt: { title: 'نمودار گانت', sub: 'نمای زمانی برنامه‌ای و واقعی فعالیت‌های احداث' },
      followups: { title: 'پیگیری اقدامات', sub: 'میز پیگیری اقدامات باقیمانده؛ وضعیت اقدام، تاریخ پیگیری، مرجع پیگیری و آخرین اقدام' },
      tasks: { title: 'وظایف و چک‌لیست', sub: 'پیگیری وظایف فعالیت‌ها به‌صورت چک‌لیستی' },
      settings: { title: 'تنظیمات و داده‌ها', sub: 'ظاهر، نام گروه‌بندی، پشتیبان‌گیری JSON و واردسازی Excel و CSV' },
    };
    return map[view] || map.dashboard;
  }

  function applyGroupLabels() {
    const gs = gSingular();
    const gp = gPlural();
    $$('[data-nav-group]').forEach((el) => { el.textContent = gp; });
    $$('[data-nav-compare]').forEach((el) => { el.textContent = `مقایسه ${gp}`; });
    $$('[data-group-plural]').forEach((el) => { el.textContent = gp; });
    $$('[data-group-singular]').forEach((el) => { el.textContent = gs; });
    const brandSub = $('#brand-sub');
    if (brandSub) brandSub.textContent = 'مدیریت پروژه‌ی احداث';
  }

  function updateBadges() {
    const b1 = document.querySelector('[data-badge="franchises"]');
    const b2 = document.querySelector('[data-badge="projects"]');
    const b3 = document.querySelector('[data-badge="tasks"]');
    const b4 = document.querySelector('[data-badge="followups"]');
    if (b1) b1.textContent = faNum(state.franchises.length);
    if (b2) b2.textContent = faNum(state.projects.length);
    if (b3) b3.textContent = faNum(state.tasks.filter((t) => t.status !== 'done').length);
    if (b4) b4.textContent = faNum(state.projects.filter((p) => actionStatusOf(p).id !== 'closed').length);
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

    applyGroupLabels();
    const meta = pageMeta(viewName);
    $('#page-title').textContent = meta.title;
    $('#page-subtitle').textContent = meta.sub;
    document.title = `${meta.title} | پروژه‌یار — مدیریت پروژه‌ی احداث`;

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
     ۶) داشبورد: نمودارها و کارت‌های خلاصه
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
        <svg viewBox="0 0 180 180" role="img" aria-label="نمودار وضعیت فعالیت‌ها">
          <circle class="donut-track" cx="90" cy="90" r="${r}"></circle>${segs}
        </svg>
        <div class="donut-center"><strong>${faNum(total)}</strong><span>فعالیت</span></div>
      </div>
      <ul class="donut-legend">${legend}</ul>
    </div>`;
  }

  // نمودار میله‌ای دوگانه (برنامه‌ای در برابر واقعی) برای هر گروه یا رشته
  function progressBars(rows) {
    const body = rows.map((r) => `<div class="pb-row">
        <div class="pb-name">
          <span class="dot" style="background:${esc(r.color)}"></span>
          <div>
            <strong>${esc(r.label)}</strong>
            <span>${faNum(r.count)} فعالیت${r.delayed ? ` • ${faNum(r.delayed)} دارای تأخیر` : ''}</span>
          </div>
        </div>
        <div class="pb-bars">
          <div class="pb-line">
            <span class="pb-tag">برنامه‌ای</span>
            <div class="pb-track" role="img" aria-label="${esc(r.label)}: پیشرفت برنامه‌ای ${faNum(r.planned)} درصد"><i class="is-planned" style="width:${clamp(r.planned, 0, 100)}%"></i></div>
            <b>${faNum(r.planned)}٪</b>
          </div>
          <div class="pb-line">
            <span class="pb-tag">واقعی</span>
            <div class="pb-track" role="img" aria-label="${esc(r.label)}: پیشرفت واقعی ${faNum(r.actual)} درصد"><i class="is-actual" style="width:${clamp(r.actual, 0, 100)}%;--pc:${esc(r.color)}"></i></div>
            <b>${faNum(r.actual)}٪</b>
          </div>
        </div>
        <div class="pb-side">${devBadge(r.deviation)}</div>
      </div>`).join('');
    return `<div class="pb-list">${body}</div>`;
  }

  function groupProgressChart() {
    if (!state.franchises.length) {
      return emptyState('building', `هنوز ${gIndef()} تعریف نشده`, `برای مشاهده نمودار پیشرفت، اولین ${gSingular()} را ایجاد کنید و فعالیت‌ها را به آن اختصاص دهید.`, `<button type="button" class="btn btn-primary btn-sm" data-action="new-franchise">${icon('plus', 15)} ${esc(gSingular())} جدید</button>`);
    }
    if (!state.projects.length) {
      return emptyState('folderPlus', 'هنوز فعالیتی ثبت نشده', `پس از تعریف فعالیت برای ${gPlural()}، نمودار پیشرفت هر ${gSingular()} اینجا نمایش داده می‌شود.`, `<button type="button" class="btn btn-primary btn-sm" data-action="new-project">${icon('plus', 15)} فعالیت جدید</button>`);
    }
    const rows = state.franchises.map((f) => {
      const st = franchiseStats(f);
      return {
        label: f.name, color: f.color, count: st.count, delayed: st.delayed,
        planned: st.avgPlanned, actual: st.avgActual, deviation: st.deviation,
      };
    });
    return `${progressBars(rows)}
      <div class="branch-bars-foot">${icon('info', 14)} میانگین ساده درصد پیشرفت فعالیت‌های هر ${esc(gSingular())} • انحراف = پیشرفت واقعی منهای برنامه‌ای</div>`;
  }

  function disciplineProgressChart() {
    if (!state.projects.length) {
      return emptyState('activity', 'هنوز فعالیتی ثبت نشده', 'با ثبت فعالیت‌ها و تعیین رشته‌ی کاری، نمودار پیشرفت هر رشته اینجا نمایش داده می‌شود.', `<button type="button" class="btn btn-primary btn-sm" data-action="new-project">${icon('plus', 15)} فعالیت جدید</button>`);
    }
    const rows = disciplineStats().filter((x) => x.count > 0).map((x) => ({
      label: x.d.label, color: x.d.color, count: x.count, delayed: x.delayed,
      planned: x.avgPlanned, actual: x.avgActual, deviation: x.deviation,
    }));
    if (!rows.length) {
      return emptyState('activity', 'رشته‌ی کاری تعیین نشده', 'برای فعالیت‌ها رشته‌ی کاری انتخاب کنید تا نمودار پیشرفت رشته‌ها ساخته شود.');
    }
    return `${progressBars(rows)}
      <div class="branch-bars-foot">${icon('info', 14)} هفت رشته‌ی کاری: عمران، مکانیکال، لوله‌کشی، برق، ابزار دقیق، رنگ و عایق، پیش‌راه‌اندازی</div>`;
  }

  // داده‌های نمودار S: میانگین تجمعی پیشرفت برنامه‌ای و واقعی در طول زمان
  function sCurveSeries() {
    const list = state.projects;
    if (!list.length) return null;
    const DAY = 86400000;
    const toMs = (iso) => parseISO(iso).getTime();
    const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
    const todayMs = parseISO(todayISO()).getTime();
    let minMs = Infinity;
    let maxMs = -Infinity;
    list.forEach((p) => {
      if (p.plannedStart) minMs = Math.min(minMs, toMs(p.plannedStart));
      if (p.plannedEnd) maxMs = Math.max(maxMs, toMs(p.plannedEnd));
      if (p.actualStart) minMs = Math.min(minMs, toMs(p.actualStart));
      if (p.actualEnd) maxMs = Math.max(maxMs, toMs(p.actualEnd));
    });
    if (!Number.isFinite(minMs) || !Number.isFinite(maxMs)) return null;
    minMs = Math.min(minMs, todayMs);
    maxMs = Math.max(maxMs, todayMs);
    if (maxMs <= minMs) maxMs = minMs + DAY;
    const pad = 2 * DAY;
    minMs -= pad;
    maxMs += pad;
    const points = [];
    const N = 36;
    for (let i = 0; i <= N; i++) points.push(minMs + ((maxMs - minMs) * i) / N);
    if (todayMs > minMs && todayMs < maxMs) points.push(todayMs);
    points.sort((a, b) => a - b);
    const xs = points.filter((v, i) => i === 0 || Math.abs(v - points[i - 1]) > 3600000);
    const series = xs.map((t) => {
      let pSum = 0;
      let aSum = 0;
      list.forEach((p) => {
        const ps = p.plannedStart ? toMs(p.plannedStart) : NaN;
        const pe = p.plannedEnd ? toMs(p.plannedEnd) : NaN;
        let pf;
        if (!Number.isFinite(ps) || !Number.isFinite(pe) || pe <= ps) pf = Number.isFinite(pe) && t >= pe ? 1 : 0;
        else pf = smooth((t - ps) / (pe - ps));
        pSum += pf;

        const target = clamp(Number(p.actualProgress) || 0, 0, 100) / 100;
        if (target <= 0) return;
        const startIso = p.actualStart || p.plannedStart;
        const astart = startIso ? toMs(startIso) : NaN;
        if (!Number.isFinite(astart)) { aSum += t >= todayMs ? target : 0; return; }
        let endMs = p.actualEnd ? toMs(p.actualEnd) : todayMs;
        if (!p.actualEnd && p.status === 'done') endMs = todayMs;
        if (endMs <= astart) { aSum += t >= astart ? target : 0; return; }
        aSum += smooth((t - astart) / (endMs - astart)) * target;
      });
      return { t, planned: (pSum / list.length) * 100, actual: (aSum / list.length) * 100 };
    });
    return { xs: series, minMs, maxMs, todayMs };
  }

  function sCurveChart() {
    const data = sCurveSeries();
    if (!data) {
      return emptyState('activity', 'داده‌ای برای نمودار S نیست', 'با ثبت فعالیت‌ها به‌همراه تاریخ‌های برنامه‌ای و واقعی، منحنی S پیشرفت کل پروژه اینجا رسم می‌شود.', `<button type="button" class="btn btn-primary btn-sm" data-action="new-project">${icon('plus', 15)} فعالیت جدید</button>`);
    }
    const W = 760;
    const H = 280;
    const padL = 46;
    const padR = 14;
    const padT = 16;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const xOf = (t) => padL + ((t - data.minMs) / (data.maxMs - data.minMs)) * plotW;
    const yOf = (v) => padT + (1 - clamp(v, 0, 100) / 100) * plotH;
    const line = (key) => data.xs.map((d, i) => `${i ? 'L' : 'M'}${xOf(d.t).toFixed(1)} ${yOf(d[key]).toFixed(1)}`).join(' ');
    const plannedPath = line('planned');
    const actualPath = line('actual');
    const first = data.xs[0];
    const last = data.xs[data.xs.length - 1];
    const areaPath = `${actualPath} L${xOf(last.t).toFixed(1)} ${yOf(0).toFixed(1)} L${xOf(first.t).toFixed(1)} ${yOf(0).toFixed(1)} Z`;

    let grid = '';
    for (let v = 0; v <= 100; v += 25) {
      const y = yOf(v);
      grid += `<line x1="${padL}" x2="${W - padR}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="sc-grid"/><text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="sc-axis">${faNum(v)}٪</text>`;
    }
    let ticks = '';
    const tickCount = 6;
    for (let i = 0; i < tickCount; i++) {
      const idx = Math.round((i * (data.xs.length - 1)) / (tickCount - 1));
      const pt = data.xs[idx];
      const x = xOf(pt.t);
      const label = formatJalali(isoOf(new Date(pt.t)), { short: true });
      ticks += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${padT + plotH}" y2="${padT + plotH + 4}" class="sc-grid"/><text x="${x.toFixed(1)}" y="${H - 10}" text-anchor="middle" class="sc-axis">${esc(label)}</text>`;
    }
    const todayX = xOf(data.todayMs);
    const dots = data.xs
      .filter((_, i) => i % 6 === 0 || i === data.xs.length - 1)
      .map((d) => `<circle cx="${xOf(d.t).toFixed(1)}" cy="${yOf(d.actual).toFixed(1)}" r="2.8" class="sc-dot-a"><title>${esc(formatJalali(isoOf(new Date(d.t))))} — واقعی ${faNum(Math.round(d.actual))}٪ / برنامه‌ای ${faNum(Math.round(d.planned))}٪</title></circle>`)
      .join('');
    const sm = progressSummary(state.projects);
    const todayTxtX = clamp(todayX + 6, padL + 4, W - padR - 38);

    return `<div class="sc-wrap">
      <div class="sc-legend">
        <span class="sc-key"><i class="sc-key-line is-planned"></i> پیشرفت برنامه‌ای <b>${faNum(sm.avgPlanned)}٪</b></span>
        <span class="sc-key"><i class="sc-key-line is-actual"></i> پیشرفت واقعی <b>${faNum(sm.avgActual)}٪</b></span>
        <span class="sc-key"><i class="sc-key-line is-today"></i> امروز</span>
        <span class="sc-key">انحراف فعلی: ${devBadge(sm.deviation)}</span>
      </div>
      <div class="sc-svg-wrap">
        <svg class="sc-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="نمودار S پیشرفت برنامه‌ای و واقعی کل پروژه">
          <defs>
            <linearGradient id="sc-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0d9488" stop-opacity="0.26"/>
              <stop offset="100%" stop-color="#0d9488" stop-opacity="0"/>
            </linearGradient>
          </defs>
          ${grid}
          ${ticks}
          <path d="${areaPath}" fill="url(#sc-area)"/>
          <path d="${plannedPath}" class="sc-line-planned"/>
          <path d="${actualPath}" class="sc-line-actual"/>
          <line x1="${todayX.toFixed(1)}" x2="${todayX.toFixed(1)}" y1="${padT}" y2="${padT + plotH}" class="sc-today"/>
          <text x="${todayTxtX.toFixed(1)}" y="${padT + 12}" class="sc-today-txt">امروز</text>
          ${dots}
        </svg>
      </div>
      <div class="branch-bars-foot">${icon('info', 14)} میانگین تجمعی پیشرفت همه فعالیت‌ها بر حسب زمان؛ خط واقعی پس از «امروز» ثابت می‌ماند و خط برنامه‌ای تا پایان برنامه ادامه دارد.</div>
    </div>`;
  }

  function renderDashboard() {
    const now = new Date();
    const hour = now.getHours();
    const greeting = hour < 12 ? 'صبح بخیر' : hour < 17 ? 'وقت بخیر' : hour < 20 ? 'عصر بخیر' : 'شب بخیر';
    const jT = todayJalali();
    const todayLabel = `${WEEKDAYS[now.getDay()]} ${faNum(jT.jd)} ${J_MONTHS[jT.jm - 1]} ${faYear(jT.jy)}`;

    const projects = state.projects;
    const sm = progressSummary(projects);
    const total = sm.total;
    const delayed = sm.delayed;
    const gs = gSingular();
    const gp = gPlural();
    const groupCount = state.franchises.length;
    const delayedPct = total ? Math.round((delayed / total) * 100) : 0;

    const attention = projects
      .filter(isDelayed)
      .sort((a, b) => projectDeviation(a) - projectDeviation(b) || dueState(b).days - dueState(a).days)
      .slice(0, 6);

    const heroLine = total
      ? delayed
        ? `${faNum(total)} فعالیت در ${faNum(groupCount)} ${gp} دارید؛ ${faNum(delayed)} فعالیت دارای تأخیر است و نیازمند پیگیری است.`
        : `${faNum(total)} فعالیت در ${faNum(groupCount)} ${gp} دارید و همه فعالیت‌ها طبق برنامه پیش می‌روند.`
      : `برای شروع، اولین ${gs} را تعریف کنید و فعالیت‌های احداث را با تاریخ برنامه‌ای و پیشرفت واقعی ثبت کنید تا گزارش‌ها خودکار ساخته شوند.`;

    const hero = `<section class="hero">
      <div class="hero-content">
        <span class="hero-eyebrow">${icon('calendar', 14)} امروز، ${todayLabel}</span>
        <h2>${greeting}، حسین جان 👋</h2>
        <p>${esc(heroLine)}</p>
      </div>
      <div class="hero-actions">
        <button type="button" class="btn btn-light" data-action="new-project">${icon('plus', 17)}<span>فعالیت جدید</span></button>
        <button type="button" class="btn btn-glass" data-action="new-franchise">${icon('building', 17)}<span>${esc(gs)} جدید</span></button>
      </div>
    </section>`;

    const kpiPart = (html, wrap = false) => `<span class="ks${wrap ? ' ks-wrap' : ''}">${html}</span>`;
    // هر جداکننده به آیتم بعدی چسبیده می‌ماند تا انتهای خط تنها نماند
    const kpiRow = (...parts) => parts.map((p, i) => (i === 0 ? p : `<span class="ks-unit"><span class="ks-sep" aria-hidden="true">•</span>${p}</span>`)).join('');
    const kpis = [
      {
        label: 'تعداد فعالیت‌ها', value: faNum(total),
        sub: total ? kpiRow(kpiPart(`<b>${faNum(sm.active)}</b> در حال انجام`), kpiPart(`<b>${faNum(sm.done)}</b> تکمیل‌شده`)) : 'هنوز فعالیتی ثبت نشده',
        iconName: 'folder', tone: 'teal',
      },
      {
        label: 'میانگین پیشرفت واقعی در برابر برنامه‌ای', value: `${faNum(sm.avgActual)}٪`,
        sub: total ? kpiRow(kpiPart(`برنامه‌ای: <b>${faNum(sm.avgPlanned)}٪</b>`), kpiPart(`انحراف ${devText(sm.deviation)}`)) : 'در انتظار ثبت اولین فعالیت',
        iconName: 'target', tone: 'indigo',
      },
      {
        label: 'تعداد فعالیت‌های دارای تأخیر', value: faNum(delayed),
        sub: total ? (delayed ? kpiPart(`<b>${faNum(delayedPct)}٪</b> از کل فعالیت‌ها عقب‌تر از برنامه`, true) : 'همه فعالیت‌ها طبق برنامه‌اند') : 'فعالیتی برای بررسی نیست',
        iconName: 'alert', tone: 'rose',
      },
      {
        label: 'تعداد باقیمانده', value: faNum(sm.remaining),
        sub: total ? kpiRow(kpiPart(`<b>${faNum(sm.notStarted)}</b> شروع‌نشده`), kpiPart(`<b>${faNum(sm.onHold)}</b> متوقف`), kpiPart(`<b>${faNum(sm.done)}</b> تکمیل‌شده`)) : 'همه فعالیت‌ها تکمیل خواهد شد',
        iconName: 'clock', tone: 'amber',
      },
    ];
    const kpiHtml = `<div class="kpi-grid">${kpis.map((k) => `<article class="card kpi tone-${k.tone}">
      <span class="kpi-icon">${icon(k.iconName, 22)}</span>
      <div class="kpi-body">
        <div class="kpi-label">${k.label}</div>
        <div class="kpi-value">${k.value}</div>
        <div class="kpi-sub">${k.sub}</div>
      </div>
    </article>`).join('')}</div>`;

    const charts = `<div class="charts-grid">
      <section class="card card-pad chart-span-2">
        <div class="card-head">
          <div><h3>نمودار S پیشرفت کل پروژه</h3><p>مقایسه منحنی پیشرفت تجمعی برنامه‌ای و واقعی در طول زمان</p></div>
          <span class="chip">${icon('activity', 13)} ${faNum(total)} فعالیت</span>
        </div>
        ${sCurveChart()}
      </section>
      <section class="card card-pad">
        <div class="card-head">
          <div><h3>نمودار پیشرفت هر ${esc(gs)}</h3><p>میانگین پیشرفت برنامه‌ای و واقعی به تفکیک ${esc(gs)}</p></div>
          <button type="button" class="card-link" data-action="goto" data-view="compare">مقایسه کامل ${icon('chevronLeft', 14)}</button>
        </div>
        ${groupProgressChart()}
      </section>
      <section class="card card-pad">
        <div class="card-head">
          <div><h3>نمودار پیشرفت هر رشته‌ی کاری</h3><p>میانگین پیشرفت برنامه‌ای و واقعی به تفکیک رشته</p></div>
        </div>
        ${disciplineProgressChart()}
      </section>
    </div>`;

    const attentionRows = attention.map((p) => {
      const f = getFranchise(p.franchiseId);
      return `<button type="button" class="upcoming-row" data-action="edit-project" data-id="${p.id}" title="ویرایش فعالیت">
        <span class="prio-bar" style="--pc:#ef4444"></span>
        <span class="upcoming-main">
          <strong>${esc(p.title)}</strong>
          <span>${esc(f ? f.name : 'بدون ' + gs)} • ${esc(disciplineLabel(p.discipline))} • برنامه‌ای ${faNum(p.plannedProgress)}٪ / واقعی ${faNum(p.actualProgress)}٪</span>
        </span>
        ${devBadge(projectDeviation(p))}
        ${projectDuePill(p)}
      </button>`;
    }).join('');

    return `${hero}${kpiHtml}${charts}
      <div class="dash-grid">
        <section class="card card-pad">
          <div class="card-head">
            <div><h3>فعالیت‌های دارای تأخیر</h3><p>فعالیت‌هایی که پیشرفت واقعی آن‌ها از برنامه عقب‌تر است یا از پایان برنامه‌ای گذشته‌اند</p></div>
            ${delayed ? `<span class="badge b-rose">${faNum(delayed)} دارای تأخیر</span>` : ''}
          </div>
          ${attentionRows || emptyState('checkCircle', 'هیچ فعالیتی دارای تأخیر نیست', 'در حال حاضر همه فعالیت‌های ثبت‌شده طبق برنامه پیش می‌روند یا به پایان رسیده‌اند.')}
        </section>
        <section class="card card-pad">
          <div class="card-head"><div><h3>وضعیت فعالیت‌ها</h3><p>توزیع فعالیت‌ها بر اساس وضعیت</p></div></div>
          ${total ? statusDonut(projects) : emptyState('folder', 'هنوز فعالیتی ثبت نشده', 'با ثبت اولین فعالیت، نمودار وضعیت اینجا نمایش داده می‌شود.')}
        </section>
      </div>`;
  }

  /* ========================================================================
     ۷) گروه‌بندی‌ها (واحدها / نواحی / رشته‌ها / پیمانکاران)
     ======================================================================== */
  function branchCard(f) {
    const st = franchiseStats(f);
    const gs = gSingular();
    return `<article class="branch-card" style="--bc:${esc(f.color)};--pc:${esc(f.color)}">
      <div class="branch-top">
        <span class="branch-icon">${icon('building', 22)}</span>
        <div>
          <h3>${esc(f.name)}</h3>
          <div class="branch-code">
            <span>${icon('mapPin', 13)} ${esc(f.city || 'موقعیت ثبت نشده')}</span>
            <span>${esc(f.code || '')}</span>
          </div>
        </div>
        <span class="badge no-dot b-teal">${faNum(st.count)} فعالیت</span>
      </div>
      <p class="branch-desc">${esc(f.description || 'بدون توضیحات')}</p>
      <div class="branch-meta">
        <span>${icon('user', 13)} مسئول: ${esc(f.manager || '—')}</span>
        ${f.phone ? `<span>${icon('phone', 13)} ${esc(f.phone)}</span>` : ''}
        ${f.openedAt ? `<span>${icon('calendar', 13)} شروع به کار: ${formatJalali(f.openedAt, { short: true })}</span>` : ''}
      </div>
      <div class="branch-stats">
        <div class="branch-stat"><b>${faNum(st.avgActual)}٪</b><span>پیشرفت واقعی</span></div>
        <div class="branch-stat"><b>${faNum(st.avgPlanned)}٪</b><span>پیشرفت برنامه‌ای</span></div>
        <div class="branch-stat"><b>${faNum(st.count)}</b><span>تعداد فعالیت</span></div>
        <div class="branch-stat ${st.delayed ? 'is-danger' : ''}"><b>${faNum(st.delayed)}</b><span>دارای تأخیر</span></div>
      </div>
      <div class="project-progress-row"><span>انحراف پیشرفت واقعی از برنامه‌ای ${devBadge(st.deviation)}</span><b>${faNum(st.avgActual)}٪ از ${faNum(st.avgPlanned)}٪</b></div>
      <div class="progress lg"><i style="width:${clamp(st.avgActual, 0, 100)}%"></i></div>
      <div class="branch-foot">
        <button type="button" class="btn btn-soft btn-sm" data-action="franchise-projects" data-id="${f.id}" title="مشاهده فعالیت‌های ${esc(f.name)}">${icon('folder', 15)} مشاهده فعالیت‌ها</button>
        <div class="project-actions">
          <button type="button" class="icon-btn sm" data-action="edit-franchise" data-id="${f.id}" title="ویرایش ${esc(gs)}" aria-label="ویرایش ${esc(f.name)}">${icon('edit', 16)}</button>
          <button type="button" class="icon-btn sm danger" data-action="delete-franchise" data-id="${f.id}" title="حذف ${esc(gs)}" aria-label="حذف ${esc(f.name)}">${icon('trash', 16)}</button>
        </div>
      </div>
    </article>`;
  }

  function renderFranchises() {
    const list = state.franchises;
    const withDelay = list.filter((f) => franchiseStats(f).delayed > 0).length;
    const gs = gSingular();
    const gp = gPlural();
    return `<div class="section-head">
        <div><h2>${icon('building', 18)} ${esc(gp)}</h2><p>${faNum(list.length)} ${esc(gs)} • ${faNum(state.projects.length)} فعالیت • ${faNum(withDelay)} ${esc(gs)} دارای فعالیت تأخیردار</p></div>
        <button type="button" class="btn btn-primary" data-action="new-franchise">${icon('plus', 17)}<span>${esc(gs)} جدید</span></button>
      </div>
      ${list.length
        ? `<div class="project-grid">${list.map(branchCard).join('')}</div>`
        : `<div class="card">${emptyState('building', `هنوز ${gIndef()} تعریف نشده است`, `اولین ${gs} را ایجاد کنید تا بتوانید فعالیت‌ها را به آن اختصاص دهید.`, `<button type="button" class="btn btn-primary btn-sm" data-action="new-franchise">${icon('plus', 15)} ایجاد ${esc(gs)}</button>`)}</div>`}`;
  }

  /* ========================================================================
     ۸) مقایسه گروه‌بندی‌ها
     ======================================================================== */
  function renderCompare() {
    const gs = gSingular();
    const gp = gPlural();
    const list = state.franchises.map((f) => ({ f, st: franchiseStats(f) }));
    const head = `<div class="section-head">
      <div><h2>${icon('compare', 18)} مقایسه ${esc(gp)}</h2><p>مقایسه میانگین پیشرفت برنامه‌ای و واقعی، تعداد فعالیت‌ها، تأخیر و وضعیت ${esc(gp)}</p></div>
      <button type="button" class="btn btn-ghost btn-sm" data-action="goto" data-view="franchises">${icon('building', 15)} مدیریت ${esc(gp)}</button>
    </div>`;
    if (!list.length) {
      return `${head}<div class="card">${emptyState('building', `${gs} برای مقایسه وجود ندارد`, `ابتدا حداقل ${gIndef()} و چند فعالیت برای آن تعریف کنید.`, `<button type="button" class="btn btn-primary btn-sm" data-action="new-franchise">${icon('plus', 15)} ایجاد ${esc(gs)}</button>`)}</div>`;
    }

    const overall = progressSummary(state.projects);
    const ranked = list.slice().sort((a, b) => b.st.avgActual - a.st.avgActual || b.st.count - a.st.count);

    const rows = ranked.map(({ f, st }, i) => {
      const chips = PROJECT_STATUSES
        .map((s) => ({ s, c: st.list.filter((p) => p.status === s.id).length }))
        .filter((x) => x.c > 0)
        .map((x) => `<span class="chip">${x.s.label}: ${faNum(x.c)}</span>`)
        .join('') || '<span class="muted">—</span>';
      return `<tr class="${st.delayed ? 'row-delayed' : ''}">
        <td><span class="rank ${i === 0 ? 'top1' : i === 1 ? 'top2' : i === 2 ? 'top3' : ''}">${faNum(i + 1)}</span></td>
        <td><span class="cmp-branch"><span class="dot" style="background:${esc(f.color)}"></span><span>${esc(f.name)}<small>${esc(f.city || '')}${f.code ? ' • ' + esc(f.code) : ''}</small></span></span></td>
        <td>${faNum(st.count)}</td>
        <td class="nowrap">${faNum(st.avgPlanned)}٪</td>
        <td><div class="cmp-bar"><div class="progress" style="--pc:${esc(f.color)}"><i style="width:${clamp(st.avgActual, 0, 100)}%"></i></div><b>${faNum(st.avgActual)}٪</b></div></td>
        <td>${devBadge(st.deviation)}</td>
        <td>${st.delayed ? `<span class="badge b-rose">${faNum(st.delayed)} فعالیت</span>` : '<span class="badge b-green no-dot">بدون تأخیر</span>'}</td>
        <td>${faNum(st.remaining)}</td>
        <td><div class="cmp-status-chips">${chips}</div></td>
      </tr>`;
    }).join('');

    const table = `<div class="card table-wrap">
      <table class="table compare-table">
        <thead><tr><th>رتبه</th><th>${esc(gs)}</th><th>تعداد فعالیت</th><th>میانگین برنامه‌ای</th><th>میانگین واقعی</th><th>انحراف</th><th>دارای تأخیر</th><th>باقیمانده</th><th>ترکیب وضعیت</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td></td><td>مجموع / میانگین کل</td><td>${faNum(overall.total)}</td><td>${faNum(overall.avgPlanned)}٪</td><td>${faNum(overall.avgActual)}٪</td><td>${devBadge(overall.deviation)}</td><td>${faNum(overall.delayed)}</td><td>${faNum(overall.remaining)}</td><td></td></tr></tfoot>
      </table>
    </div>`;

    const cols = list.map(({ f, st }) => {
      const shortName = f.name.length > 16 ? f.name.slice(0, 15) + '…' : f.name;
      return `<div class="cb-col">
        <div class="cb-duo">
          <div class="cb-single" title="میانگین برنامه‌ای: ${faNum(st.avgPlanned)}٪">
            <span class="cb-val">${faNum(st.avgPlanned)}٪</span>
            <div class="cb-track" role="img" aria-label="${esc(f.name)}: میانگین پیشرفت برنامه‌ای ${faNum(st.avgPlanned)} درصد"><div class="cb-fill is-planned" style="height:${clamp(st.avgPlanned, 0, 100)}%"></div></div>
          </div>
          <div class="cb-single" title="میانگین واقعی: ${faNum(st.avgActual)}٪">
            <span class="cb-val">${faNum(st.avgActual)}٪</span>
            <div class="cb-track" role="img" aria-label="${esc(f.name)}: میانگین پیشرفت واقعی ${faNum(st.avgActual)} درصد"><div class="cb-fill" style="height:${clamp(st.avgActual, 0, 100)}%;--cb:${esc(f.color)}"></div></div>
          </div>
        </div>
        <span class="cb-label" title="${esc(f.name)}">${esc(shortName)}</span>
      </div>`;
    }).join('');
    const chart = `<section class="card card-pad">
      <div class="card-head">
        <div><h3>نمودار مقایسه پیشرفت ${esc(gp)}</h3><p>میانگین درصد پیشرفت برنامه‌ای (ستون کنار) و واقعی (ستون رنگی) هر ${esc(gs)}</p></div>
        <span class="chip">${icon('target', 13)} میانگین کل برنامه‌ای ${faNum(overall.avgPlanned)}٪ / واقعی ${faNum(overall.avgActual)}٪</span>
      </div>
      <div class="compare-bars dual">${cols}</div>
    </section>`;

    const breakdown = list.map(({ f, st }) => {
      const items = st.list.slice().sort((a, b) => PROJECT_STATUS_ORDER[a.status] - PROJECT_STATUS_ORDER[b.status] || projectDeviation(a) - projectDeviation(b));
      return `<article class="card breakdown-card" style="--pc:${esc(f.color)}">
        <div class="breakdown-head">
          <span class="dot" style="background:${esc(f.color)}"></span>
          <strong>${esc(f.name)}</strong>
          <span class="chip">${faNum(st.count)} فعالیت</span>
          ${devBadge(st.deviation)}
        </div>
        ${items.length
          ? `<div class="breakdown-list">${items.map((p) => {
              const stt = PROJECT_STATUS_MAP[p.status] || PROJECT_STATUS_MAP.notstarted;
              return `<div class="breakdown-item bd-act ${isDelayed(p) ? 'is-delayed' : ''}">
                <span class="name" title="${esc(p.title)}">${esc(p.title)}</span>
                <span class="badge no-dot b-${stt.badge}">${stt.label}</span>
                <span class="bd-vals" title="برنامه‌ای / واقعی">${faNum(p.plannedProgress)}٪ ← <b>${faNum(p.actualProgress)}٪</b></span>
                ${devBadge(projectDeviation(p))}
              </div>`;
            }).join('')}</div>`
          : `<div class="muted" style="font-size:12px">هنوز فعالیتی برای این ${esc(gs)} ثبت نشده است.</div>`}
      </article>`;
    }).join('');

    return `${head}
      <div class="compare-stack">${table}${chart}</div>
      <div class="section-head" style="margin-top:4px"><div><h3 style="font-size:14.5px;font-weight:800">جزئیات فعالیت‌های هر ${esc(gs)}</h3><p>مقایسه پیشرفت برنامه‌ای و واقعی هر فعالیت؛ فعالیت‌های دارای تأخیر با رنگ قرمز مشخص شده‌اند.</p></div></div>
      <div class="breakdown-grid">${breakdown}</div>`;
  }

  /* ========================================================================
     ۹) فعالیت‌ها
     ======================================================================== */
  function hasProjectFilter() {
    const f = ui.projectFilters;
    return !!(f.q.trim() || f.franchise !== 'all' || f.discipline !== 'all' || f.contractor !== 'all' || f.status !== 'all');
  }

  function filteredProjects() {
    const f = ui.projectFilters;
    const q = normalizeFaText(f.q);
    return state.projects
      .filter((p) => {
        if (f.franchise !== 'all' && p.franchiseId !== f.franchise) return false;
        if (f.discipline !== 'all' && p.discipline !== f.discipline) return false;
        if (f.contractor !== 'all' && p.contractor !== f.contractor) return false;
        if (f.status !== 'all' && p.status !== f.status) return false;
        if (q) {
          const fr = getFranchise(p.franchiseId);
          const hay = normalizeFaText([p.title, p.description, p.contractor, p.manager, disciplineLabel(p.discipline), fr ? fr.name : '', fr ? fr.city : ''].join(' '));
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const so = PROJECT_STATUS_ORDER[a.status] - PROJECT_STATUS_ORDER[b.status];
        if (so) return so;
        const da = isDelayed(a) ? 0 : 1;
        const db = isDelayed(b) ? 0 : 1;
        if (da !== db) return da - db;
        return (a.plannedEnd || '9999-12-31').localeCompare(b.plannedEnd || '9999-12-31');
      });
  }

  function projectToolbar() {
    const f = ui.projectFilters;
    const gs = gSingular();
    const gp = gPlural();
    const groupOpts = [{ value: 'all', label: `همه ${gp}` }, ...state.franchises.map((x) => ({ value: x.id, label: x.name }))];
    const discOpts = [{ value: 'all', label: 'همه رشته‌های کاری' }, ...disciplineList().map((d) => ({ value: d.id, label: d.label }))];
    const contractorOpts = [{ value: 'all', label: 'همه پیمانکاران' }, ...allContractors().map((c) => ({ value: c, label: c }))];
    if (f.contractor !== 'all' && !contractorOpts.some((o) => o.value === f.contractor)) contractorOpts.push({ value: f.contractor, label: f.contractor });
    const statusOpts = [{ value: 'all', label: 'همه وضعیت‌ها' }, ...PROJECT_STATUSES.map((s) => ({ value: s.id, label: s.label }))];
    const options = (items, selected) => items.map((o) => `<option value="${esc(o.value)}" ${o.value === selected ? 'selected' : ''}>${esc(o.label)}</option>`).join('');

    return `<div class="card page-toolbar act-toolbar">
      <div class="search-box"><span data-icon="search"></span><input id="project-search" class="input" type="search" placeholder="جستجو در عنوان، پیمانکار، مسئول، ${esc(gs)}…" value="${esc(f.q)}" data-input="1" data-pfilter="q" autocomplete="off" aria-label="جستجوی فعالیت‌ها"></div>
      <div class="select-wrap"><span data-icon="building"></span><select class="input" data-pfilter="franchise" aria-label="فیلتر بر اساس ${esc(gs)}">${options(groupOpts, f.franchise)}</select></div>
      <div class="select-wrap"><span data-icon="activity"></span><select class="input" data-pfilter="discipline" aria-label="فیلتر بر اساس رشته‌ی کاری">${options(discOpts, f.discipline)}</select></div>
      <div class="select-wrap"><span data-icon="users"></span><select class="input" data-pfilter="contractor" aria-label="فیلتر بر اساس پیمانکار">${options(contractorOpts, f.contractor)}</select></div>
      <div class="select-wrap"><span data-icon="circle"></span><select class="input" data-pfilter="status" aria-label="فیلتر بر اساس وضعیت">${options(statusOpts, f.status)}</select></div>
      ${hasProjectFilter() ? `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-project-filters">${icon('x', 14)} پاک کردن فیلترها</button>` : ''}
    </div>`;
  }

  function projectCard(p) {
    const f = getFranchise(p.franchiseId);
    const d = disciplineOf(p.discipline);
    const st = PROJECT_STATUS_MAP[p.status] || PROJECT_STATUS_MAP.notstarted;
    const delayed = isDelayed(p);
    const dev = projectDeviation(p);
    const ts = projectTasks(p.id);
    const clTotal = ts.reduce((acc, t) => acc + t.checklist.length, 0);
    const clDone = ts.reduce((acc, t) => acc + t.checklist.filter((c) => c.done).length, 0);
    const actualText = p.actualStart
      ? `${formatJalali(p.actualStart, { short: true })} تا ${p.actualEnd ? formatJalali(p.actualEnd, { short: true }) : (p.status === 'done' ? 'تکمیل' : 'ادامه دارد')}`
      : 'هنوز شروع نشده';

    return `<article class="project-card act-card ${delayed ? 'is-delayed' : ''}" style="--pc:${esc(d.color)}">
      <div class="project-top">
        <span class="project-icon" title="${esc(d.label)}">${icon('hardHat', 21)}</span>
        <div class="act-badges">
          ${delayed ? `<span class="badge b-rose">${icon('alert', 12)} دارای تأخیر</span>` : ''}
          <span class="badge b-${st.badge}">${st.label}</span>
        </div>
      </div>
      <div>
        <h3>${esc(p.title)}</h3>
        <p class="project-desc">${esc(p.description || 'بدون توضیحات')}</p>
      </div>
      <div class="project-meta">
        ${branchChip(f)}
        ${disciplineChip(p.discipline)}
        ${p.contractor ? `<span>${icon('users', 14)} ${esc(p.contractor)}</span>` : ''}
        <span>${icon('user', 14)} ${esc(p.manager || 'بدون مسئول')}</span>
      </div>
      <div class="act-dates">
        <div><span>${icon('calendar', 13)} برنامه‌ای</span><b>${formatJalali(p.plannedStart, { short: true })} تا ${formatJalali(p.plannedEnd, { short: true })}</b></div>
        <div><span>${icon('clock', 13)} واقعی</span><b>${esc(actualText)}</b></div>
      </div>
      <div class="act-progress">
        <div class="ap-row">
          <span class="ap-label">پیشرفت برنامه‌ای</span>
          <div class="progress is-planned"><i style="width:${clamp(p.plannedProgress, 0, 100)}%"></i></div>
          <b>${faNum(p.plannedProgress)}٪</b>
        </div>
        <div class="ap-row">
          <span class="ap-label">پیشرفت واقعی</span>
          <div class="progress is-actual"><i style="width:${clamp(p.actualProgress, 0, 100)}%"></i></div>
          <b>${faNum(p.actualProgress)}٪</b>
        </div>
        <div class="ap-dev">انحراف خودکار: ${devBadge(dev)}${delayed ? '<span class="ap-warn">نیازمند پیگیری</span>' : ''}</div>
      </div>
      <div class="project-foot">
        <div class="act-foot-left">
          ${projectDuePill(p)}
          ${ts.length ? `<span class="chip">${icon('tasks', 12)} ${faNum(ts.length)} وظیفه${clTotal ? ` • ${faNum(clDone)} از ${faNum(clTotal)} مورد` : ''}</span>` : ''}
        </div>
        <div class="project-actions">
          <button type="button" class="btn btn-soft btn-sm" data-action="project-tasks" data-id="${p.id}" title="وظایف ${esc(p.title)}">${icon('tasks', 15)} وظایف</button>
          <button type="button" class="icon-btn sm" data-action="edit-project" data-id="${p.id}" title="ویرایش فعالیت" aria-label="ویرایش ${esc(p.title)}">${icon('edit', 16)}</button>
          <button type="button" class="icon-btn sm danger" data-action="delete-project" data-id="${p.id}" title="حذف فعالیت" aria-label="حذف ${esc(p.title)}">${icon('trash', 16)}</button>
        </div>
      </div>
    </article>`;
  }

  function renderProjects() {
    const list = filteredProjects();
    const sm = progressSummary(state.projects);
    const filtered = hasProjectFilter();
    const gs = gSingular();
    return `<div class="section-head">
        <div><h2>${icon('hardHat', 18)} فعالیت‌ها</h2><p>${faNum(sm.total)} فعالیت • ${faNum(sm.active)} در حال انجام • ${faNum(sm.delayed)} دارای تأخیر • ${faNum(sm.remaining)} باقیمانده</p></div>
        <button type="button" class="btn btn-primary" data-action="new-project">${icon('plus', 17)}<span>فعالیت جدید</span></button>
      </div>
      ${projectToolbar()}
      <div class="results-note">نمایش <b>${faNum(list.length)}</b> از <b>${faNum(state.projects.length)}</b> فعالیت${filtered ? ' (فیلترشده)' : ''}</div>
      ${list.length
        ? `<div class="project-grid">${list.map(projectCard).join('')}</div>`
        : (state.projects.length
            ? `<div class="card">${emptyState('inbox', 'فعالیتی با این فیلترها پیدا نشد', `عبارت جستجو یا فیلترهای ${gs}، رشته‌ی کاری، پیمانکار و وضعیت را تغییر دهید.`, `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-project-filters">${icon('refresh', 15)} پاک کردن فیلترها</button>`)}</div>`
            : `<div class="card">${emptyState('hardHat', 'هنوز فعالیتی تعریف نشده است', `اولین فعالیت احداث را ایجاد کنید، آن را به ${gIndef()} اختصاص دهید و تاریخ‌ها، پیمانکار و درصد پیشرفت آن را مشخص کنید.`, `<button type="button" class="btn btn-primary btn-sm" data-action="new-project">${icon('plus', 15)} ایجاد فعالیت</button>`)}</div>`)}`;
  }

  /* ========================================================================
     ۹.۱) نمای گانت فعالیت‌ها
     ======================================================================== */
  function renderGantt() {
    const gs = gSingular();
    const all = state.projects;
    const list = filteredProjects().slice().sort((a, b) => (a.plannedStart || '9999-12-31').localeCompare(b.plannedStart || '9999-12-31') || (a.plannedEnd || '').localeCompare(b.plannedEnd || ''));
    const head = `<div class="section-head">
      <div><h2>${icon('gantt', 18)} نمودار گانت فعالیت‌ها</h2><p>${faNum(list.length)} فعالیت${list.length !== all.length ? ` از ${faNum(all.length)}` : ''} • بازه زمانی برنامه‌ای در برابر اجرای واقعی</p></div>
      <button type="button" class="btn btn-primary" data-action="new-project">${icon('plus', 17)}<span>فعالیت جدید</span></button>
    </div>`;
    if (!all.length) {
      return `${head}<div class="card">${emptyState('gantt', 'هنوز فعالیتی برای نمایش در گانت نیست', `پس از ثبت فعالیت‌ها به‌همراه تاریخ شروع و پایان برنامه‌ای، میله‌های زمانی اینجا نمایش داده می‌شوند.`, `<button type="button" class="btn btn-primary btn-sm" data-action="new-project">${icon('plus', 15)} ایجاد فعالیت</button>`)}</div>`;
    }

    const toolbar = projectToolbar();
    if (!list.length) {
      return `${head}${toolbar}<div class="card">${emptyState('inbox', 'فعالیتی با این فیلترها پیدا نشد', `عبارت جستجو یا فیلترهای ${gs}، رشته‌ی کاری، پیمانکار و وضعیت را تغییر دهید.`, `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-project-filters">${icon('refresh', 15)} پاک کردن فیلترها</button>`)}</div>`;
    }

    const DAY = 86400000;
    const todayIso = todayISO();
    const todayMs = parseISO(todayIso).getTime();
    let minMs = Infinity;
    let maxMs = -Infinity;
    const addDate = (iso) => {
      if (!validDateStr(iso)) return;
      const t = parseISO(iso).getTime();
      if (t < minMs) minMs = t;
      if (t > maxMs) maxMs = t;
    };
    list.forEach((p) => { addDate(p.plannedStart); addDate(p.plannedEnd); addDate(p.actualStart); addDate(p.actualEnd); });
    if (!Number.isFinite(minMs)) { minMs = todayMs - 15 * DAY; maxMs = todayMs + 15 * DAY; }
    minMs = Math.min(minMs, todayMs) - 2 * DAY;
    maxMs = Math.max(maxMs, todayMs) + 2 * DAY;
    if (maxMs <= minMs) maxMs = minMs + 10 * DAY;
    const range = { start: minMs, end: maxMs };
    const span = range.end - range.start;
    const pctOf = (t) => ((t - range.start) / span) * 100;
    const todayX = clamp(pctOf(todayMs), 0, 100);
    const todayLabelX = clamp(todayX, 6, 94);

    const barGeo = (sIso, eIso) => {
      const s = parseISO(sIso).getTime();
      const e = Math.max(parseISO(eIso).getTime(), s + DAY);
      const left = clamp(pctOf(s), 0, 100);
      const right = clamp(pctOf(e), 0, 100);
      return { left, width: Math.max(right - left, 0.7) };
    };

    // سرستون ماه‌های شمسی
    const sd = new Date(range.start);
    const startJ = toJalaali(sd.getFullYear(), sd.getMonth() + 1, sd.getDate());
    let jy = startJ.jy;
    let jm = startJ.jm;
    const segments = [];
    for (let i = 0; i < 120; i++) {
      const g1 = jalaaliToGregorian(jy, jm, 1);
      const ms1 = new Date(g1.gy, g1.gm - 1, g1.gd).getTime();
      let njm = jm + 1;
      let njy = jy;
      if (njm > 12) { njm = 1; njy += 1; }
      const g2 = jalaaliToGregorian(njy, njm, 1);
      const ms2 = new Date(g2.gy, g2.gm - 1, g2.gd).getTime();
      const s = Math.max(ms1, range.start);
      const e = Math.min(ms2, range.end);
      if (e > s) {
        segments.push({ label: `${J_MONTHS[jm - 1]} ${faYear(jy)}`, left: pctOf(s), width: pctOf(e) - pctOf(s) });
      }
      if (ms2 >= range.end) break;
      jy = njy;
      jm = njm;
    }
    const monthsHtml = segments.map((s) => `<span class="gantt-month" style="left:${s.left.toFixed(2)}%;width:${s.width.toFixed(2)}%">${esc(s.label)}</span>`).join('');

    const rows = list.map((p) => {
      const f = getFranchise(p.franchiseId);
      const d = disciplineOf(p.discipline);
      const st = PROJECT_STATUS_MAP[p.status] || PROJECT_STATUS_MAP.notstarted;
      const delayed = isDelayed(p);
      const hasPlanned = validDateStr(p.plannedStart) && validDateStr(p.plannedEnd);
      const plannedEndIso = validDateStr(p.plannedEnd) ? p.plannedEnd : (validDateStr(p.plannedStart) ? p.plannedStart : '');
      const actualStart = validDateStr(p.actualStart) ? p.actualStart : '';
      let actualEnd = validDateStr(p.actualEnd) ? p.actualEnd : '';
      if (actualStart && !actualEnd) actualEnd = todayIso;
      if (actualStart && actualEnd < actualStart) actualEnd = actualStart;
      const pg = hasPlanned ? barGeo(p.plannedStart, plannedEndIso) : null;
      const ag = actualStart ? barGeo(actualStart, actualEnd) : null;
      const fColor = f ? f.color : '#0d9488';

      return `<div class="gantt-row ${delayed ? 'is-delayed' : ''}">
        <button type="button" class="gantt-info" data-action="edit-project" data-id="${p.id}" title="ویرایش ${esc(p.title)}">
          <span class="gi-title"><span class="dot" style="background:${esc(d.color)}"></span>${esc(p.title)}</span>
          <span class="gi-sub">${esc(f ? f.name : 'بدون ' + gs)} • ${esc(d.label)}${p.contractor ? ` • ${esc(p.contractor)}` : ''}</span>
          <span class="gi-tags">
            <span class="badge no-dot b-${st.badge}">${st.label}</span>
            ${delayed ? '<span class="badge no-dot b-rose">دارای تأخیر</span>' : ''}
            <span class="chip">واقعی ${faNum(p.actualProgress)}٪ / برنامه‌ای ${faNum(p.plannedProgress)}٪</span>
          </span>
        </button>
        <div class="gantt-track">
          <span class="gantt-today" style="left:${todayX.toFixed(2)}%"></span>
          ${pg ? `<span class="gantt-bar bar-planned" style="left:${pg.left.toFixed(2)}%;width:${pg.width.toFixed(2)}%" title="برنامه‌ای: ${formatJalali(p.plannedStart)} تا ${formatJalali(plannedEndIso)} • ${faNum(p.plannedProgress)}٪"><i>برنامه‌ای ${faNum(p.plannedProgress)}٪</i></span>` : ''}
          ${ag
            ? `<span class="gantt-bar bar-actual ${delayed ? 'is-delayed' : ''}" style="left:${ag.left.toFixed(2)}%;width:${ag.width.toFixed(2)}%;--pc:${esc(fColor)}" title="واقعی: ${formatJalali(actualStart)} تا ${p.actualEnd ? formatJalali(actualEnd) : 'امروز'} • ${faNum(p.actualProgress)}٪"><i>${faNum(p.actualProgress)}٪</i></span>`
            : (pg ? `<span class="gantt-nostart" style="left:${pg.left.toFixed(2)}%" title="هنوز شروع نشده">شروع نشده</span>` : '')}
        </div>
      </div>`;
    }).join('');

    const card = `<section class="card card-pad gantt-card">
      <div class="gantt-scroll">
        <div class="gantt-inner">
          <div class="gantt-head">
            <div class="gantt-corner">${icon('gantt', 15)} فعالیت / زمان</div>
            <div class="gantt-months">
              ${monthsHtml}
              <span class="gantt-head-today" style="left:${todayLabelX.toFixed(2)}%">امروز</span>
            </div>
          </div>
          <div class="gantt-body">${rows}</div>
        </div>
      </div>
      <div class="gantt-legend">
        <span><i class="gl planned"></i> بازه برنامه‌ای</span>
        <span><i class="gl actual"></i> بازه واقعی</span>
        <span><i class="gl delayed"></i> فعالیت دارای تأخیر</span>
        <span><i class="gl today-line"></i> امروز (${formatJalali(todayIso)})</span>
        <span class="muted">بازه نمایش: ${formatJalali(isoOf(new Date(range.start)))} تا ${formatJalali(isoOf(new Date(range.end)))}</span>
      </div>
    </section>`;

    return `${head}${toolbar}${card}`;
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
            ${p ? `<span class="proj-chip"><i class="dot" style="background:${esc(p ? disciplineOf(p.discipline).color : '#94a3b8')}"></i><span>${esc(p.title)}</span></span>` : ''}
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
    const gs = gSingular();
    const gp = gPlural();
    const hasFilter = !!(f.q.trim() || f.franchise !== 'all' || f.project !== 'all' || f.status !== 'all');
    const franchiseOpts = [{ value: 'all', label: `همه ${gp}` }, ...state.franchises.map((x) => ({ value: x.id, label: x.name }))];
    const projectOpts = [{ value: 'all', label: 'همه فعالیت‌ها' }, ...state.projects.filter((p) => f.franchise === 'all' || p.franchiseId === f.franchise).map((p) => ({ value: p.id, label: p.title }))];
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
        <div class="select-wrap"><span data-icon="building"></span><select class="input" data-tfilter="franchise" aria-label="فیلتر بر اساس ${esc(gs)}">${options(franchiseOpts, f.franchise)}</select></div>
        <div class="select-wrap"><span data-icon="hardHat"></span><select class="input" data-tfilter="project" aria-label="فیلتر بر اساس فعالیت">${options(projectOpts, f.project)}</select></div>
        <div class="select-wrap"><span data-icon="circle"></span><select class="input" data-tfilter="status" aria-label="فیلتر بر اساس وضعیت">${options(statusOpts, f.status)}</select></div>
        ${hasFilter ? `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-task-filters">${icon('x', 14)} پاک کردن فیلترها</button>` : ''}
      </div>
      <div class="results-note">نمایش <b>${faNum(list.length)}</b> از <b>${faNum(state.tasks.length)}</b> وظیفه${hasFilter ? ' (فیلترشده)' : ''}</div>
      ${list.length
        ? `<div class="task-cards">${list.map(taskCard).join('')}</div>`
        : (state.tasks.length
            ? `<div class="card">${emptyState('inbox', 'وظیفه‌ای با این فیلترها پیدا نشد', `عبارت جستجو یا فیلتر ${gs}، فعالیت و وضعیت را تغییر دهید.`, `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-task-filters">${icon('refresh', 15)} پاک کردن فیلترها</button>`)}</div>`
            : `<div class="card">${emptyState('tasks', 'هنوز وظیفه‌ای ثبت نشده است', 'برای هر فعالیت وظیفه تعریف کنید و مراحل انجام آن را به‌صورت چک‌لیست بنویسید.', `<button type="button" class="btn btn-primary btn-sm" data-action="new-task">${icon('plus', 15)} ایجاد وظیفه</button>`)}</div>`)}`;
  }

  /* ========================================================================
     ۱۰.۱) پیگیری اقدامات
     ======================================================================== */
  function hasFollowUpFilter() {
    const f = ui.followUpFilters;
    return !!(f.q.trim() || f.franchise !== 'all' || f.discipline !== 'all' || f.actionStatus !== 'all' || f.due !== 'all');
  }

  function followUpCounts() {
    const counts = { total: state.projects.length, open: 0, following: 0, overdue: 0, closed: 0, dueOverdue: 0 };
    state.projects.forEach((p) => {
      const st = actionStatusOf(p).id;
      counts[st] = (counts[st] || 0) + 1;
      if (followUpDueState(p).key === 'overdue') counts.dueOverdue += 1;
    });
    return counts;
  }

  function filteredFollowUps() {
    const f = ui.followUpFilters;
    const q = normalizeFaText(f.q);
    return state.projects
      .filter((p) => {
        const st = actionStatusOf(p);
        if (f.franchise !== 'all' && p.franchiseId !== f.franchise) return false;
        if (f.discipline !== 'all' && p.discipline !== f.discipline) return false;
        if (f.actionStatus !== 'all' && st.id !== f.actionStatus) return false;
        if (f.due !== 'all') {
          const due = followUpDueState(p).key;
          if (f.due === 'overdue' && due !== 'overdue') return false;
          if (f.due === 'soon' && due !== 'today' && due !== 'soon') return false;
          if (f.due === 'none' && due !== 'none') return false;
        }
        if (q) {
          const fr = getFranchise(p.franchiseId);
          const hay = normalizeFaText([
            p.title, p.description, p.contractor, p.manager, p.followUpRef, p.lastAction,
            disciplineLabel(p.discipline), fr ? fr.name : '', fr ? fr.city : '', st.label,
          ].join(' '));
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const sa = actionStatusOf(a).id;
        const sb = actionStatusOf(b).id;
        const so = ACTION_STATUS_ORDER[sa] - ACTION_STATUS_ORDER[sb];
        if (so) return so;
        const da = a.followUpDate || '9999-12-31';
        const db = b.followUpDate || '9999-12-31';
        if (da !== db) return da.localeCompare(db);
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });
  }

  function followUpDueCell(p) {
    if (!p.followUpDate) return '<span class="muted">—</span>';
    const due = followUpDueState(p);
    let note = '';
    if (due.key === 'overdue') note = `${faNum(due.days)} روز گذشته`;
    else if (due.key === 'today') note = 'امروز';
    else if (due.key === 'soon') note = `${faNum(due.days)} روز مانده`;
    else if (due.key === 'later') note = `${faNum(due.days)} روز دیگر`;
    return `<span class="fu-date">${icon('calendar', 13)} ${formatJalali(p.followUpDate)}</span>${note ? `<small class="fu-date-note is-${due.key}">${note}</small>` : ''}`;
  }

  function followUpStatCard(id, label, count, note, iconName, tone, active) {
    return `<button type="button" class="fu-stat tone-${tone} ${active ? 'is-active' : ''}" data-action="fu-quick-filter" data-status="${id}" aria-pressed="${active ? 'true' : 'false'}">
      <span class="fu-stat-icon">${icon(iconName, 19)}</span>
      <span class="fu-stat-body">
        <span class="fu-stat-label">${esc(label)}</span>
        <strong>${faNum(count)}</strong>
        <small>${esc(note)}</small>
      </span>
    </button>`;
  }

  function renderFollowups() {
    const f = ui.followUpFilters;
    const gs = gSingular();
    const gp = gPlural();
    const list = filteredFollowUps();
    const counts = followUpCounts();
    const hasFilter = hasFollowUpFilter();
    const options = (items, selected) => items.map((o) => `<option value="${esc(o.value)}" ${o.value === selected ? 'selected' : ''}>${esc(o.label)}</option>`).join('');

    const groupOpts = [{ value: 'all', label: `همه ${gp}` }, ...state.franchises.map((x) => ({ value: x.id, label: x.name }))];
    const discOpts = [{ value: 'all', label: 'همه رشته‌های کاری' }, ...disciplineList().map((d) => ({ value: d.id, label: d.label }))];
    const statusOpts = [{ value: 'all', label: 'همه وضعیت‌های اقدام' }, ...ACTION_STATUSES.map((s) => ({ value: s.id, label: s.label }))];
    const dueOpts = [
      { value: 'all', label: 'همه وضعیت‌های زمانی' },
      { value: 'overdue', label: 'پیگیری سررسید گذشته' },
      { value: 'soon', label: 'پیگیری تا ۷ روز آینده' },
      { value: 'none', label: 'بدون تاریخ پیگیری' },
    ];

    const cards = [
      followUpStatCard('all', 'همه اقدامات', counts.total, `${faNum(counts.total - counts.closed)} مورد باز یا در پیگیری`, 'clipboardCheck', 'teal', f.actionStatus === 'all'),
      followUpStatCard('open', 'باز', counts.open, 'در انتظار شروع پیگیری', 'inbox', 'slate', f.actionStatus === 'open'),
      followUpStatCard('following', 'در حال پیگیری', counts.following, 'در دست پیگیری', 'activity', 'blue', f.actionStatus === 'following'),
      followUpStatCard('overdue', 'معوق', counts.overdue, counts.dueOverdue ? `${faNum(counts.dueOverdue)} مورد با تاریخ پیگیری گذشته` : 'نیازمند پیگیری فوری', 'alert', 'rose', f.actionStatus === 'overdue'),
      followUpStatCard('closed', 'بسته‌شده', counts.closed, 'اقدامات خاتمه‌یافته', 'checkCircle', 'green', f.actionStatus === 'closed'),
    ].join('');

    const head = `<div class="section-head">
        <div><h2>${icon('clipboardCheck', 18)} پیگیری اقدامات</h2><p>${faNum(counts.total)} اقدام • ${faNum(counts.open)} باز • ${faNum(counts.following)} در حال پیگیری • ${faNum(counts.overdue)} معوق • ${faNum(counts.closed)} بسته‌شده</p></div>
        <div class="section-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-action="goto" data-view="projects">${icon('hardHat', 15)} فعالیت‌ها</button>
          <button type="button" class="btn btn-primary" data-action="new-project">${icon('plus', 17)}<span>فعالیت جدید</span></button>
        </div>
      </div>
      <div class="fu-stats" role="group" aria-label="خلاصه و فیلتر سریع وضعیت اقدام">${cards}</div>
      <div class="card page-toolbar fu-toolbar">
        <div class="search-box"><span data-icon="search"></span><input id="followup-search" class="input" type="search" placeholder="جستجو در شرح، مرجع پیگیری، مسئول، آخرین اقدام…" value="${esc(f.q)}" data-input="1" data-fufilter="q" autocomplete="off" aria-label="جستجوی پیگیری اقدامات"></div>
        <div class="select-wrap"><span data-icon="building"></span><select class="input" data-fufilter="franchise" aria-label="فیلتر بر اساس ${esc(gs)}">${options(groupOpts, f.franchise)}</select></div>
        <div class="select-wrap"><span data-icon="activity"></span><select class="input" data-fufilter="discipline" aria-label="فیلتر بر اساس رشته‌ی کاری">${options(discOpts, f.discipline)}</select></div>
        <div class="select-wrap"><span data-icon="circle"></span><select class="input" data-fufilter="actionStatus" aria-label="فیلتر بر اساس وضعیت اقدام">${options(statusOpts, f.actionStatus)}</select></div>
        <div class="select-wrap"><span data-icon="clock"></span><select class="input" data-fufilter="due" aria-label="فیلتر بر اساس وضعیت زمانی پیگیری">${options(dueOpts, f.due)}</select></div>
        ${hasFilter ? `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-followup-filters">${icon('x', 14)} پاک کردن فیلترها</button>` : ''}
      </div>
      <div class="results-note">نمایش <b>${faNum(list.length)}</b> از <b>${faNum(state.projects.length)}</b> اقدام${hasFilter ? ' (فیلترشده)' : ''}${counts.dueOverdue ? ` • <b class="fu-note-danger">${faNum(counts.dueOverdue)}</b> مورد با تاریخ پیگیری گذشته` : ''}</div>`;

    if (!state.projects.length) {
      return `${head}<div class="card">${emptyState('clipboardCheck', 'هنوز اقدامی برای پیگیری ثبت نشده است', `ابتدا یک فعالیت ایجاد کنید و در فرم آن وضعیت اقدام، تاریخ پیگیری، مرجع پیگیری و آخرین اقدام را وارد نمایید.`, `<button type="button" class="btn btn-primary btn-sm" data-action="new-project">${icon('plus', 15)} ایجاد فعالیت</button>`)}</div>`;
    }

    if (!list.length) {
      return `${head}<div class="card">${emptyState('inbox', 'اقدامی با این فیلترها پیدا نشد', `عبارت جستجو یا فیلترهای ${gs}، رشته‌ی کاری، وضعیت اقدام و وضعیت زمانی پیگیری را تغییر دهید.`, `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-followup-filters">${icon('refresh', 15)} پاک کردن فیلترها</button>`)}</div>`;
    }

    const rows = list.map((p) => {
      const fr = getFranchise(p.franchiseId);
      const st = actionStatusOf(p);
      return `<tr class="${st.id === 'closed' ? 'fu-row-closed' : ''}">
        <td class="fu-td-title">
          <button type="button" class="fu-title-btn" data-action="edit-action" data-id="${p.id}" title="ثبت پیگیری برای «${esc(p.title)}»">${esc(p.title)}</button>
          ${p.description ? `<p class="fu-desc" title="${esc(p.description)}">${esc(p.description)}</p>` : ''}
        </td>
        <td><div class="fu-tags">${disciplineChip(p.discipline)}${branchChip(fr)}</div></td>
        <td class="fu-td-person">
          ${p.manager ? `<span class="assignee-cell">${avatar(p.manager, 'sm')}<span>${esc(p.manager)}</span></span>` : '<span class="muted">—</span>'}
          ${p.contractor ? `<small class="fu-contractor" title="${esc(p.contractor)}">${esc(p.contractor)}</small>` : ''}
        </td>
        <td class="fu-td-ref">${p.followUpRef ? `<span class="fu-ref">${icon('user', 13)} ${esc(p.followUpRef)}</span>` : '<span class="muted">—</span>'}</td>
        <td><span class="badge b-${st.badge}">${st.label}</span></td>
        <td class="fu-td-date">${followUpDueCell(p)}</td>
        <td class="fu-td-last">${p.lastAction ? `<span title="${esc(p.lastAction)}">${esc(p.lastAction)}</span>` : '<span class="muted">اقدامی ثبت نشده</span>'}</td>
        <td class="fu-td-date">${p.updatedAt ? `<span class="fu-date">${icon('clock', 13)} ${formatJalali(p.updatedAt)}</span>` : '<span class="muted">—</span>'}</td>
        <td>
          <div class="fu-actions">
            <button type="button" class="btn btn-soft btn-sm" data-action="edit-action" data-id="${p.id}" title="ثبت پیگیری اقدام">${icon('activity', 15)} ثبت پیگیری</button>
            <button type="button" class="icon-btn sm" data-action="edit-project" data-id="${p.id}" title="ویرایش فعالیت" aria-label="ویرایش ${esc(p.title)}">${icon('edit', 16)}</button>
            <button type="button" class="icon-btn sm danger" data-action="delete-project" data-id="${p.id}" title="حذف فعالیت" aria-label="حذف ${esc(p.title)}">${icon('trash', 16)}</button>
          </div>
        </td>
      </tr>`;
    }).join('');

    const table = `<div class="card fu-table-card">
      <div class="fu-table-wrap" tabindex="0" role="region" aria-label="جدول پیگیری اقدامات">
        <table class="table fu-table">
          <thead><tr>
            <th>شرح</th>
            <th>رشته / گروه</th>
            <th>مسئول</th>
            <th>مرجع پیگیری</th>
            <th>وضعیت اقدام</th>
            <th>تاریخ پیگیری</th>
            <th>آخرین اقدام انجام‌شده</th>
            <th>تاریخ بروزرسانی</th>
            <th>عملیات</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;

    return `${head}${table}`;
  }

  /* ========================================================================
     ۱۱) تنظیمات و داده‌ها
     ======================================================================== */
  function renderSettings() {
    const theme = currentTheme();
    const gs = gSingular();
    const gp = gPlural();
    const gl = groupLabel();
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
    const activePreset = GROUP_LABEL_PRESETS.find((p) => p.singular === gl.singular && p.plural === gl.plural) || null;
    const autoBackup = readAutoBackupInfo();

    const presetsHtml = GROUP_LABEL_PRESETS.map((p) => {
      const active = activePreset && activePreset.singular === p.singular && activePreset.plural === p.plural;
      return `<button type="button" class="preset-btn ${active ? 'active' : ''}" data-action="set-group-preset" data-singular="${esc(p.singular)}" data-plural="${esc(p.plural)}" aria-pressed="${active ? 'true' : 'false'}">
        <b>${esc(p.singular)}</b><small>${esc(p.plural)}</small>
      </button>`;
    }).join('');

    const csvCols = [
      'عنوان فعالیت *', gs, 'رشته کاری', 'پیمانکار', 'مسئول',
      'تاریخ شروع برنامه‌ای', 'تاریخ پایان برنامه‌ای', 'تاریخ شروع واقعی', 'تاریخ پایان واقعی',
      'پیشرفت برنامه‌ای', 'پیشرفت واقعی', 'وضعیت', 'وضعیت اقدام',
      'تاریخ پیگیری', 'مرجع پیگیری‌کننده', 'آخرین اقدام انجام‌شده', 'تاریخ بروزرسانی', 'توضیحات',
    ].map((c) => `<span class="chip">${esc(c)}</span>`).join('');

    return `<div class="section-head">
        <div><h2>${icon('settings', 18)} تنظیمات و داده‌ها</h2><p>نام گروه‌بندی، ظاهر، پشتیبان‌گیری JSON، واردسازی هوشمند Excel و CSV و نصب آفلاین</p></div>
      </div>
      <div class="settings-grid">
      <section class="card card-pad settings-card settings-wide" id="group-label-card">
        <h3>${icon('tag', 18)} نام گروه‌بندی</h3>
        <p>فعالیت‌ها در این داشبورد بر اساس «${esc(gs)}» گروه‌بندی می‌شوند. یکی از گزینه‌های آماده را انتخاب کنید یا نام دلخواه خود را وارد نمایید؛ این نام در همه‌ی فرم‌ها، فیلترها، نمودارها، کارت‌ها و عنوان‌ها نمایش داده می‌شود.</p>
        <div class="preset-row" role="group" aria-label="انتخاب نام گروه‌بندی">
          ${presetsHtml}
        </div>
        <form id="group-label-form" class="gl-form" novalidate>
          <div class="gl-fields">
            <div class="field">
              <label for="gl-singular">نام مفرد <span class="req">*</span></label>
              <input class="input" id="gl-singular" name="singular" type="text" maxlength="30" value="${esc(gl.singular)}" placeholder="مثلاً واحد" autocomplete="off">
              <span class="field-error" id="gl-singular-err"></span>
            </div>
            <div class="field">
              <label for="gl-plural">نام جمع</label>
              <input class="input" id="gl-plural" name="plural" type="text" maxlength="30" value="${esc(gl.plural)}" placeholder="مثلاً واحدها" autocomplete="off">
              <span class="field-error" id="gl-plural-err"></span>
            </div>
            <button type="submit" class="btn btn-primary gl-save">${icon('check', 16)} ذخیره نام</button>
          </div>
          <p class="gl-preview" id="gl-preview">پیش‌نمایش: «${esc(gs)} جدید» • «${esc(gp)}» • «افزودن ${esc(gs)}» • «مقایسه ${esc(gp)}»</p>
          <p class="gl-note">${icon('info', 15)} اگر «نام جمع» را خالی بگذارید، به‌صورت خودکار از روی نام مفرد ساخته می‌شود (مثلاً واحد ← واحدها).</p>
        </form>
      </section>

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

      <section class="card card-pad settings-card settings-wide" id="data-card">
        <h3>${icon('database', 18)} داده‌ها و پشتیبان‌گیری</h3>
        <p>تمام ${esc(gp)}، فعالیت‌ها، وظایف و چک‌لیست‌ها به‌صورت محلی در مرورگر شما (localStorage) نگهداری می‌شوند و هیچ داده‌ای به سرور ارسال نمی‌شود. برای نگهداری نسخه پشتیبان از «دانلود پشتیبان (JSON)» و برای ورود انبوه فعالیت‌ها از فایل Excel (با پسوند xlsx یا xls) یا CSV استفاده کنید.</p>
        <div class="data-stats">
          <div class="data-stat"><b>${faNum(state.franchises.length)}</b><span>${esc(gs)}</span></div>
          <div class="data-stat"><b>${faNum(state.projects.length)}</b><span>فعالیت</span></div>
          <div class="data-stat"><b>${faNum(state.tasks.length)}</b><span>وظیفه</span></div>
          <div class="data-stat"><b>${faNum(totalChecklist)}</b><span>مورد چک‌لیست</span></div>
          <div class="data-stat"><b>${dataSize}</b><span>کیلوبایت داده</span></div>
          <div class="data-stat"><b>${faNum(allPeople().length)}</b><span>نفر تیم</span></div>
        </div>
        <div class="settings-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-action="export-data">${icon('download', 16)} دانلود پشتیبان (JSON)</button>
          <label class="btn btn-ghost btn-sm file-btn">${icon('upload', 16)} بازیابی از پشتیبان<input type="file" id="import-file" accept=".json,application/json" aria-label="انتخاب فایل پشتیبان JSON برای بازیابی"></label>
          <label class="btn btn-primary btn-sm file-btn">${icon('fileSpreadsheet', 16)} واردسازی Excel / CSV<input type="file" id="csv-file" accept=".xlsx,.xls,.xlsm,.xlsb,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,text/plain" aria-label="انتخاب فایل Excel یا CSV برای واردسازی فعالیت‌ها"></label>
          <button type="button" class="btn btn-ghost btn-sm" data-action="export-excel-template">${icon('fileSpreadsheet', 16)} دانلود قالب Excel</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="export-csv-template">${icon('download', 16)} دانلود قالب CSV</button>
          <button type="button" class="btn btn-soft btn-sm" data-action="reset-data">${icon('refresh', 16)} بازنشانی داده‌های نمونه</button>
          <button type="button" class="btn btn-danger-soft btn-sm" data-action="clear-data">${icon('trash', 16)} حذف همه داده‌ها</button>
        </div>
        <div class="csv-hint">
          <strong>${icon('fileSpreadsheet', 16)} راهنمای واردسازی Excel و CSV</strong>
          <p>فایل <b>Excel</b> (پسوند xlsx، xls، xlsm یا xlsb) یا فایل <b>CSV</b> ذخیره‌شده از Excel را انتخاب کنید. <b>ویزارد واردسازی</b> باز می‌شود: اگر فایل چند برگه دارد برگه‌ی جدول فعالیت‌ها را انتخاب می‌کنید، سطر عنوان ستون‌ها را تعیین می‌کنید و ستون‌های فایل را به فیلدهای داشبورد نگاشت می‌کنید (فقط «عنوان فعالیت» اجباری است). پیش از ورود، پیش‌نمایش ۵ ردیف اول و فهرست خطاها را می‌بینید و بین «افزودن به داده‌های فعلی» و «جایگزینی همه‌ی فعالیت‌ها» انتخاب می‌کنید. اگر عنوان ستون‌های فایل دقیقاً مطابق همین قالب باشد، بدون ویزارد مستقیم به پیش‌نمایش می‌روید.</p>
          <p>ستون‌های ناشناخته را در مرحله‌ی تطبیق روی «نادیده بگیر» بگذارید؛ نگاشت ستون‌ها برای فایل‌های بعدی با همان عنوان‌ها خودکار ذخیره و اعمال می‌شود. تاریخ‌ها می‌توانند شمسی (1405/01/01)، میلادی (2026-03-21) یا تاریخ واقعی اکسل باشند، درصدها بین ۰ تا ۱۰۰ پذیرفته می‌شوند و وضعیت‌ها یکی از «شروع‌نشده»، «در حال انجام»، «تکمیل» یا «متوقف» ثبت شوند.</p>
          <div class="csv-cols">${csvCols}</div>
          <p class="muted">ردیف‌های دارای خطا (عنوان خالی، تاریخ نامعتبر، درصد خارج از بازه یا نامعتبر) در پیش‌نمایش گزارش و وارد نمی‌شوند. ${esc(gp)}، رشته‌های کاری و پیمانکاران جدید موجود در فایل خودکار شناسایی و ساخته می‌شوند. پیش از «جایگزینی همه‌ی فعالیت‌ها»، پشتیبان JSON داده‌های فعلی به‌صورت خودکار در حافظه‌ی مرورگر ذخیره می‌شود.</p>
        </div>
        ${autoBackup ? `<div class="auto-backup-note">
          ${icon('database', 16)}
          <span>پشتیبان خودکار پیش از آخرین «جایگزینی همه‌ی فعالیت‌ها»${autoBackup.savedAt ? ` (${esc(relativeTime(autoBackup.savedAt))})` : ''} با ${faNum(autoBackup.projects)} فعالیت در حافظه‌ی مرورگر موجود است.</span>
          <button type="button" class="btn btn-ghost btn-sm" data-action="restore-auto-backup">${icon('upload', 15)} بازیابی این پشتیبان</button>
        </div>` : ''}
        <p class="muted" style="font-size:11.5px">آخرین ذخیره‌سازی: ${lastSavedText}${storageOk ? '' : ' • ذخیره‌سازی محلی در دسترس نیست'}</p>
      </section>

      <section class="card card-pad settings-card settings-wide">
        <h3>${icon('info', 18)} درباره پروژه‌یار</h3>
        <p>داشبورد مدیریت پروژه‌ی احداث، تک‌صفحه‌ای، فارسی و راست‌به‌چپ که بدون هیچ سرور یا کتابخانه خارجی کار می‌کند؛ مناسب استفاده تیمی روی GitHub Pages یا حتی به‌صورت کاملاً آفلاین.</p>
        <ul class="about-list two-col">
          <li><span>نسخه برنامه</span><b>${faDigits(APP_VERSION)}</b></li>
          <li><span>مدیر محصول</span><b>حسین محمدنژاد — مدیر واحد</b></li>
          <li><span>اعضای تیم</span><b>${faNum(allPeople().length)} نفر</b></li>
          <li><span>فناوری‌ها</span><b>HTML • CSS • JavaScript خالص</b></li>
          <li><span>فونت</span><b>وزیرمتن (محلی، بدون CDN)</b></li>
          <li><span>وضعیت سرویس‌ور</span><b>${swActive ? 'فعال' : 'غیرفعال'}</b></li>
          <li><span>محاسبه انحراف</span><b>خودکار: پیشرفت واقعی منهای برنامه‌ای</b></li>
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
    const sizeClass = opts.small ? 'modal-sm' : (opts.wide ? 'modal-lg' : '');
    root.innerHTML = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal ${sizeClass}" role="dialog" aria-modal="true" aria-label="${esc(opts.label || 'پنجره گفتگو')}">${html}</div>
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
    importWiz = null;
    if (modalKeyHandler) { document.removeEventListener('keydown', modalKeyHandler, true); modalKeyHandler = null; }
    if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused)) {
      try { lastFocused.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    lastFocused = null;
  }

  let pendingConfirm = null;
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

  /* ---------------------------------------------------------------- گروه‌بندی */
  function openFranchiseModal(id) {
    const gs = gSingular();
    const editing = id ? getFranchise(id) : null;
    const f = editing || {
      name: '', code: '', city: '', manager: '', phone: '', openedAt: todayISO(),
      color: PALETTE[state.franchises.length % PALETTE.length], description: '',
    };
    openModal(`${modalHead(editing ? `ویرایش ${gs}` : `افزودن ${gs} جدید`, editing ? `اطلاعات این ${gs} را به‌روزرسانی کنید.` : `${gs} جدید را تعریف کنید و سپس فعالیت‌ها را به آن اختصاص دهید.`)}
      <form id="franchise-form" novalidate>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field">
              <label for="ff-name">نام ${esc(gs)} <span class="req">*</span></label>
              <input class="input" id="ff-name" name="name" type="text" maxlength="120" value="${esc(f.name)}" placeholder="مثلاً ${esc(gs)} مسکونی A" required>
              <span class="field-error" id="ff-name-err"></span>
            </div>
            <div class="field">
              <label for="ff-city">موقعیت / شهر</label>
              <input class="input" id="ff-city" name="city" type="text" maxlength="60" value="${esc(f.city)}" placeholder="مثلاً تهران">
            </div>
            <div class="field">
              <label for="ff-manager">مسئول ${esc(gs)}</label>
              <input class="input" id="ff-manager" name="manager" type="text" maxlength="100" value="${esc(f.manager)}" placeholder="نام و نام خانوادگی" list="people-list" autocomplete="off">
            </div>
            <div class="field">
              <label for="ff-phone">تلفن تماس</label>
              <input class="input" id="ff-phone" name="phone" type="text" maxlength="40" value="${esc(f.phone)}" placeholder="۰۲۱-۱۲۳۴۵۶۷۸">
            </div>
            <div class="field">
              <label for="ff-code">کد ${esc(gs)}</label>
              <input class="input" id="ff-code" name="code" type="text" maxlength="30" value="${esc(f.code)}" placeholder="مثلاً BLK-A">
            </div>
            <div class="field">
              <label for="ff-opened">تاریخ شروع به کار</label>
              <input class="input" id="ff-opened" name="openedAt" type="date" value="${esc(f.openedAt)}" data-jalali-for="ff-opened-hint">
              <span class="jalali-hint" id="ff-opened-hint"></span>
            </div>
            <div class="field full">
              <span class="label">رنگ شاخص ${esc(gs)}</span>
              <div class="swatches" role="radiogroup" aria-label="رنگ شاخص ${esc(gs)}">
                ${PALETTE.map((c) => `<input class="swatch-input" type="radio" name="color" id="ff-color-${c.slice(1)}" value="${c}" ${c === f.color ? 'checked' : ''}><label class="swatch" for="ff-color-${c.slice(1)}" style="--sw:${c}" title="${c}"><span class="sr-only">${c}</span></label>`).join('')}
              </div>
            </div>
            <div class="field full">
              <label for="ff-desc">توضیحات</label>
              <textarea class="input" id="ff-desc" name="description" rows="2" maxlength="1000" placeholder="موقعیت، دامنه کار یا توضیح کوتاه درباره این ${esc(gs)}…">${esc(f.description)}</textarea>
            </div>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost push" data-action="close-modal">انصراف</button>
          <button type="submit" class="btn btn-primary">${icon('check', 16)} ${editing ? 'ذخیره تغییرات' : `ایجاد ${esc(gs)}`}</button>
        </div>
      </form>`, {
      label: editing ? `ویرایش ${gs}` : `${gs} جدید`,
      onMount: (root) => {
        const form = root.querySelector('#franchise-form');
        if (form) form.dataset.id = editing ? editing.id : '';
        refreshDatalist('people-list', allPeople());
        updateJalaliHint(root.querySelector('#ff-opened'));
      },
    });
  }

  function submitFranchiseForm(form) {
    const gs = gSingular();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const nameInput = form.querySelector('#ff-name');
    markInvalid(nameInput, !name);
    fieldError('ff-name-err', name ? '' : `نام ${gs} را وارد کنید.`);
    if (!name) { nameInput.focus(); return; }
    const editId = form.dataset.id || '';
    const colorInput = form.querySelector('input[name="color"]:checked');
    const data = {
      name: name.slice(0, 120),
      code: String(fd.get('code') || '').trim().slice(0, 30) || ('G-' + pad2(state.franchises.length + 1)),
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
      toast(`${gs} «${target.name}» به‌روزرسانی شد.`, 'success');
    } else {
      state.franchises.push({ id: uid('f'), ...data, createdAt: new Date().toISOString() });
      toast(`${gs} «${data.name}» ایجاد شد.`, 'success');
    }
    save();
    closeModal();
    render();
  }

  /* ---------------------------------------------------------------- فعالیت */
  function openProjectModal(id, presetFranchiseId) {
    const gs = gSingular();
    if (!state.franchises.length) {
      toast(`ابتدا یک ${gs} تعریف کنید.`, 'info');
      openFranchiseModal();
      return;
    }
    const editing = id ? getProject(id) : null;
    const p = editing || {
      title: '',
      franchiseId: (presetFranchiseId && getFranchise(presetFranchiseId)) ? presetFranchiseId : (ui.projectFilters.franchise !== 'all' && getFranchise(ui.projectFilters.franchise) ? ui.projectFilters.franchise : state.franchises[0].id),
      discipline: 'civil', contractor: '', manager: '',
      plannedStart: todayISO(), plannedEnd: addDays(30),
      actualStart: '', actualEnd: '',
      plannedProgress: 0, actualProgress: 0, status: 'notstarted', description: '',
      actionStatus: 'open', followUpDate: '', followUpRef: '', lastAction: '', updatedAt: '',
    };
    openModal(`${modalHead(editing ? 'ویرایش فعالیت' : 'تعریف فعالیت جدید', editing ? 'مشخصات، تاریخ‌ها و درصد پیشرفت برنامه‌ای و واقعی فعالیت را به‌روزرسانی کنید.' : `${gs}، رشته‌ی کاری، پیمانکار، تاریخ‌ها و درصد پیشرفت فعالیت احداث را مشخص کنید.`)}
      <form id="project-form" novalidate>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field full">
              <label for="pf-title">عنوان فعالیت <span class="req">*</span></label>
              <input class="input" id="pf-title" name="title" type="text" maxlength="160" value="${esc(p.title)}" placeholder="مثلاً فونداسیون و اسکلت بتنی برج A" required>
              <span class="field-error" id="pf-title-err"></span>
            </div>
            <div class="field">
              <label for="pf-franchise">${esc(gs)} <span class="req">*</span></label>
              <select class="input" id="pf-franchise" name="franchiseId" required>
                ${state.franchises.map((f) => `<option value="${esc(f.id)}" ${f.id === p.franchiseId ? 'selected' : ''}>${esc(f.name)}${f.city ? ` — ${esc(f.city)}` : ''}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="pf-discipline">رشته‌ی کاری <span class="req">*</span></label>
              <select class="input" id="pf-discipline" name="discipline" required>
                ${disciplineList().map((d) => `<option value="${esc(d.id)}" ${d.id === p.discipline ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="pf-contractor">پیمانکار</label>
              <input class="input" id="pf-contractor" name="contractor" type="text" maxlength="120" value="${esc(p.contractor)}" placeholder="نام شرکت یا پیمانکار مجری" list="contractors-list" autocomplete="off">
            </div>
            <div class="field">
              <label for="pf-manager">مسئول فعالیت</label>
              <input class="input" id="pf-manager" name="manager" type="text" maxlength="100" value="${esc(p.manager)}" placeholder="نام مسئول یا ناظر" list="people-list" autocomplete="off">
            </div>
            <div class="field">
              <label for="pf-pstart">تاریخ شروع برنامه‌ای <span class="req">*</span></label>
              <input class="input" id="pf-pstart" name="plannedStart" type="date" value="${esc(p.plannedStart)}" data-jalali-for="pf-pstart-hint" required>
              <span class="jalali-hint" id="pf-pstart-hint"></span>
              <span class="field-error" id="pf-pstart-err"></span>
            </div>
            <div class="field">
              <label for="pf-pend">تاریخ پایان برنامه‌ای</label>
              <input class="input" id="pf-pend" name="plannedEnd" type="date" value="${esc(p.plannedEnd)}" data-jalali-for="pf-pend-hint">
              <span class="jalali-hint" id="pf-pend-hint"></span>
              <span class="field-error" id="pf-pend-err"></span>
            </div>
            <div class="field">
              <label for="pf-astart">تاریخ شروع واقعی</label>
              <input class="input" id="pf-astart" name="actualStart" type="date" value="${esc(p.actualStart)}" data-jalali-for="pf-astart-hint">
              <span class="jalali-hint" id="pf-astart-hint"></span>
            </div>
            <div class="field">
              <label for="pf-aend">تاریخ پایان واقعی</label>
              <input class="input" id="pf-aend" name="actualEnd" type="date" value="${esc(p.actualEnd)}" data-jalali-for="pf-aend-hint">
              <span class="jalali-hint" id="pf-aend-hint"></span>
              <span class="field-error" id="pf-aend-err"></span>
            </div>
            <div class="field">
              <label for="pf-planned">درصد پیشرفت برنامه‌ای</label>
              <div class="range-row">
                <input id="pf-planned" name="plannedProgress" type="range" min="0" max="100" step="1" value="${clamp(Math.round(Number(p.plannedProgress) || 0), 0, 100)}" data-range-out="pf-planned-out" aria-describedby="pf-planned-out">
                <output class="range-num input" id="pf-planned-out" for="pf-planned">${faNum(p.plannedProgress)}٪</output>
              </div>
              <span class="hint">میزان پیشرفتی که طبق برنامه باید تا امروز محقق شده باشد.</span>
            </div>
            <div class="field">
              <label for="pf-actual">درصد پیشرفت واقعی</label>
              <div class="range-row">
                <input id="pf-actual" name="actualProgress" type="range" min="0" max="100" step="1" value="${clamp(Math.round(Number(p.actualProgress) || 0), 0, 100)}" data-range-out="pf-actual-out" aria-describedby="pf-actual-out">
                <output class="range-num input" id="pf-actual-out" for="pf-actual">${faNum(p.actualProgress)}٪</output>
              </div>
              <span class="hint">پیشرفت واقعی انجام‌شده؛ انحراف به‌صورت خودکار محاسبه می‌شود.</span>
            </div>
            <div class="field full">
              <label for="pf-status">وضعیت فعالیت</label>
              <select class="input" id="pf-status" name="status">
                ${PROJECT_STATUSES.map((s) => `<option value="${s.id}" ${s.id === p.status ? 'selected' : ''}>${s.label}</option>`).join('')}
              </select>
              <span class="hint">اگر وضعیت را «تکمیل» انتخاب کنید، پیشرفت واقعی به‌صورت خودکار ۱۰۰٪ می‌شود.</span>
            </div>
            <div class="field full form-subhead">
              <strong>پیگیری اقدام</strong>
              <span class="hint">وضعیت اقدام باقیمانده، تاریخ پیگیری، مرجع پیگیری‌کننده و آخرین اقدام انجام‌شده را اینجا یا از نمای «پیگیری اقدامات» ثبت کنید.</span>
            </div>
            <div class="field">
              <label for="pf-action-status">وضعیت اقدام</label>
              <select class="input" id="pf-action-status" name="actionStatus">
                ${ACTION_STATUSES.map((s) => `<option value="${s.id}" ${s.id === (p.actionStatus || 'open') ? 'selected' : ''}>${s.label}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="pf-followup-date">تاریخ پیگیری</label>
              <input class="input" id="pf-followup-date" name="followUpDate" type="date" value="${esc(p.followUpDate || '')}" data-jalali-for="pf-followup-date-hint">
              <span class="jalali-hint" id="pf-followup-date-hint"></span>
              <span class="field-error" id="pf-followup-date-err"></span>
            </div>
            <div class="field">
              <label for="pf-followup-ref">مرجع پیگیری‌کننده</label>
              <input class="input" id="pf-followup-ref" name="followUpRef" type="text" maxlength="120" value="${esc(p.followUpRef || '')}" placeholder="نام شخص، واحد یا مرجع پیگیری" list="people-list" autocomplete="off">
            </div>
            <div class="field">
              <label for="pf-updated-at">تاریخ بروزرسانی</label>
              <input class="input" id="pf-updated-at" name="updatedAt" type="date" value="${esc(p.updatedAt || '')}" data-jalali-for="pf-updated-at-hint">
              <span class="jalali-hint" id="pf-updated-at-hint"></span>
              <span class="field-error" id="pf-updated-at-err"></span>
            </div>
            <div class="field full">
              <label for="pf-last-action">آخرین اقدام انجام‌شده</label>
              <textarea class="input" id="pf-last-action" name="lastAction" rows="2" maxlength="1500" placeholder="خلاصه‌ی آخرین اقدام پیگیری یا مکاتبه…">${esc(p.lastAction || '')}</textarea>
            </div>
            <div class="field full">
              <label for="pf-desc">توضیحات</label>
              <textarea class="input" id="pf-desc" name="description" rows="2" maxlength="1500" placeholder="شرح کار، محدوده فعالیت و نکات مهم…">${esc(p.description)}</textarea>
            </div>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost push" data-action="close-modal">انصراف</button>
          <button type="submit" class="btn btn-primary">${icon('check', 16)} ${editing ? 'ذخیره تغییرات' : 'ایجاد فعالیت'}</button>
        </div>
      </form>`, {
      label: editing ? 'ویرایش فعالیت' : 'فعالیت جدید',
      onMount: (root) => {
        const form = root.querySelector('#project-form');
        if (form) form.dataset.id = editing ? editing.id : '';
        refreshDatalist('people-list', allPeople());
        refreshDatalist('contractors-list', allContractors());
        root.querySelectorAll('input[data-jalali-for]').forEach(updateJalaliHint);
      },
    });
  }

  function submitProjectForm(form) {
    const gs = gSingular();
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim();
    const titleInput = form.querySelector('#pf-title');
    markInvalid(titleInput, !title);
    fieldError('pf-title-err', title ? '' : 'عنوان فعالیت را وارد کنید.');

    const franchiseId = String(fd.get('franchiseId') || '');
    if (!getFranchise(franchiseId)) { toast(`${gs} انتخاب‌شده معتبر نیست.`, 'error'); return; }

    const plannedStart = String(fd.get('plannedStart') || '');
    const plannedEnd = String(fd.get('plannedEnd') || '');
    const actualStart = String(fd.get('actualStart') || '');
    const actualEnd = String(fd.get('actualEnd') || '');

    const pstartInput = form.querySelector('#pf-pstart');
    const pendInput = form.querySelector('#pf-pend');
    const aendInput = form.querySelector('#pf-aend');
    let bad = false;

    const pstartBad = !validDateStr(plannedStart);
    markInvalid(pstartInput, pstartBad);
    fieldError('pf-pstart-err', pstartBad ? 'تاریخ شروع برنامه‌ای را وارد کنید.' : '');
    if (pstartBad) bad = true;

    let pendBad = false;
    if (plannedEnd && !validDateStr(plannedEnd)) pendBad = true;
    if (!pendBad && validDateStr(plannedStart) && validDateStr(plannedEnd) && plannedEnd < plannedStart) pendBad = true;
    markInvalid(pendInput, pendBad);
    fieldError('pf-pend-err', pendBad ? (validDateStr(plannedEnd) && plannedEnd < plannedStart ? 'تاریخ پایان برنامه‌ای نمی‌تواند قبل از تاریخ شروع باشد.' : 'تاریخ پایان برنامه‌ای معتبر نیست.') : '');
    if (pendBad) bad = true;

    let aendBad = false;
    let aendMsg = '';
    if (actualStart && !validDateStr(actualStart)) { aendBad = true; aendMsg = 'تاریخ شروع واقعی معتبر نیست.'; }
    else if (actualEnd && !validDateStr(actualEnd)) { aendBad = true; aendMsg = 'تاریخ پایان واقعی معتبر نیست.'; }
    else if (actualEnd && !actualStart) { aendBad = true; aendMsg = 'برای ثبت تاریخ پایان واقعی، ابتدا تاریخ شروع واقعی را وارد کنید.'; }
    else if (actualStart && actualEnd && actualEnd < actualStart) { aendBad = true; aendMsg = 'تاریخ پایان واقعی نمی‌تواند قبل از تاریخ شروع واقعی باشد.'; }
    markInvalid(aendInput, aendBad);
    fieldError('pf-aend-err', aendMsg);
    if (aendBad) bad = true;

    const followUpDate = String(fd.get('followUpDate') || '');
    const actionUpdatedAt = String(fd.get('updatedAt') || '');
    const fuInput = form.querySelector('#pf-followup-date');
    const auInput = form.querySelector('#pf-updated-at');
    const fuBad = !!followUpDate && !validDateStr(followUpDate);
    const auBad = !!actionUpdatedAt && !validDateStr(actionUpdatedAt);
    markInvalid(fuInput, fuBad);
    fieldError('pf-followup-date-err', fuBad ? 'تاریخ پیگیری معتبر نیست.' : '');
    if (fuBad) bad = true;
    markInvalid(auInput, auBad);
    fieldError('pf-updated-at-err', auBad ? 'تاریخ بروزرسانی معتبر نیست.' : '');
    if (auBad) bad = true;

    if (!title) { titleInput.focus(); }
    if (bad) {
      if (!title) return;
      if (pstartBad) { pstartInput.focus(); return; }
      if (pendBad) { pendInput.focus(); return; }
      if (aendBad) { aendInput.focus(); return; }
      if (fuBad) { fuInput.focus(); return; }
      if (auBad) { auInput.focus(); return; }
      return;
    }
    if (!title) return;

    const rawStatus = String(fd.get('status') || 'notstarted');
    const status = PROJECT_STATUS_MAP[rawStatus] ? rawStatus : 'notstarted';
    const plannedProgress = clamp(Math.round(Number(enDigits(String(fd.get('plannedProgress') || '0'))) || 0), 0, 100);
    let actualProgress = clamp(Math.round(Number(enDigits(String(fd.get('actualProgress') || '0'))) || 0), 0, 100);
    if (status === 'done') actualProgress = 100;

    const data = {
      title: title.slice(0, 160),
      franchiseId,
      discipline: disciplineList().some((d) => d.id === String(fd.get('discipline'))) ? String(fd.get('discipline')) : 'civil',
      contractor: String(fd.get('contractor') || '').trim().slice(0, 120),
      manager: String(fd.get('manager') || '').trim().slice(0, 100),
      plannedStart,
      plannedEnd: validDateStr(plannedEnd) ? plannedEnd : '',
      actualStart: validDateStr(actualStart) ? actualStart : '',
      actualEnd: validDateStr(actualEnd) ? actualEnd : '',
      plannedProgress,
      actualProgress,
      status,
      actionStatus: ACTION_STATUS_MAP[fd.get('actionStatus')] ? String(fd.get('actionStatus')) : 'open',
      followUpDate: validDateStr(followUpDate) ? followUpDate : '',
      followUpRef: String(fd.get('followUpRef') || '').trim().slice(0, 120),
      lastAction: String(fd.get('lastAction') || '').trim().slice(0, 1500),
      updatedAt: validDateStr(actionUpdatedAt) ? actionUpdatedAt : '',
      description: String(fd.get('description') || '').trim().slice(0, 1500),
    };
    const editId = form.dataset.id || '';
    if (editId) {
      const target = getProject(editId);
      if (!target) { closeModal(); return; }
      Object.assign(target, data);
      toast(`فعالیت «${target.title}» به‌روزرسانی شد.`, 'success');
    } else {
      state.projects.push({ id: uid('p'), ...data, createdAt: new Date().toISOString() });
      toast(`فعالیت «${data.title}» ایجاد شد.`, 'success');
    }
    save();
    closeModal();
    render();
  }

  /* ---------------------------------------------------------------- پیگیری اقدام */
  function openActionModal(id) {
    const p = id ? getProject(id) : null;
    if (!p) return;
    const f = getFranchise(p.franchiseId);
    const st = actionStatusOf(p);
    const updatedDefault = p.updatedAt || todayISO();
    openModal(`${modalHead('ثبت پیگیری اقدام', `«${p.title}»`)}
      <form id="action-form" data-id="${esc(p.id)}" novalidate>
        <div class="modal-body">
          <div class="action-context">
            ${branchChip(f)}
            ${disciplineChip(p.discipline)}
            <span class="action-context-meta">${icon('user', 14)} ${esc(p.manager || 'بدون مسئول')}</span>
            <span class="badge no-dot b-${st.badge}">${st.label}</span>
          </div>
          <div class="form-grid">
            <div class="field">
              <label for="af-status">وضعیت اقدام</label>
              <select class="input" id="af-status" name="actionStatus">
                ${ACTION_STATUSES.map((s) => `<option value="${s.id}" ${s.id === st.id ? 'selected' : ''}>${s.label}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="af-followup">تاریخ پیگیری</label>
              <input class="input" id="af-followup" name="followUpDate" type="date" value="${esc(p.followUpDate || '')}" data-jalali-for="af-followup-hint">
              <span class="jalali-hint" id="af-followup-hint"></span>
            </div>
            <div class="field">
              <label for="af-ref">مرجع پیگیری‌کننده</label>
              <input class="input" id="af-ref" name="followUpRef" type="text" maxlength="120" value="${esc(p.followUpRef || '')}" placeholder="نام شخص، واحد یا مرجع پیگیری" list="people-list" autocomplete="off">
            </div>
            <div class="field">
              <label for="af-updated">تاریخ بروزرسانی</label>
              <input class="input" id="af-updated" name="updatedAt" type="date" value="${esc(updatedDefault)}" data-jalali-for="af-updated-hint">
              <span class="jalali-hint" id="af-updated-hint"></span>
            </div>
            <div class="field full">
              <label for="af-last-action">آخرین اقدام انجام‌شده</label>
              <textarea class="input" id="af-last-action" name="lastAction" rows="3" maxlength="1500" placeholder="خلاصه‌ی آخرین اقدام پیگیری، مکاتبه یا نتیجه‌ی جلسه…">${esc(p.lastAction || '')}</textarea>
            </div>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost push" data-action="close-modal">انصراف</button>
          <button type="submit" class="btn btn-primary">${icon('check', 16)} ثبت پیگیری</button>
        </div>
      </form>`, {
      label: 'ثبت پیگیری اقدام',
      onMount: (root) => {
        refreshDatalist('people-list', allPeople());
        root.querySelectorAll('input[data-jalali-for]').forEach(updateJalaliHint);
      },
    });
  }

  function submitActionForm(form) {
    const p = getProject(form.dataset.id || '');
    if (!p) { closeModal(); return; }
    const fd = new FormData(form);
    const followUpDate = String(fd.get('followUpDate') || '');
    const updatedRaw = String(fd.get('updatedAt') || '');
    if (followUpDate && !validDateStr(followUpDate)) { toast('تاریخ پیگیری معتبر نیست.', 'error'); return; }
    if (updatedRaw && !validDateStr(updatedRaw)) { toast('تاریخ بروزرسانی معتبر نیست.', 'error'); return; }
    const actionStatus = ACTION_STATUS_MAP[fd.get('actionStatus')] ? String(fd.get('actionStatus')) : 'open';
    Object.assign(p, {
      actionStatus,
      followUpDate: followUpDate || '',
      followUpRef: String(fd.get('followUpRef') || '').trim().slice(0, 120),
      lastAction: String(fd.get('lastAction') || '').trim().slice(0, 1500),
      updatedAt: updatedRaw || todayISO(),
    });
    save();
    closeModal();
    toast(`پیگیری اقدام «${p.title}» ثبت شد.`, 'success');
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
    const gs = gSingular();
    if (!state.projects.length) {
      toast('برای ثبت وظیفه ابتدا یک فعالیت ایجاد کنید.', 'info');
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
      return `<optgroup label="${esc(f ? f.name : 'بدون ' + gs)}">${groups[fid].map((p) => `<option value="${esc(p.id)}" ${p.id === t.projectId ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}</optgroup>`;
    }).join('');

    openModal(`${modalHead(editing ? 'ویرایش وظیفه' : 'وظیفه جدید', 'مراحل انجام کار را به‌صورت چک‌لیست تعریف کنید؛ با تیک‌زدن همه موارد، وضعیت وظیفه خودکار «انجام‌شده» می‌شود.')}
      <form id="task-form" novalidate>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field full">
              <label for="tf-title">عنوان وظیفه <span class="req">*</span></label>
              <input class="input" id="tf-title" name="title" type="text" maxlength="160" value="${esc(t.title)}" placeholder="مثلاً آرماتوربندی سقف طبقه سوم" required>
              <span class="field-error" id="tf-title-err"></span>
            </div>
            <div class="field full">
              <label for="tf-project">فعالیت <span class="req">*</span></label>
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
            <div class="field">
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
        const form = root.querySelector('#task-form');
        if (form) form.dataset.id = editing ? editing.id : '';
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
    if (!getProject(projectId)) { toast('فعالیت انتخاب‌شده معتبر نیست.', 'error'); return; }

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
    const gs = gSingular();
    const f = getFranchise(id);
    if (!f) return;
    const count = franchiseProjects(id).length;
    openConfirm({
      title: `حذف ${gs} «${f.name}»؟`,
      text: count
        ? `این ${esc(gs)} دارای <b>${faNum(count)} فعالیت</b> و وظایف مربوط به آن‌ها است. با حذف ${esc(gs)}، همه فعالیت‌ها و وظایف آن نیز حذف می‌شوند. این عمل قابل بازگشت نیست.`
        : `با حذف این ${esc(gs)}، اطلاعات آن برای همیشه پاک می‌شود. این عمل قابل بازگشت نیست.`,
      confirmLabel: `حذف ${gs}`,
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
        toast(`${gs} «${f.name}» حذف شد.`, 'success');
        render();
      },
    });
  }

  function askDeleteProject(id) {
    const p = getProject(id);
    if (!p) return;
    const count = projectTasks(id).length;
    openConfirm({
      title: `حذف فعالیت «${p.title}»؟`,
      text: count
        ? `این فعالیت <b>${faNum(count)} وظیفه</b> دارد که همراه آن حذف می‌شوند. این عمل قابل بازگشت نیست.`
        : 'با حذف این فعالیت، اطلاعات آن برای همیشه پاک می‌شود. این عمل قابل بازگشت نیست.',
      confirmLabel: 'حذف فعالیت',
      iconName: 'trash',
      onConfirm: () => {
        state.projects = state.projects.filter((x) => x.id !== id);
        state.tasks = state.tasks.filter((t) => t.projectId !== id);
        if (ui.taskFilters.project === id) ui.taskFilters.project = 'all';
        save();
        toast(`فعالیت «${p.title}» حذف شد.`, 'success');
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
     ۱۴) نام گروه‌بندی
     ======================================================================== */
  function saveGroupLabel(singularRaw, pluralRaw) {
    const next = normalizeGroupLabel({ singular: singularRaw, plural: pluralRaw });
    state.settings = { ...(state.settings || {}), groupLabel: next };
    save();
    render();
    toast(`نام گروه‌بندی به «${next.singular}» (جمع: «${next.plural}») تغییر کرد.`, 'success');
    return next;
  }

  /* ========================================================================
     ۱۵) پشتیبان‌گیری JSON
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
      const j = todayJalali();
      const fileName = `projectyar-backup-${j.jy}-${pad2(j.jm)}-${pad2(j.jd)}.json`;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast(`فایل پشتیبان «${fileName}» دانلود شد.`, 'success');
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
    const gs = gSingular();
    const gp = gPlural();
    const nf = normalized.franchises.length;
    const np = normalized.projects.length;
    const nt = normalized.tasks.length;
    const fileLabel = normalized.settings.groupLabel;
    openConfirm({
      title: 'بازیابی داده‌ها از فایل پشتیبان',
      text: `فایل شامل <b>${faNum(nf)} ${esc(gs)}</b>، <b>${faNum(np)} فعالیت</b> و <b>${faNum(nt)} وظیفه</b> است. با تأیید، داده‌های فعلی جایگزین می‌شوند و نام گروه‌بندی به «${esc(fileLabel.singular)} / ${esc(fileLabel.plural)}» تغییر می‌کند.`,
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
      text: 'همه تغییرات فعلی شما پاک و داده‌های نمونه‌ی پروژه‌ی احداث (۵ واحد، ۲۱ فعالیت و ۲۷ وظیفه) به‌همراه نام پیش‌فرض گروه‌بندی جایگزین می‌شود. برای نگه‌داشتن نسخه فعلی، ابتدا خروجی JSON بگیرید.',
      confirmLabel: 'بازنشانی داده‌ها',
      iconName: 'refresh',
      onConfirm: () => {
        state = seedData();
        ui.projectFilters = freshProjectFilters();
        ui.taskFilters = freshTaskFilters();
        ui.followUpFilters = freshFollowUpFilters();
        save();
        toast('داده‌های نمونه بازنشانی شد.', 'success');
        render();
      },
    });
  }

  function askClearData() {
    openConfirm({
      title: 'حذف همه داده‌ها؟',
      text: `همه ${esc(gPlural())}، فعالیت‌ها و وظایف حذف می‌شوند و فهرست خالی می‌شود. نام گروه‌بندی و تم فعلی حفظ می‌شوند. این عمل قابل بازگشت نیست؛ در صورت نیاز ابتدا خروجی پشتیبان بگیرید.`,
      confirmLabel: 'حذف همه داده‌ها',
      iconName: 'trash',
      onConfirm: () => {
        state = { version: DATA_VERSION, settings: { groupLabel: { ...groupLabel() } }, franchises: [], disciplines: DISCIPLINES.map((d) => ({ ...d })), projects: [], tasks: [] };
        ui.projectFilters = freshProjectFilters();
        ui.taskFilters = freshTaskFilters();
        ui.followUpFilters = freshFollowUpFilters();
        save();
        toast('همه داده‌ها حذف شدند.', 'success');
        render();
      },
    });
  }

  /* ========================================================================
     ۱۶) واردسازی Excel و CSV، قالب‌های نمونه و خروجی
     ======================================================================== */
  const IMPORT_MAPPINGS_KEY = 'py-import-mappings-v1';
  const AUTO_BACKUP_KEY = 'py-auto-backup-before-replace';

  // فیلدهای داشبورد برای تطبیق ستون‌ها؛ تنها «عنوان فعالیت» اجباری است
  const IMPORT_FIELDS = [
    { id: 'title', label: 'عنوان فعالیت', required: true },
    { id: 'group', label: 'واحد / گروه' },
    { id: 'discipline', label: 'رشته‌ی کاری' },
    { id: 'contractor', label: 'پیمانکار' },
    { id: 'manager', label: 'مسئول' },
    { id: 'plannedStart', label: 'شروع برنامه‌ای' },
    { id: 'plannedEnd', label: 'پایان برنامه‌ای' },
    { id: 'actualStart', label: 'شروع واقعی' },
    { id: 'actualEnd', label: 'پایان واقعی' },
    { id: 'plannedProgress', label: 'درصد برنامه‌ای' },
    { id: 'actualProgress', label: 'درصد واقعی' },
    { id: 'status', label: 'وضعیت' },
    { id: 'actionStatus', label: 'وضعیت اقدام' },
    { id: 'followUpDate', label: 'تاریخ پیگیری' },
    { id: 'followUpRef', label: 'مرجع پیگیری‌کننده' },
    { id: 'lastAction', label: 'آخرین اقدام انجام‌شده' },
    { id: 'updatedAt', label: 'تاریخ بروزرسانی' },
    { id: 'description', label: 'توضیحات' },
  ];
  const IMPORT_FIELD_IDS = IMPORT_FIELDS.map((f) => f.id);
  function importFieldLabel(id) {
    if (id === 'group') return `${gSingular()} / گروه`;
    const f = IMPORT_FIELDS.find((x) => x.id === id);
    return f ? f.label : '';
  }

  const CSV_HEADER_ALIASES = {
    title: ['عنوان فعالیت', 'عنوان', 'فعالیت', 'نام فعالیت', 'شرح فعالیت', 'شرح کار', 'شرح عملیات', 'title', 'activity', 'activity title', 'activity name', 'activity description', 'task', 'task name'],
    discipline: ['رشته کاری', 'رشته', 'رشته تخصصی', 'رشته اجرایی', 'دیسیپلین', 'تخصص', 'گرایش', 'discipline', 'trade', 'specialty'],
    contractor: ['پیمانکار', 'پیمانکار مجری', 'پیمانکار اجرایی', 'شرکت', 'شرکت پیمانکار', 'contractor', 'vendor', 'subcontractor', 'company'],
    manager: ['مسئول', 'مسوول', 'مسئول فعالیت', 'مسئول کار', 'مسوول کار', 'ناظر', 'مدیر', 'مدیر فعالیت', 'سرپرست', 'manager', 'owner', 'supervisor', 'responsible', 'assignee'],
    plannedStart: ['تاریخ شروع برنامه ای', 'شروع برنامه ای', 'شروع برنامه', 'تاریخ شروع برنامه', 'تاریخ شروع برنامه ریزی شده', 'شروع برنامه ریزی شده', 'تاریخ شروع', 'planned start', 'planned start date', 'plan start', 'plan start date', 'start date', 'start', 'program start'],
    plannedEnd: ['تاریخ پایان برنامه ای', 'پایان برنامه ای', 'پایان برنامه', 'تاریخ پایان برنامه', 'تاریخ پایان برنامه ریزی شده', 'پایان برنامه ریزی شده', 'تاریخ اتمام برنامه ای', 'تاریخ پایان', 'planned end', 'planned end date', 'plan end', 'plan end date', 'end date', 'finish date', 'planned finish', 'end'],
    actualStart: ['تاریخ شروع واقعی', 'شروع واقعی', 'شروع اجرایی', 'تاریخ شروع اجرایی', 'شروع فعلی', 'actual start', 'actual start date', 'real start'],
    actualEnd: ['تاریخ پایان واقعی', 'پایان واقعی', 'پایان اجرایی', 'تاریخ پایان اجرایی', 'پایان فعلی', 'actual end', 'actual end date', 'actual finish', 'actual finish date', 'real end', 'real finish'],
    plannedProgress: ['پیشرفت برنامه ای', 'درصد پیشرفت برنامه ای', 'درصد برنامه ای', 'پیشرفت برنامه', 'درصد پیشرفت برنامه', 'پیشرفت برنامه ریزی شده', 'planned progress', 'planned percent', 'planned progress percent', 'planned', 'plan progress'],
    actualProgress: ['پیشرفت واقعی', 'درصد پیشرفت واقعی', 'درصد پیشرفت', 'درصد واقعی', 'درصد انجام', 'میزان پیشرفت', 'پیشرفت فعلی', 'پیشرفت', 'actual progress', 'actual percent', 'actual progress percent', 'progress', 'percent complete', 'percent', 'actual', 'complete'],
    status: ['وضعیت', 'وضعیت فعالیت', 'وضعیت اجرا', 'status', 'state'],
    actionStatus: ['وضعیت اقدام', 'وضعیت اقدامات', 'وضعیت پیگیری', 'وضعیت پیگیری اقدام', 'وضعیت اقدام باقیمانده', 'action status', 'action state', 'follow up status', 'followup status', 'follow-up status'],
    followUpDate: ['تاریخ پیگیری', 'تاریخ پیگیری بعدی', 'تاریخ پیگیری مجدد', 'تاریخ پیگیری اقدام', 'موعد پیگیری', 'تاریخ موعد پیگیری', 'تاریخ سررسید پیگیری', 'follow up date', 'followup date', 'follow-up date', 'next follow up', 'next followup', 'follow up', 'followup'],
    followUpRef: ['مرجع پیگیری کننده', 'مرجع پیگیری‌کننده', 'مرجع پیگیری', 'مرجع پیگیری اقدام', 'پیگیری کننده', 'پیگیری‌کننده', 'مسئول پیگیری', 'فرد پیگیری کننده', 'مرجع', 'پیگیر', 'follow up ref', 'followup ref', 'follow up reference', 'follow up by', 'followup by', 'follow up owner', 'reference', 'ref'],
    lastAction: ['آخرین اقدام انجام شده', 'آخرین اقدام انجام‌شده', 'آخرین اقدام', 'اقدام انجام شده', 'اقدام انجام‌شده', 'اقدامات صورت گرفته', 'اقدام صورت گرفته', 'اقدامات انجام شده', 'اقدام انجام‌شده', 'شرح اقدام', 'شرح آخرین اقدام', 'آخرین وضعیت اقدام', 'نتیجه پیگیری', 'last action', 'last action taken', 'action taken', 'actions taken', 'latest action', 'follow up result', 'followup result'],
    updatedAt: ['تاریخ بروزرسانی', 'تاریخ بروز رسانی', 'تاریخ به روزرسانی', 'تاریخ به روز رسانی', 'تاریخ بهروزرسانی', 'تاریخ بهروز رسانی', 'تاریخ آخرین بروزرسانی', 'تاریخ آخرین بروز رسانی', 'آخرین بروزرسانی', 'آخرین بروز رسانی', 'تاریخ اپدیت', 'تاریخ آپدیت', 'updated at', 'updated', 'update date', 'updated date', 'last update', 'last updated', 'last updated date', 'last update date'],
    description: ['توضیحات', 'توضیح', 'شرح', 'ملاحظات', 'یادداشت', 'description', 'desc', 'notes', 'note', 'comment', 'comments', 'remarks'],
  };
  const CSV_GROUP_ALIASES = ['واحد', 'واحدها', 'واحدها', 'گروه', 'گروه بندی', 'گروه ها', 'ناحیه', 'نواحی', 'بلوک', 'فاز', 'برج', 'تاور', 'رشته', 'رشته ها', 'پیمانکار', 'پیمانکاران', 'unit', 'units', 'group', 'groups', 'zone', 'zones', 'block', 'blocks', 'building', 'buildings', 'tower', 'towers', 'phase', 'phases'];
  const CSV_STATUS_ALIASES = {
    notstarted: ['شروع نشده', 'شروعنشده', 'بدون شروع', 'notstarted', 'not started', 'pending', 'new', 'todo'],
    active: ['در حال انجام', 'درحال انجام', 'در حال اجرا', 'در دست انجام', 'در دست اجرا', 'جاری', 'فعال', 'active', 'in progress', 'inprogress', 'doing', 'ongoing'],
    done: ['تکمیل', 'تکمیل شده', 'تکمیلشده', 'انجام شده', 'پایان یافته', 'تمام شده', 'done', 'completed', 'complete', 'finished', 'closed'],
    onhold: ['متوقف', 'متوقف شده', 'توقف', 'تعلیق', 'on hold', 'onhold', 'hold', 'paused', 'stopped'],
  };
  const CSV_DISCIPLINE_ALIASES = {
    civil: ['عمران', 'سازه', 'ساختمان', 'سیویل', 'civil', 'structural'],
    mechanical: ['مکانیکال', 'مکانیک', 'تاسیسات مکانیکی', 'تهویه', 'mechanical', 'hvac'],
    piping: ['لوله کشی', 'لولهکشی', 'پایپینگ', 'piping', 'pipe'],
    electrical: ['برق', 'الکتریکال', 'تاسیسات برقی', 'electrical', 'electric'],
    instrumentation: ['ابزار دقیق', 'ابزاردقیق', 'ابزار دقیق و کنترل', 'کنترل', 'instrumentation', 'instrument', 'control', 'bms'],
    painting: ['رنگ و عایق', 'رنگ', 'عایق', 'رنگ آمیزی', 'رنگکاری', 'painting', 'insulation', 'coating', 'paint'],
    precommissioning: ['پیش راه اندازی', 'پیشراه اندازی', 'راه اندازی', 'کمیسیونینگ', 'precommissioning', 'pre commissioning', 'commissioning', 'startup'],
  };
  // کلید مقایسه: تبدیل حروف عربی، حذف نیم‌فاصله/فاصله و علائم رایج (از جمله ٪ و % و /)
  const csvKey = (v) => normalizeFaText(String(v == null ? '' : v)).replace(/[\s*:：()（）_\-–—.%٪/\\]+/g, '');
  // اولین نام مستعار برنده است؛ مثلاً «شرح فعالیت» ← عنوان فعالیت ولی «شرح» ← توضیحات
  const CSV_ALIAS_LOOKUP = (() => {
    const out = {};
    Object.keys(CSV_HEADER_ALIASES).forEach((field) => {
      CSV_HEADER_ALIASES[field].forEach((a) => {
        const k = csvKey(a);
        if (k && !Object.prototype.hasOwnProperty.call(out, k)) out[k] = field;
      });
    });
    return out;
  })();
  const CSV_GROUP_KEYS = CSV_GROUP_ALIASES.map(csvKey);
  const CSV_STATUS_LOOKUP = (() => {
    const out = {};
    Object.keys(CSV_STATUS_ALIASES).forEach((id) => {
      CSV_STATUS_ALIASES[id].forEach((a) => { out[csvKey(a)] = id; });
    });
    return out;
  })();
  const CSV_DISCIPLINE_LOOKUP = (() => {
    const out = {};
    Object.keys(CSV_DISCIPLINE_ALIASES).forEach((id) => {
      CSV_DISCIPLINE_ALIASES[id].forEach((a) => { out[csvKey(a)] = id; });
    });
    return out;
  })();

  // تشخیص خودکار فقط با نام‌های مستعار دقیق (برای تشخیص «مطابق قالب»)
  function autoMapHeaderStrict(raw) {
    const key = csvKey(raw);
    if (!key) return null;
    if (Object.prototype.hasOwnProperty.call(CSV_ALIAS_LOOKUP, key)) return CSV_ALIAS_LOOKUP[key];
    if (CSV_GROUP_KEYS.indexOf(key) !== -1) return 'group';
    return null;
  }
  // تشخیص خودکار با نام مستعار + الگوهای رایج («% پیشرفت»، «Activity»، «شرح فعالیت» و…)
  function autoMapHeader(raw) {
    const strict = autoMapHeaderStrict(raw);
    if (strict) return strict;
    const key = csvKey(raw);
    if (!key) return null;
    const groupKeys = [csvKey(gSingular()), csvKey(gPlural())].concat(CSV_GROUP_KEYS);
    if (groupKeys.indexOf(key) !== -1) return 'group';
    const has = (re) => re.test(key);
    if (has(/کد|شماره|ردیف|code|^id$|^no$/)) return null;
    if (has(/بروز|بهروز|آپدیت|اپدیت|update/)) return 'updatedAt';
    if (has(/پیگیری|پیگیر|اقدام|followup|action/)) {
      if (has(/مرجع|پیگیریکننده|مسئولپیگیری|پیگیر$|ref|by|owner/)) return 'followUpRef';
      if (has(/تاریخ|موعد|سررسید|date|due/)) return 'followUpDate';
      if (has(/وضعیت|status|state/)) return 'actionStatus';
      if (has(/آخرین|اقدامات|اقدام|انجامشده|صورتگرفته|last|taken|result|نتیجه/)) return 'lastAction';
    }
    if (has(/پیشرفت|progress|percent|درصد/)) return has(/برنامه|plan/) ? 'plannedProgress' : 'actualProgress';
    if (has(/شروع|start|begin/)) return has(/واقع|actual|real|اجرا/) ? 'actualStart' : 'plannedStart';
    if (has(/پایان|اتمام|خاتمه|end|finish/)) return has(/واقع|actual|real|اجرا/) ? 'actualEnd' : 'plannedEnd';
    if (has(/وضعیت|status|state/)) return 'status';
    if (has(/پیمانکار|contractor|vendor/)) return 'contractor';
    if (has(/مسئول|مسوول|ناظر|مدیر|supervisor|manager|owner|responsible|assignee/)) return 'manager';
    if (has(/رشته|تخصص|discipline|trade/)) return 'discipline';
    if (has(/توضیح|ملاحظات|یادداشت|description|desc|note|comment/)) return 'description';
    if (has(/عنوان|فعالیت|activity|task/)) return 'title';
    if (has(/واحد|گروه|ناحیه|بلوک|فاز|برج|unit|group|zone|block|phase|tower/)) return 'group';
    return null;
  }

  function detectCsvDelimiter(text) {
    const firstLine = String(text || '').split(/\r?\n/).find((l) => l.trim()) || '';
    const counts = { ',': 0, ';': 0, '\t': 0 };
    let inQ = false;
    for (var i = 0; i < firstLine.length; i++) {
      var ch = firstLine[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ && Object.prototype.hasOwnProperty.call(counts, ch)) counts[ch] += 1;
    }
    var best = ','; var bestN = 0;
    Object.keys(counts).forEach((k) => { if (counts[k] > bestN) { bestN = counts[k]; best = k; } });
    return best;
  }

  // تجزیه‌گر CSV با پشتیبانی از فیلدهای داخل نقل‌قول، نقل‌قول تکراری و شکستن سطر داخل سلول
  function parseCsvText(text) {
    let src = String(text || '');
    if (src.charCodeAt(0) === 0xFEFF) src = src.slice(1);
    const delim = detectCsvDelimiter(src);
    const rows = [];
    let row = [];
    let field = '';
    let inQ = false;
    const pushRow = () => {
      row.push(field);
      field = '';
      rows.push(row); // سطرهای خالی هم نگه داشته می‌شوند تا شماره‌ی سطرها با فایل اصلی یکی باشد
      row = [];
    };
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (inQ) {
        if (ch === '"') {
          if (src[i + 1] === '"') { field += '"'; i++; } else inQ = false;
        } else field += ch;
      } else if (ch === '"' && field === '') {
        inQ = true;
      } else if (ch === delim) {
        row.push(field); field = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && src[i + 1] === '\n') i++;
        pushRow();
      } else field += ch;
    }
    if (field !== '' || row.length) pushRow();
    return rows;
  }

  // تاریخ: میلادی (YYYY-MM-DD / YYYY/MM/DD)، شمسی (YYYY/MM/DD)، سریال اکسل و ارقام فارسی
  function parseImportDate(raw) {
    const s0 = enDigits(String(raw == null ? '' : raw)).trim();
    if (!s0) return '';
    if (/^\d{5}(\.\d+)?$/.test(s0)) {
      const n = Number(s0);
      if (n > 20000 && n < 80000) {
        const dt = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
        const iso = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
        return validDateStr(iso) ? iso : null;
      }
    }
    let s = s0.replace(/[.\\]/g, '/').replace(/-/g, '/').replace(/\s+/g, ' ').trim();
    s = s.split(' ')[0];
    if (/^\d{8}$/.test(s)) s = `${s.slice(0, 4)}/${s.slice(4, 6)}/${s.slice(6, 8)}`;
    const m = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
    if (m) {
      const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3]);
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
      if (y >= 1700) {
        const dt = new Date(y, mo - 1, d);
        if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
        return isoOf(dt);
      }
      try {
        const g = jalaaliToGregorian(y, mo, d);
        const iso = `${g.gy}-${pad2(g.gm)}-${pad2(g.gd)}`;
        const back = toJalaali(g.gy, g.gm, g.gd);
        if (back.jy !== y || back.jm !== mo || back.jd !== d) return null;
        return validDateStr(iso) ? iso : null;
      } catch (e) { return null; }
    }
    const m2 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m2) {
      const d = Number(m2[1]); const mo = Number(m2[2]); const y = Number(m2[3]);
      if (y >= 1700) {
        const dt = new Date(y, mo - 1, d);
        if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
        return isoOf(dt);
      }
      return parseImportDate(`${y}/${mo}/${d}`);
    }
    return null;
  }

  // درصد: مقدار دقیق با تشخیص خارج از بازه (۰ تا ۱۰۰) و مقدار نامعتبر
  function parseImportPercentCheck(raw) {
    const original = String(raw == null ? '' : raw).trim();
    if (!original) return { ok: true, value: 0, empty: true };
    const s = enDigits(original).replace(/[٪%]/g, '').replace(/٫/g, '.').replace(/,/g, '').trim();
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s)) return { ok: false, invalid: true };
    const n = parseFloat(s);
    if (!Number.isFinite(n)) return { ok: false, invalid: true };
    if (n < 0 || n > 100) return { ok: false, outOfRange: true };
    return { ok: true, value: Math.round(n) };
  }
  function parseImportPercent(raw) {
    const r = parseImportPercentCheck(raw);
    return r.ok ? r.value : 0;
  }

  function mapImportStatus(raw) {
    const key = csvKey(raw);
    if (!key) return null;
    return CSV_STATUS_LOOKUP[key] || null;
  }
  function mapImportActionStatus(raw) {
    const key = actionStatusKey(raw);
    if (!key) return null;
    return ACTION_STATUS_LOOKUP[key] || null;
  }

  // تشخیص رشته‌ی کاری شناخته‌شده (نام مستعار/الگو)؛ در صورت نبود تطابق null برمی‌گرداند تا رشته‌ی جدید ساخته شود
  function matchImportDiscipline(raw) {
    const text = normalizeFaText(String(raw == null ? '' : raw));
    const key = csvKey(raw);
    if (!key) return null;
    if (CSV_DISCIPLINE_LOOKUP[key]) return CSV_DISCIPLINE_LOOKUP[key];
    if (key.includes('پیش') || key.includes('راهاندازی') || key.includes('راه اندازی') || key.includes('کمیسیون') || key.includes('commissioning') || key.includes('startup')) return 'precommissioning';
    if (key.includes('ابزار') || key.includes('instrument') || key.includes('bms') || key.includes('کنترل')) return 'instrumentation';
    if (key.includes('لوله') || key.includes('pipe')) return 'piping';
    if (key.includes('رنگ') || key.includes('عایق') || key.includes('paint') || key.includes('insul')) return 'painting';
    if (key.includes('مکانیک') || key.includes('تهویه') || key.includes('mech') || key.includes('hvac')) return 'mechanical';
    if (key.includes('برق') || key.includes('الکتر') || key.includes('electr')) return 'electrical';
    if (key.includes('عمران') || key.includes('ساز') || key.includes('ساختمان') || key.includes('civil') || key.includes('سیویل') || text.includes('سازه')) return 'civil';
    return null;
  }
  function mapImportDiscipline(raw) {
    return matchImportDiscipline(raw) || 'civil';
  }
  function importHashKey(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  // تجزیه‌ی ردیف‌ها به فعالیت‌ها
  // opts: { headerRow?: number, mapping?: Array<string|null>, source?: 'CSV'|'اکسل' }
  function parseProjectRows(rows, opts = {}) {
    const source = opts.source || 'CSV';
    const headerIdx = Number.isInteger(opts.headerRow) ? opts.headerRow : 0;
    if (!Array.isArray(rows) || !rows.length) return { error: `فایل ${source} خالی است.` };
    if (headerIdx < 0 || headerIdx >= rows.length) return { error: `سطر عنوان ستون‌ها (سطر ${faNum(headerIdx + 1)}) در فایل ${source} وجود ندارد.` };
    let mapping = Array.isArray(opts.mapping) ? opts.mapping : null;
    if (!mapping) mapping = (rows[headerIdx] || []).map((h) => autoMapHeader(h));
    return parseProjectsWithMapping(rows, headerIdx, mapping, { source });
  }

  function parseProjectsWithMapping(rows, headerIdx, mapping, opts = {}) {
    const source = opts.source || 'CSV';
    const gs = gSingular();
    const col = {};
    (mapping || []).forEach((field, idx) => {
      if (field && IMPORT_FIELD_IDS.indexOf(field) !== -1 && col[field] === undefined) col[field] = idx;
    });
    if (col.title === undefined) {
      return { error: `ستون «عنوان فعالیت» در فایل ${source} مشخص نشده است؛ در مرحله‌ی تطبیق ستون‌ها آن را انتخاب کنید.` };
    }
    if (rows.length <= headerIdx + 1) {
      return { error: `فایل ${source} پس از سطر عنوان، سطر داده‌ای ندارد.` };
    }
    const getVal = (row, field) => {
      const i = col[field];
      return i === undefined ? '' : String(row && row[i] != null ? row[i] : '').trim();
    };

    /* گروه‌ها: تطبیق با گروه‌های موجود (نام یا کد) و ساخت خودکار گروه‌های جدید */
    const existingByKey = new Map();
    state.franchises.forEach((f) => {
      existingByKey.set(normalizeFaText(f.name), f);
      if (f.code) existingByKey.set('code:' + normalizeFaText(f.code), f);
    });
    const newGroups = [];

    /* رشته‌ها: رشته‌های پیش‌فرض + رشته‌های سفارشی؛ رشته‌های ناشناخته‌ی فایل خودکار ساخته می‌شوند */
    const baseDisciplines = disciplineList().map((d) => ({ ...d }));
    const newDisciplines = [];
    const allDisciplinesNow = () => baseDisciplines.concat(newDisciplines);
    const resolveDiscipline = (raw) => {
      const text = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim().slice(0, 60);
      const fallback = baseDisciplines.find((d) => d.id === 'civil') || baseDisciplines[0] || DISCIPLINES[0];
      if (!text) return { d: fallback, created: null };
      const key = csvKey(text);
      let found = allDisciplinesNow().find((d) => csvKey(d.id) === key || csvKey(d.label) === key) || null;
      if (!found) {
        const aliasId = matchImportDiscipline(text);
        if (aliasId) found = allDisciplinesNow().find((d) => d.id === aliasId) || null;
      }
      if (found) return { d: found, created: null };
      let id = 'd-' + importHashKey(key);
      let n = 2;
      while (allDisciplinesNow().some((d) => d.id === id)) id = 'd-' + importHashKey(key) + '-' + n++;
      const created = { id, label: text, color: PALETTE[(baseDisciplines.length + newDisciplines.length) % PALETTE.length] };
      newDisciplines.push(created);
      return { d: created, created };
    };

    /* پیمانکاران: پیمانکاران جدید خودکار در فعالیت‌ها ثبت و در گزارش اعلام می‌شوند */
    const knownContractorKeys = new Set(allContractors().map(csvKey));
    const newContractors = [];

    const projects = [];
    const preview = [];
    const issues = [];
    const dateFields = [
      ['plannedStart', 'شروع برنامه‌ای'],
      ['plannedEnd', 'پایان برنامه‌ای'],
      ['actualStart', 'شروع واقعی'],
      ['actualEnd', 'پایان واقعی'],
      ['followUpDate', 'پیگیری'],
      ['updatedAt', 'بروزرسانی'],
    ];
    const pctFields = [
      ['plannedProgress', 'درصد برنامه‌ای'],
      ['actualProgress', 'درصد واقعی'],
    ];

    rows.slice(headerIdx + 1).forEach((row, ri) => {
      const rowNo = headerIdx + ri + 2; // شماره‌ی سطر در فایل (۱-based)
      if (!row || !row.some((c) => String(c == null ? '' : c).trim() !== '')) return; // سطر خالی

      const rowIssues = [];
      const title = getVal(row, 'title').replace(/\s+/g, ' ').trim().slice(0, 160);
      if (!title) rowIssues.push('عنوان فعالیت خالی است');

      const dates = {};
      dateFields.forEach(([field, label]) => {
        const raw = getVal(row, field);
        if (!raw) { dates[field] = ''; return; }
        const iso = parseImportDate(raw);
        if (iso === null) {
          dates[field] = '';
          rowIssues.push(`تاریخ ${label} نامعتبر است («${raw.slice(0, 30)}»)`);
        } else dates[field] = iso;
      });

      const pcts = {};
      pctFields.forEach(([field, label]) => {
        const raw = getVal(row, field);
        const res = parseImportPercentCheck(raw);
        if (res.outOfRange) rowIssues.push(`${label} خارج از بازه‌ی ۰ تا ۱۰۰ است («${raw.slice(0, 20)}»)`);
        else if (!res.ok) rowIssues.push(`${label} نامعتبر است («${raw.slice(0, 20)}»)`);
        pcts[field] = res.ok ? res.value : 0;
      });

      if (rowIssues.length) {
        issues.push({ row: rowNo, message: rowIssues.join('؛ ') });
        return;
      }

      const gRaw = getVal(row, 'group').replace(/\s+/g, ' ').slice(0, 120);
      const gKey = normalizeFaText(gRaw);
      let target = null;
      if (gKey) {
        target = existingByKey.get(gKey) || existingByKey.get('code:' + gKey) || newGroups.find((x) => x._key === gKey) || null;
      } else {
        target = state.franchises[0] || newGroups[0] || null;
      }
      if (!target) {
        const nextIdx = state.franchises.length + newGroups.length;
        const name = gRaw || `${gs} ${faNum(nextIdx + 1)}`;
        target = {
          id: uid('f'),
          name,
          code: 'G-' + pad2(nextIdx + 1),
          city: '',
          manager: '',
          phone: '',
          color: PALETTE[nextIdx % PALETTE.length],
          openedAt: '',
          description: '',
          createdAt: new Date().toISOString(),
          _key: normalizeFaText(name),
        };
        newGroups.push(target);
        existingByKey.set(normalizeFaText(name), target);
      }

      const discRes = resolveDiscipline(getVal(row, 'discipline'));
      const discipline = discRes.d.id;
      const plannedProgress = pcts.plannedProgress;
      let actualProgress = pcts.actualProgress;
      const ps = dates.plannedStart;
      const pe = dates.plannedEnd;
      const as = dates.actualStart;
      const ae = dates.actualEnd;
      let plannedEndIso = pe;
      let actualStartIso = as;
      let actualEndIso = ae;
      if (ps && plannedEndIso && plannedEndIso < ps) plannedEndIso = ps;
      if (actualEndIso && !actualStartIso) actualEndIso = '';
      if (actualStartIso && actualEndIso && actualEndIso < actualStartIso) actualEndIso = '';
      let status = mapImportStatus(getVal(row, 'status'));
      if (!status) {
        status = actualEndIso ? 'done' : (actualStartIso || actualProgress > 0 ? 'active' : 'notstarted');
      }
      if (status === 'done') actualProgress = 100;

      const actionStatusRaw = getVal(row, 'actionStatus');
      const importedActionStatus = mapImportActionStatus(actionStatusRaw);
      const actionStatus = importedActionStatus || defaultActionStatusForProject(status);
      const actionStatusKnown = !actionStatusRaw || !!importedActionStatus;
      const followUpRef = getVal(row, 'followUpRef').replace(/\s+/g, ' ').slice(0, 120);
      const lastAction = getVal(row, 'lastAction').replace(/\s+/g, ' ').slice(0, 1500);

      const contractor = getVal(row, 'contractor').replace(/\s+/g, ' ').slice(0, 120);
      const manager = getVal(row, 'manager').replace(/\s+/g, ' ').slice(0, 100);
      const description = getVal(row, 'description').slice(0, 1500);
      if (contractor) {
        const ck = csvKey(contractor);
        if (ck && !knownContractorKeys.has(ck)) {
          knownContractorKeys.add(ck);
          newContractors.push(contractor);
        }
      }

      projects.push({
        id: uid('p'),
        title,
        franchiseId: target.id,
        discipline,
        contractor,
        manager,
        plannedStart: ps || '',
        plannedEnd: plannedEndIso,
        actualStart: actualStartIso,
        actualEnd: actualEndIso,
        plannedProgress,
        actualProgress,
        status,
        actionStatus,
        followUpDate: dates.followUpDate || '',
        followUpRef,
        lastAction,
        updatedAt: dates.updatedAt || '',
        description,
        createdAt: new Date().toISOString(),
      });
      if (preview.length < 5) {
        preview.push({
          rowNo,
          title,
          groupName: target.name,
          groupIsNew: newGroups.indexOf(target) !== -1,
          disciplineLabel: discRes.d.label,
          disciplineIsNew: !!discRes.created,
          contractor,
          manager,
          plannedStart: ps || '',
          plannedEnd: plannedEndIso,
          actualStart: actualStartIso,
          actualEnd: actualEndIso,
          plannedProgress,
          actualProgress,
          statusLabel: (PROJECT_STATUS_MAP[status] || PROJECT_STATUS_MAP.notstarted).label,
          actionStatusLabel: (ACTION_STATUS_MAP[actionStatus] || ACTION_STATUS_MAP.open).label,
          actionStatusKnown,
          followUpDate: dates.followUpDate || '',
          followUpRef,
          lastAction,
          updatedAt: dates.updatedAt || '',
          description,
        });
      }
    });

    const skipReasons = issues.map((i) => `سطر ${faNum(i.row)}: ${i.message}`);
    return {
      projects, newGroups, newDisciplines, newContractors, preview, issues,
      skipped: issues.length, skipReasons,
      totalRows: Math.max(0, rows.length - headerIdx - 1),
    };
  }

  function parseCsvProjects(text) {
    return parseProjectRows(parseCsvText(text), { source: 'CSV' });
  }

  /* ---------- خواندن فایل‌های اکسل (xlsx / xls / xlsm / xlsb) با کتابخانه محلی ---------- */
  const EXCEL_EXT_RE = /\.(xlsx|xlsm|xlsb|xls)$/i;

  function isExcelFile(file) {
    return EXCEL_EXT_RE.test(file.name || '') || /spreadsheetml|ms-excel/i.test(file.type || '');
  }

  // تبدیل هر سلول اکسل به مقدار قابل فهم برای تجزیه‌گر
  // (تاریخ واقعی اکسل → ISO، درصد قالب‌بندی‌شده → عدد ۰ تا ۱۰۰، بقیه → متن/عدد)
  function excelCellValue(XLSX, cell, date1904) {
    if (!cell || cell.v == null) return '';
    const v = cell.v;
    if (v instanceof Date) return isNaN(v.getTime()) ? '' : isoOf(v);
    if (cell.t === 'n') {
      const fmt = cell.z ? String(cell.z) : '';
      let isDateFmt = false;
      try { isDateFmt = !!(XLSX.SSF && typeof XLSX.SSF.is_date === 'function' && XLSX.SSF.is_date(fmt)); } catch (e) { isDateFmt = false; }
      if (isDateFmt) {
        try {
          const dc = XLSX.SSF.parse_date_code(v, { date1904: !!date1904 });
          if (dc && dc.y && dc.m && dc.d) return `${dc.y}-${pad2(dc.m)}-${pad2(dc.d)}`;
        } catch (e) { /* ignore */ }
        return String(v);
      }
      if (fmt.indexOf('%') !== -1 && Math.abs(v) > 0 && Math.abs(v) <= 1.0000001) {
        return String(Math.round(v * 10000) / 100);
      }
      return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
    }
    if (cell.t === 'b') return v ? 'TRUE' : 'FALSE';
    if (cell.t === 'e') return '';
    return String(cell.w != null ? cell.w : v);
  }

  // شروع از سطر و ستون اول شیت تا شماره‌ی سطرها با Excel یکی باشد (حتی اگر داده از A5 شروع شده باشد)
  function excelSheetRows(XLSX, ws, date1904) {
    if (!ws || !ws['!ref']) return [];
    const range = XLSX.utils.decode_range(ws['!ref']);
    const lastRow = Math.min(range.e.r, 50000);
    const lastCol = Math.min(range.e.c, 200);
    const rows = [];
    for (let r = 0; r <= lastRow; r++) {
      const row = [];
      for (let c = 0; c <= lastCol; c++) {
        row.push(excelCellValue(XLSX, ws[XLSX.utils.encode_cell({ r, c })], date1904));
      }
      rows.push(row);
    }
    return rows;
  }

  // بررسی امضای فایل تا فایل‌های نامرتبط (مثلاً متن ساده با پسوند xlsx) به‌جای خطای مبهم رد شوند
  function looksLikeExcelBuffer(buffer, fileName) {
    const u = new Uint8Array(buffer || []);
    if (u.length < 8) return false;
    const zip = u[0] === 0x50 && u[1] === 0x4b && (u[2] === 0x03 || u[2] === 0x05 || u[2] === 0x07);
    if (/\.(xlsx|xlsm|xlsb)$/i.test(fileName || '')) return zip;
    const ole = u[0] === 0xD0 && u[1] === 0xCF && u[2] === 0x11 && u[3] === 0xE0;
    if (ole) return true;
    // برخی سامانه‌ها خروجی را با پسوند xls ولی به‌صورت جدول HTML/XML ذخیره می‌کنند
    let head = '';
    try { head = new TextDecoder('utf-8').decode(u.slice(0, 512)).replace(/^\uFEFF/, '').trimStart().toLowerCase(); } catch (e) { head = ''; }
    return head.startsWith('<') || head.startsWith('mime-version');
  }

  // خروجی: { sheets: [{ name, rows }] } یا { error }
  function readExcelWorkbook(buffer, fileName) {
    const XLSX = window.XLSX;
    if (!XLSX || typeof XLSX.read !== 'function') {
      return { error: 'کتابخانه خواندن فایل اکسل بارگذاری نشده است؛ صفحه را دوباره باز کنید یا فایل را با قالب CSV وارد کنید.' };
    }
    if (!looksLikeExcelBuffer(buffer, fileName)) {
      return { error: 'فایل انتخاب‌شده یک فایل اکسل معتبر (xlsx یا xls) نیست؛ اگر فایل CSV دارید با همان قالب وارد کنید.' };
    }
    let wb;
    try {
      // cellNF برای تشخیص قالب درصد و تاریخ روی سلول‌ها لازم است
      wb = XLSX.read(new Uint8Array(buffer), { type: 'array', cellNF: true });
    } catch (err) {
      console.error(err);
      return { error: 'خواندن فایل اکسل ناموفق بود؛ از سالم و بدون رمز بودن فایل (xlsx یا xls) مطمئن شوید.' };
    }
    const date1904 = !!(wb.Workbook && wb.Workbook.WBProps && wb.Workbook.WBProps.date1904);
    const names = Array.isArray(wb.SheetNames) ? wb.SheetNames : [];
    let sheets;
    try {
      sheets = names.map((name) => ({ name, rows: excelSheetRows(XLSX, wb.Sheets[name], date1904) }));
    } catch (err) {
      console.error(err);
      return { error: 'خواندن برگه‌های فایل اکسل ناموفق بود؛ فایل ممکن است ناقص یا دارای ساختار غیرمنتظره باشد.' };
    }
    if (!sheets.some((s) => s.rows.some((r) => r.some((c) => String(c).trim() !== '')))) {
      return { error: 'هیچ برگه‌ی دارای داده‌ای در فایل اکسل پیدا نشد.' };
    }
    return { sheets };
  }

  /* ---------- نگهداری تطبیق ستون‌ها در localStorage ---------- */
  function headerSignature(cols) {
    return (cols || []).map((c) => csvKey(c)).join('|');
  }
  function readMappingsStore() {
    try {
      const parsed = JSON.parse(localStorage.getItem(IMPORT_MAPPINGS_KEY) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (e) { return {}; }
  }
  function getSavedMapping(sig, colCount) {
    const store = readMappingsStore();
    const entry = store[sig];
    if (!entry || !Array.isArray(entry.fields) || entry.fields.length !== colCount) return null;
    const fields = entry.fields.map((f) => (IMPORT_FIELD_IDS.indexOf(f) !== -1 ? f : ''));
    return fields.indexOf('title') !== -1 ? fields : null;
  }
  function saveMappingForSignature(sig, mapping) {
    if (!sig) return false;
    try {
      const store = readMappingsStore();
      store[sig] = {
        headers: sig.split('|'),
        fields: (mapping || []).map((f) => (IMPORT_FIELD_IDS.indexOf(f) !== -1 ? f : '')),
        savedAt: new Date().toISOString(),
      };
      const keys = Object.keys(store);
      if (keys.length > 30) {
        keys.sort((a, b) => String(store[b].savedAt || '').localeCompare(String(store[a].savedAt || '')));
        keys.slice(30).forEach((k) => { delete store[k]; });
      }
      localStorage.setItem(IMPORT_MAPPINGS_KEY, JSON.stringify(store));
      return true;
    } catch (e) {
      console.warn('[پروژه‌یار] ذخیره‌ی تطبیق ستون‌ها ناموفق بود.', e);
      return false;
    }
  }

  /* ---------- ویزارد واردسازی ---------- */
  let importWiz = null;

  function firstTextRow(rows) {
    if (!Array.isArray(rows)) return -1;
    for (let i = 0; i < rows.length; i++) {
      if ((rows[i] || []).some((c) => String(c == null ? '' : c).trim() !== '')) return i;
    }
    return -1;
  }
  function firstDataSheetIdx(sheets) {
    const withHeader = sheets.findIndex((s) => s.rows.some((r) => (r || []).filter((c) => String(c == null ? '' : c).trim() !== '').length >= 2));
    if (withHeader !== -1) return withHeader;
    return sheets.findIndex((s) => firstTextRow(s.rows) !== -1);
  }
  // سطر عنوان مطابق قالب نمونه/قالب قبلی: همه‌ی ستون‌های غیرخالی شناخته‌شده‌اند و «عنوان فعالیت» دارد
  function isTemplateHeaderRow(row) {
    if (!Array.isArray(row)) return false;
    let count = 0;
    let hasTitle = false;
    for (const cell of row) {
      const raw = String(cell == null ? '' : cell).trim();
      if (!raw) continue;
      const field = autoMapHeaderStrict(raw);
      if (!field) return false;
      count += 1;
      if (field === 'title') hasTitle = true;
    }
    return count >= 1 && hasTitle;
  }
  function findLegacyTemplate(sheets) {
    if (!sheets.length) return null;
    let candidates = [0];
    if (sheets.length > 1) {
      const idx = firstDataSheetIdx(sheets);
      candidates = idx !== -1 ? [idx] : [];
    }
    for (const si of candidates) {
      const rows = sheets[si].rows;
      const r = firstTextRow(rows);
      if (r !== -1 && isTemplateHeaderRow(rows[r])) return { sheetIdx: si, headerRow: r };
    }
    return null;
  }
  function wizSheet(wiz) { return wiz.sheets[wiz.sheetIdx] || wiz.sheets[0] || { name: '', rows: [] }; }

  function startImportWizard(payload) {
    const sheets = (payload.sheets || []).filter((s) => s && Array.isArray(s.rows));
    if (!sheets.length || !sheets.some((s) => s.rows.some((r) => (r || []).some((c) => String(c == null ? '' : c).trim() !== '')))) { toast('برگه‌ای دارای داده برای واردسازی پیدا نشد.', 'error'); return; }
    const kind = payload.kind === 'excel' ? 'excel' : 'csv';
    const wiz = {
      kind,
      sourceLabel: kind === 'excel' ? 'اکسل' : 'CSV',
      fileName: payload.fileName || '',
      sheets,
      sheetIdx: 0,
      step: 'sheet',
      headerRow: 0,
      mapping: [],
      mappingSig: '',
      mappingFromSaved: false,
      mappingCache: {},
      mode: 'add',
      templatePath: false,
      result: null,
    };
    importWiz = wiz;
    const tpl = findLegacyTemplate(sheets);
    if (tpl) {
      // عنوان‌ها مطابق قالب قبلی/نمونه است؛ بدون ویزارد مستقیم به پیش‌نمایش می‌رویم
      wiz.sheetIdx = tpl.sheetIdx;
      wiz.headerRow = tpl.headerRow;
      wiz.templatePath = true;
      prepareMappingStep(wiz, { useSaved: true });
      buildPreviewResult(wiz);
      wiz.step = 'preview';
    } else if (sheets.length === 1) {
      wiz.sheetIdx = 0;
      enterHeaderStep(wiz);
    } else {
      const idx = firstDataSheetIdx(sheets);
      wiz.sheetIdx = idx !== -1 ? idx : 0;
      wiz.step = 'sheet';
    }
    renderWizard();
  }

  function enterHeaderStep(wiz) {
    const rows = wizSheet(wiz).rows;
    const defaultRow = firstTextRow(rows);
    wiz.headerRow = defaultRow !== -1 ? defaultRow : 0;
    wiz.step = 'header';
  }

  // ستون‌های قابل نمایش: تا آخرین ستون غیرخالی در سطر عنوان یا ۲۰ سطر اول داده (حداکثر ۸۰ ستون)
  function wizColumnHeaders(wiz) {
    const rows = wizSheet(wiz).rows;
    const headerRow = wiz.headerRow;
    const headerCells = rows[headerRow] || [];
    let colCount = 0;
    const scan = (row) => {
      if (!Array.isArray(row)) return;
      for (let i = row.length - 1; i >= 0; i--) {
        if (String(row[i] == null ? '' : row[i]).trim() !== '') { colCount = Math.max(colCount, i + 1); break; }
      }
    };
    scan(headerCells);
    for (let r = headerRow + 1; r < Math.min(rows.length, headerRow + 21); r++) scan(rows[r]);
    colCount = Math.min(colCount, 80);
    const names = [];
    for (let i = 0; i < colCount; i++) names.push(String(headerCells[i] == null ? '' : headerCells[i]).trim());
    return names;
  }

  // آماده‌سازی نگاشت برای سطر عنوان انتخاب‌شده: نگاشت ذخیره‌شده (در صورت وجود) یا تشخیص خودکار
  function prepareMappingStep(wiz, opts = {}) {
    const names = wizColumnHeaders(wiz);
    const sig = headerSignature(names);
    wiz.mappingSig = sig;
    wiz.mappingFromSaved = false;
    if (opts.useSaved !== false) {
      const saved = getSavedMapping(sig, names.length);
      if (saved) {
        wiz.mapping = saved.slice();
        wiz.mappingFromSaved = true;
        return;
      }
    }
    if (wiz.mappingCache[sig] && wiz.mappingCache[sig].length === names.length) {
      wiz.mapping = wiz.mappingCache[sig].slice();
      return;
    }
    // تشخیص خودکار؛ برای فیلدهای تکراری فقط اولین ستون انتخاب می‌شود
    const used = {};
    wiz.mapping = names.map((name) => {
      const f = autoMapHeader(name);
      if (!f || used[f]) return '';
      used[f] = true;
      return f;
    });
  }

  function mappingIssue(mapping) {
    const counts = {};
    (mapping || []).forEach((f) => { if (f) counts[f] = (counts[f] || 0) + 1; });
    if (!counts.title) return 'فیلد اجباری «عنوان فعالیت» به هیچ ستونی اختصاص نیافته است؛ آن را انتخاب کنید.';
    const dup = IMPORT_FIELD_IDS.find((id) => (counts[id] || 0) > 1);
    if (dup) return `فیلد «${importFieldLabel(dup)}» به بیش از یک ستون اختصاص یافته است؛ فقط یک ستون برای آن نگه دارید.`;
    return '';
  }

  function buildPreviewResult(wiz) {
    const sheet = wizSheet(wiz);
    wiz.result = parseProjectsWithMapping(sheet.rows, wiz.headerRow, wiz.mapping, { source: wiz.sourceLabel });
    if (wiz.result && !wiz.result.error) wiz.result.sheetName = sheet.name;
    return wiz.result;
  }

  function wizCellText(c) { return String(c == null ? '' : c).replace(/\s+/g, ' ').trim(); }
  function wizRowExcerpt(row, maxCells = 6, maxLen = 26) {
    const cells = (row || []).map(wizCellText).filter(Boolean);
    if (!cells.length) return '';
    return cells.slice(0, maxCells).map((c) => (c.length > maxLen ? c.slice(0, maxLen) + '…' : c)).join(' | ') + (cells.length > maxCells ? ' | …' : '');
  }

  function wizStepIndicator(wiz) {
    const steps = [];
    if (wiz.sheets.length > 1) steps.push({ id: 'sheet', label: 'انتخاب برگه' });
    steps.push({ id: 'header', label: 'سطر عنوان' }, { id: 'mapping', label: 'تطبیق ستون‌ها' }, { id: 'preview', label: 'پیش‌نمایش و ورود' });
    let currentId = wiz.step === 'replace-confirm' ? 'preview' : wiz.step;
    const curIdx = Math.max(0, steps.findIndex((s) => s.id === currentId));
    return `<ol class="wiz-steps" aria-label="مراحل واردسازی">${steps.map((s, i) => {
      const cls = i < curIdx ? 'is-done' : i === curIdx ? 'is-current' : '';
      return `<li class="wiz-step ${cls}" ${i === curIdx ? 'aria-current="step"' : ''}><span class="wiz-step-num">${i < curIdx ? icon('check', 12, 3) : faNum(i + 1)}</span><span>${esc(s.label)}</span></li>`;
    }).join('')}</ol>`;
  }

  function wizShell(wiz, bodyHtml, opts = {}) {
    const sheet = wizSheet(wiz);
    const subParts = [];
    if (wiz.fileName) subParts.push(`فایل «${wiz.fileName}»`);
    if (wiz.kind === 'excel' && sheet.name) subParts.push(`برگه «${sheet.name}»`);
    const html = `${modalHead(opts.title || 'واردسازی فعالیت‌ها از فایل', subParts.join(' • '))}
      <div class="modal-body wiz-body">
        ${opts.hideSteps ? '' : wizStepIndicator(wiz)}
        ${bodyHtml}
      </div>
      ${opts.foot || ''}`;
    openModal(html, { wide: true, label: opts.label || 'ویزارد واردسازی' });
  }

  function renderWizard() {
    const wiz = importWiz;
    if (!wiz) return;
    if (wiz.step === 'sheet') return renderWizSheet(wiz);
    if (wiz.step === 'header') return renderWizHeader(wiz);
    if (wiz.step === 'mapping') return renderWizMapping(wiz);
    if (wiz.step === 'replace-confirm') return renderWizReplaceConfirm(wiz);
    return renderWizPreview(wiz);
  }

  function renderWizSheet(wiz) {
    const cards = wiz.sheets.map((s, i) => {
      const firstRow = firstTextRow(s.rows);
      const nonEmpty = s.rows.filter((r) => (r || []).some((c) => wizCellText(c) !== '')).length;
      const empty = firstRow === -1;
      const active = i === wiz.sheetIdx;
      return `<button type="button" class="wiz-sheet-btn ${active ? 'is-active' : ''}" data-action="wiz-pick-sheet" data-sheet="${i}" ${empty ? 'disabled' : ''} ${active && !empty ? 'autofocus' : ''}>
        <span class="wiz-sheet-icon">${icon('fileSpreadsheet', 20)}</span>
        <span class="wiz-sheet-main">
          <strong>${esc(s.name || `برگه ${faNum(i + 1)}`)}</strong>
          <small>${empty ? 'خالی — داده‌ای برای واردسازی ندارد' : `${faNum(nonEmpty)} سطر دارای داده • اولین سطر دارای متن: سطر ${faNum(firstRow + 1)}`}</small>
        </span>
        <span class="wiz-sheet-go">${icon('chevronLeft', 18)}</span>
      </button>`;
    }).join('');
    const body = `<p class="wiz-lead">${icon('info', 15)} <span>این فایل <b>${faNum(wiz.sheets.length)} برگه</b> دارد. برگه‌ای که جدول فعالیت‌ها در آن قرار دارد را انتخاب کنید؛ در گام بعد سطر عنوان ستون‌ها را مشخص می‌کنید.</span></p>
      <div class="wiz-sheet-list">${cards}</div>`;
    const foot = `<div class="modal-foot wiz-foot">
        <button type="button" class="btn btn-ghost push" data-action="close-modal">${icon('x', 16)} انصراف</button>
      </div>`;
    wizShell(wiz, body, { title: 'انتخاب برگه‌ی فایل اکسل', label: 'انتخاب برگه برای واردسازی', foot });
  }

  function renderWizHeader(wiz) {
    const rows = wizSheet(wiz).rows;
    const hr = wiz.headerRow;
    const emptyRow = !(rows[hr] && rows[hr].some((c) => wizCellText(c) !== ''));
    const currentExcerpt = wizRowExcerpt(rows[hr], 6, 32);
    const rowIdxs = [];
    for (let i = 0; i < Math.min(rows.length, 10); i++) rowIdxs.push(i);
    if (hr >= 10 && hr < rows.length && rowIdxs.indexOf(hr) === -1) rowIdxs.push(hr);
    const rowButtons = rowIdxs.map((i) => {
      const ex = wizRowExcerpt(rows[i], 6, 28);
      const active = i === hr;
      return `<button type="button" class="wiz-row-btn ${active ? 'is-active' : ''}" data-action="wiz-pick-header-row" data-row="${i}" aria-pressed="${active}">
        <span class="wiz-row-no">سطر ${faNum(i + 1)}</span>
        <span class="wiz-row-text">${ex ? esc(ex) : '<i>سطر خالی</i>'}</span>
        <span class="wiz-row-check">${active ? icon('check', 14, 3) : ''}</span>
      </button>`;
    }).join('');
    const maxRow = faNum(Math.max(1, rows.length));
    const body = `<p class="wiz-lead">${icon('info', 15)} <span>سطری که <b>نام ستون‌ها</b> در آن است را انتخاب کنید. اگر چند سطر عنوان یا توضیح بالای جدول دارید، همان سطر جدول را برگزینید؛ سطرهای بالاتر نادیده گرفته می‌شوند.</span></p>
      <div class="wiz-row-field">
        <label for="wiz-header-row">شماره‌ی سطر عنوان ستون‌ها (در فایل)</label>
        <div class="wiz-row-input">
          <input class="input wiz-row-num" id="wiz-header-row" type="text" inputmode="numeric" autocomplete="off" dir="ltr" value="${faNum(hr + 1)}" aria-describedby="wiz-header-hint">
          <span id="wiz-header-hint" class="wiz-hint">از ۱ تا ${maxRow} • پیش‌فرض: اولین سطر دارای متن</span>
        </div>
      </div>
      ${emptyRow
        ? `<p class="wiz-alert">${icon('alert', 15)} <span>سطر ${faNum(hr + 1)} خالی است؛ سطری را انتخاب کنید که نام ستون‌ها در آن باشد.</span></p>`
        : `<p class="wiz-hint wiz-row-preview">${icon('fileSpreadsheet', 14)} <span>محتوای سطر ${faNum(hr + 1)}: ${esc(currentExcerpt || '—')}</span></p>`}
      <p class="wiz-subtitle">پیش‌نمایش سطرهای فایل (برای انتخاب کلیک کنید)</p>
      <div class="wiz-row-list">${rowButtons}</div>`;
    const backBtn = wiz.sheets.length > 1
      ? `<button type="button" class="btn btn-ghost push" data-action="wiz-go-step" data-step="sheet">${icon('arrowRight', 16)} انتخاب برگه</button>`
      : `<button type="button" class="btn btn-ghost push" data-action="close-modal">${icon('x', 16)} انصراف</button>`;
    const foot = `<div class="modal-foot wiz-foot">
        ${backBtn}
        <button type="button" class="btn btn-primary" data-action="wiz-header-next" ${emptyRow ? 'disabled' : ''}>ادامه: تطبیق ستون‌ها ${icon('arrowLeft', 16)}</button>
      </div>`;
    wizShell(wiz, body, { title: 'انتخاب سطر عنوان ستون‌ها', label: 'انتخاب سطر عنوان ستون‌ها', foot });
  }

  function renderWizMapping(wiz) {
    const rows = wizSheet(wiz).rows;
    const sampleRow = rows[wiz.headerRow + 1] || [];
    const names = wizColumnHeaders(wiz);
    const issue = mappingIssue(wiz.mapping);
    const fieldOptions = (selected) => IMPORT_FIELDS.map((f) => `<option value="${f.id}" ${selected === f.id ? 'selected' : ''}>${esc(f.id === 'group' ? `${gSingular()} / گروه` : f.label)}${f.required ? ' *' : ''}</option>`).join('');
    const colRows = names.map((name, i) => {
      const sample = wizCellText(sampleRow[i]);
      const selected = wiz.mapping[i] || '';
      const label = name || `(ستون ${faNum(i + 1)})`;
      return `<div class="wiz-map-row" data-wiz-col="${i}">
        <div class="wiz-map-src">
          <strong>${esc(label)}</strong>
          <small>ستون ${faNum(i + 1)} • نمونه: ${sample ? esc(sample.length > 24 ? sample.slice(0, 24) + '…' : sample) : '—'}</small>
        </div>
        <span class="wiz-map-arrow" aria-hidden="true">${icon('arrowLeft', 15)}</span>
        <div class="select-wrap wiz-map-select">
          <span data-icon="chevronDown" data-icon-size="16"></span>
          <select class="input" data-wiz-map="${i}" aria-label="فیلد داشبورد برای ستون ${esc(label)}">
            <option value="">— نادیده بگیر —</option>
            ${fieldOptions(selected)}
          </select>
        </div>
      </div>`;
    }).join('');
    const savedNote = wiz.mappingFromSaved
      ? `${icon('checkCircle', 15)} <span>تطبیق ذخیره‌شده‌ی قبلی برای همین عنوان‌های ستون به‌صورت خودکار اعمال شد؛ در صورت نیاز تغییر دهید. <button type="button" class="link-btn" data-action="wiz-auto-map">تشخیص خودکار مجدد</button></span>`
      : `${icon('info', 15)} <span>ستون‌های مشابه («شرح فعالیت»، «Activity»، «پیمانکار»، «% پیشرفت» و…) خودکار تشخیص داده شده‌اند. <button type="button" class="link-btn" data-action="wiz-auto-map">تشخیص خودکار مجدد</button></span>`;
    const body = `<p class="wiz-lead">${icon('info', 15)} <span>برای هر ستون فایل، فیلد متناظر در داشبورد را انتخاب کنید. فقط فیلد <b>«عنوان فعالیت»</b> اجباری است؛ ستون‌های بی‌ربط را روی «نادیده بگیر» بگذارید.</span></p>
      <p class="wiz-saved-note ${wiz.mappingFromSaved ? '' : 'is-soft'}">${savedNote}</p>
      <div class="wiz-map-head" aria-hidden="true"><span>نام ستون در فایل</span><span></span><span>فیلد در داشبورد</span></div>
      <div class="wiz-map-list">${colRows}</div>
      <p class="wiz-alert ${issue ? '' : 'is-hidden'}" id="wiz-map-error" role="alert">${icon('alert', 15)} <span>${esc(issue)}</span></p>
      <p class="wiz-hint wiz-save-hint">${icon('database', 14)} <span>این تطبیق برای همین عنوان‌های ستون در حافظه‌ی مرورگر ذخیره می‌شود و در واردسازی بعدی خودکار اعمال خواهد شد.</span></p>`;
    const foot = `<div class="modal-foot wiz-foot">
        <button type="button" class="btn btn-ghost push" data-action="wiz-go-step" data-step="header">${icon('arrowRight', 16)} بازگشت</button>
        <button type="button" class="btn btn-primary" id="wiz-mapping-next" data-action="wiz-mapping-next" ${issue ? 'disabled' : ''}>ادامه: پیش‌نمایش ${icon('arrowLeft', 16)}</button>
      </div>`;
    wizShell(wiz, body, { title: 'تطبیق ستون‌های فایل با فیلدهای داشبورد', label: 'تطبیق ستون‌ها', foot });
    refreshWizardMappingUi();
  }

  function refreshWizardMappingUi() {
    const wiz = importWiz;
    if (!wiz) return;
    const root = $('#modal-root');
    if (!root) return;
    const counts = {};
    (wiz.mapping || []).forEach((f) => { if (f) counts[f] = (counts[f] || 0) + 1; });
    root.querySelectorAll('[data-wiz-map]').forEach((sel) => {
      const f = wiz.mapping[Number(sel.dataset.wizMap)];
      const bad = !!f && counts[f] > 1;
      sel.classList.toggle('invalid', bad);
      if (bad) sel.setAttribute('aria-invalid', 'true'); else sel.removeAttribute('aria-invalid');
    });
    const issue = mappingIssue(wiz.mapping);
    const errEl = root.querySelector('#wiz-map-error');
    if (errEl) {
      errEl.classList.toggle('is-hidden', !issue);
      const span = errEl.querySelector('span');
      if (span) span.textContent = issue;
    }
    const nextBtn = root.querySelector('#wiz-mapping-next');
    if (nextBtn) nextBtn.disabled = !!issue;
  }

  function wizDash(v) {
    return v ? esc(v) : '<span class="wiz-dash">—</span>';
  }

  function renderWizPreview(wiz) {
    const r = wiz.result;
    const gs = gSingular();
    if (!r || r.error) {
      const errText = r && r.error ? r.error : 'تجزیه‌ی فایل ناموفق بود.';
      const body = `<p class="wiz-alert">${icon('alert', 16)} <span>${esc(errText)}</span></p>`;
      const foot = `<div class="modal-foot wiz-foot">
          <button type="button" class="btn btn-ghost push" data-action="wiz-go-step" data-step="mapping">${icon('arrowRight', 16)} بازگشت به تطبیق ستون‌ها</button>
          <button type="button" class="btn btn-ghost" data-action="close-modal">انصراف</button>
        </div>`;
      return wizShell(wiz, body, { title: 'پیش‌نمایش واردسازی', label: 'پیش‌نمایش واردسازی', foot });
    }

    const valid = r.projects.length;
    const issueCount = r.issues.length;
    const emptyValid = valid === 0;
    const summary = `<div class="wiz-summary">
        <span class="wiz-sum-stat is-ok"><b>${faNum(valid)}</b><small>فعالیت معتبر</small></span>
        <span class="wiz-sum-stat ${issueCount ? 'is-bad' : ''}"><b>${faNum(issueCount)}</b><small>ردیف دارای خطا</small></span>
        <span class="wiz-sum-stat"><b>${faNum(r.totalRows)}</b><small>کل ردیف‌های داده</small></span>
        <span class="wiz-sum-stat"><b>${faNum(wiz.headerRow + 1)}</b><small>سطر عنوان</small></span>
      </div>`;

    const previewRowsHtml = r.preview.map((p) => `<tr>
        <td class="wiz-td-row">${faNum(p.rowNo)}</td>
        <td class="wiz-td-title">${esc(p.title)}</td>
        <td>${esc(p.groupName)}${p.groupIsNew ? ' <span class="wiz-tag-new">جدید</span>' : ''}</td>
        <td>${esc(p.disciplineLabel)}${p.disciplineIsNew ? ' <span class="wiz-tag-new">جدید</span>' : ''}</td>
        <td>${wizDash(p.contractor)}</td>
        <td>${wizDash(p.manager)}</td>
        <td dir="ltr" class="wiz-td-date">${wizDash(p.plannedStart)}<br>${wizDash(p.plannedEnd)}</td>
        <td dir="ltr" class="wiz-td-date">${wizDash(p.actualStart)}<br>${wizDash(p.actualEnd)}</td>
        <td class="wiz-td-pct">${faNum(p.plannedProgress)}٪<br>${faNum(p.actualProgress)}٪</td>
        <td>${esc(p.statusLabel)}</td>
        <td>${esc(p.actionStatusLabel || '')}${p.actionStatusKnown === false ? '<br><small class="muted">نامشخص (پیش‌فرض)</small>' : ''}</td>
        <td dir="ltr" class="wiz-td-date">${wizDash(p.followUpDate)}</td>
        <td>${wizDash(p.followUpRef)}</td>
        <td class="wiz-td-desc" title="${esc(p.lastAction || '')}">${p.lastAction ? esc(p.lastAction.length > 30 ? p.lastAction.slice(0, 30) + '…' : p.lastAction) : '<span class="wiz-dash">—</span>'}</td>
        <td dir="ltr" class="wiz-td-date">${wizDash(p.updatedAt)}</td>
        <td class="wiz-td-desc" title="${esc(p.description)}">${p.description ? esc(p.description.length > 36 ? p.description.slice(0, 36) + '…' : p.description) : '<span class="wiz-dash">—</span>'}</td>
      </tr>`).join('');

    const previewBlock = emptyValid ? '' : `<p class="wiz-subtitle">پیش‌نمایش ${faNum(Math.min(5, r.preview.length))} ردیف اول (از ${faNum(valid)} فعالیت معتبر) — مقادیر تبدیل‌شده</p>
      <div class="wiz-table-wrap" tabindex="0" role="region" aria-label="جدول پیش‌نمایش فعالیت‌های تبدیل‌شده">
        <table class="wiz-table">
          <thead><tr>
            <th>ردیف</th><th>عنوان فعالیت</th><th>${esc(gs)} / گروه</th><th>رشته‌ی کاری</th><th>پیمانکار</th><th>مسئول</th>
            <th>برنامه‌ای (شروع / پایان)</th><th>واقعی (شروع / پایان)</th><th>پیشرفت برنامه‌ای / واقعی</th><th>وضعیت</th>
            <th>وضعیت اقدام</th><th>تاریخ پیگیری</th><th>مرجع پیگیری</th><th>آخرین اقدام انجام‌شده</th><th>تاریخ بروزرسانی</th><th>توضیحات</th>
          </tr></thead>
          <tbody>${previewRowsHtml}</tbody>
        </table>
      </div>`;

    const newChips = [];
    if (r.newGroups.length) newChips.push(`<span class="chip wiz-chip-new">${esc(gs)} جدید: ${r.newGroups.map((g) => `«${esc(g.name)}»`).join('، ')}</span>`);
    if (r.newDisciplines.length) newChips.push(`<span class="chip wiz-chip-new">رشته‌ی کاری جدید: ${r.newDisciplines.map((d) => `«${esc(d.label)}»`).join('، ')}</span>`);
    if (r.newContractors.length) newChips.push(`<span class="chip wiz-chip-new">پیمانکار جدید: ${r.newContractors.slice(0, 5).map((c) => `«${esc(c)}»`).join('، ')}${r.newContractors.length > 5 ? ' و…' : ''}</span>`);
    const newBlock = newChips.length
      ? `<div class="wiz-new-list"><span class="wiz-new-title">${icon('sparkles', 14)} موارد جدید خودکار ساخته می‌شوند:</span>${newChips.join('')}</div>`
      : '';

    const issuesHtml = issueCount
      ? `<div class="wiz-issues">
          <strong>${icon('alert', 15)} ${faNum(issueCount)} ردیف دارای خطا — وارد نمی‌شود:</strong>
          <ul>${r.issues.slice(0, 15).map((it) => `<li><b>سطر ${faNum(it.row)}:</b> ${esc(it.message)}</li>`).join('')}</ul>
          ${issueCount > 15 ? `<p class="wiz-hint">و ${faNum(issueCount - 15)} ردیف دیگر با خطا.</p>` : ''}
        </div>`
      : '';

    const modesBlock = emptyValid ? '' : `<fieldset class="wiz-modes">
        <legend>نحوه‌ی ورود داده‌ها</legend>
        <label class="wiz-mode ${wiz.mode === 'add' ? 'is-active' : ''}">
          <input type="radio" name="wiz-mode" value="add" ${wiz.mode === 'add' ? 'checked' : ''}>
          <span class="wiz-mode-main"><strong>افزودن به داده‌های فعلی</strong><small>${faNum(valid)} فعالیت به فعالیت‌های فعلی اضافه می‌شود؛ داده‌های قبلی دست‌نخورده می‌مانند.</small></span>
        </label>
        <label class="wiz-mode wiz-mode-replace ${wiz.mode === 'replace' ? 'is-active' : ''}">
          <input type="radio" name="wiz-mode" value="replace" ${wiz.mode === 'replace' ? 'checked' : ''}>
          <span class="wiz-mode-main"><strong>جایگزینی همه‌ی فعالیت‌ها</strong><small>${faNum(state.projects.length)} فعالیت فعلی و ${faNum(state.tasks.length)} وظیفه حذف و ${faNum(valid)} فعالیت این فایل جایگزین می‌شود. پیش از جایگزینی، پشتیبان JSON داده‌های فعلی به‌صورت خودکار در مرورگر ذخیره می‌شود.</small></span>
        </label>
      </fieldset>`;

    const body = `${wiz.templatePath ? `<p class="wiz-saved-note is-soft">${icon('checkCircle', 15)} <span>عنوان‌های این فایل با قالب نمونه/قالب قبلی مطابقت داشت؛ بدون نیاز به تطبیق دستی مستقیم به پیش‌نمایش آمدید. با «ویرایش تطبیق ستون‌ها» می‌توانید نگاشت را تغییر دهید.</span></p>` : ''}
      ${summary}
      ${previewBlock}
      ${newBlock}
      ${issuesHtml}
      ${emptyValid ? `<p class="wiz-alert">${icon('alert', 16)} <span>هیچ ردیف معتبری پیدا نشد؛ هیچ تغییری در داده‌ها اعمال نمی‌شود. فایل یا تطبیق ستون‌ها را اصلاح کنید.</span></p>` : modesBlock}`;

    let foot;
    if (emptyValid) {
      foot = `<div class="modal-foot wiz-foot">
          <button type="button" class="btn btn-ghost push" data-action="wiz-go-step" data-step="mapping">${icon('arrowRight', 16)} بازگشت به تطبیق ستون‌ها</button>
          <button type="button" class="btn btn-ghost" data-action="close-modal">انصراف</button>
        </div>`;
    } else {
      const applyLabel = wiz.mode === 'replace' ? 'ادامه: جایگزینی با تأیید' : `افزودن ${faNum(valid)} فعالیت`;
      foot = `<div class="modal-foot wiz-foot">
          <button type="button" class="btn btn-ghost push" data-action="wiz-go-step" data-step="mapping">${icon('arrowRight', 16)} ویرایش تطبیق ستون‌ها</button>
          <button type="button" class="btn btn-ghost" data-action="close-modal">انصراف</button>
          <button type="button" class="btn ${wiz.mode === 'replace' ? 'btn-danger' : 'btn-primary'}" id="wiz-apply-btn" data-action="wiz-apply">${icon(wiz.mode === 'replace' ? 'trash' : 'check', 16)} <span id="wiz-apply-label">${applyLabel}</span></button>
        </div>`;
    }
    wizShell(wiz, body, { title: 'پیش‌نمایش واردسازی فعالیت‌ها', label: 'پیش‌نمایش واردسازی', foot });
  }

  function refreshWizardModeUi() {
    const wiz = importWiz;
    if (!wiz || !wiz.result || wiz.result.error) return;
    const root = $('#modal-root');
    if (!root) return;
    const n = wiz.result.projects.length;
    root.querySelectorAll('[name="wiz-mode"]').forEach((inp) => {
      const card = inp.closest('.wiz-mode');
      if (card) card.classList.toggle('is-active', inp.value === wiz.mode);
    });
    const btn = root.querySelector('#wiz-apply-btn');
    if (btn) {
      const replace = wiz.mode === 'replace';
      btn.classList.toggle('btn-primary', !replace);
      btn.classList.toggle('btn-danger', replace);
      const span = btn.querySelector('#wiz-apply-label');
      if (span) span.textContent = replace ? 'ادامه: جایگزینی با تأیید' : `افزودن ${faNum(n)} فعالیت`;
      const svg = btn.querySelector('svg');
      if (svg) svg.outerHTML = icon(replace ? 'trash' : 'check', 16);
    }
  }

  function renderWizReplaceConfirm(wiz) {
    const r = wiz.result;
    const n = r.projects.length;
    const oldP = state.projects.length;
    const oldT = state.tasks.length;
    const body = `<div class="wiz-confirm">
        <span class="confirm-icon">${icon('alert', 26)}</span>
        <h3 id="wiz-confirm-title">جایگزینی همه‌ی فعالیت‌های فعلی؟</h3>
        <p>با تأیید این مرحله، <b>${faNum(oldP)} فعالیت</b> و <b>${faNum(oldT)} وظیفه</b> فعلی حذف و <b>${faNum(n)} فعالیت</b> از فایل جایگزین می‌شود. این کار قابل بازگشت نیست مگر از پشتیبان.</p>
        <ul class="wiz-confirm-list">
          <li>${icon('database', 15)} <span>پیش از جایگزینی، پشتیبان JSON داده‌های فعلی به‌صورت خودکار در حافظه‌ی مرورگر (localStorage) ذخیره می‌شود.</span></li>
          <li>${icon('check', 15)} <span>${faNum(r.newGroups.length)} ${esc(gSingular())} جدید ساخته می‌شود${r.newGroups.length ? ': ' + r.newGroups.map((g) => `«${esc(g.name)}»`).join('، ') : ''}؛ ${esc(gPlural())} بدون فعالیت به ${esc(gPlural())} استفاده‌شده در فایل محدود می‌شوند.</span></li>
          ${r.newDisciplines.length ? `<li>${icon('check', 15)} <span>رشته‌ی کاری جدید: ${r.newDisciplines.map((d) => `«${esc(d.label)}»`).join('، ')}.</span></li>` : ''}
          <li>${icon('info', 15)} <span>${faNum(r.skipped)} ردیف دارای خطای فایل وارد نمی‌شود.</span></li>
        </ul>
      </div>`;
    const foot = `<div class="modal-foot wiz-foot">
        <button type="button" class="btn btn-ghost push" data-action="wiz-go-step" data-step="preview">${icon('arrowRight', 16)} بازگشت به پیش‌نمایش</button>
        <button type="button" class="btn btn-danger" data-action="wiz-confirm-replace">${icon('trash', 16)} بله، همه را جایگزین کن</button>
      </div>`;
    wizShell(wiz, body, { title: 'تأیید جایگزینی همه‌ی فعالیت‌ها', label: 'تأیید جایگزینی', hideSteps: true, foot });
  }

  function applyWizardAdd(wiz) {
    const r = wiz.result;
    if (!r || r.error || !r.projects.length) return;
    const count = r.projects.length;
    const skipped = r.skipped;
    r.newGroups.forEach((g) => { const copy = { ...g }; delete copy._key; state.franchises.push(copy); });
    if (!Array.isArray(state.disciplines) || !state.disciplines.length) state.disciplines = DISCIPLINES.map((d) => ({ ...d }));
    r.newDisciplines.forEach((d) => {
      if (!state.disciplines.some((x) => x.id === d.id)) state.disciplines.push({ id: d.id, label: d.label, color: d.color });
    });
    r.projects.forEach((p) => { state.projects.push(p); });
    ui.followUpFilters = freshFollowUpFilters();
    saveMappingForSignature(wiz.mappingSig, wiz.mapping);
    save();
    closeModal();
    toast(`${faNum(count)} فعالیت از ${wiz.sourceLabel} وارد شد${skipped ? ` و ${faNum(skipped)} ردیف دارای خطا نادیده گرفته شد` : ''}.`, 'success');
    render();
  }

  function applyWizardReplace(wiz) {
    const r = wiz.result;
    if (!r || r.error || !r.projects.length) return;
    // ۱) پشتیبان JSON خودکار از داده‌های فعلی پیش از جایگزینی
    let backupOk = false;
    try {
      localStorage.setItem(AUTO_BACKUP_KEY, JSON.stringify({
        app: 'projectyar', version: DATA_VERSION, savedAt: new Date().toISOString(), source: wiz.sourceLabel, data: state,
      }));
      backupOk = true;
    } catch (e) {
      console.warn('[پروژه‌یار] ذخیره‌ی پشتیبان خودکار ناموفق بود.', e);
      backupOk = false;
    }
    if (!backupOk) {
      toast('ذخیره‌ی پشتیبان خودکار پیش از جایگزینی ناموفق بود (احتمالاً فضای حافظه‌ی مرورگر پر است)؛ جایگزینی انجام نشد.', 'error');
      return;
    }
    // ۲) گروه‌های استفاده‌شده در فایل: گروه‌های موجود (با حفظ اطلاعات) + گروه‌های جدید
    const usedFranchiseIds = new Set(r.projects.map((p) => p.franchiseId));
    const keptFranchises = state.franchises.filter((f) => usedFranchiseIds.has(f.id));
    const addedFranchises = r.newGroups.map((g) => { const copy = { ...g }; delete copy._key; return copy; });
    // ۳) رشته‌ها: پیش‌فرض‌ها + رشته‌های سفارشی استفاده‌شده + رشته‌های جدید
    const builtinIds = new Set(DISCIPLINES.map((d) => d.id));
    const usedDiscIds = new Set(r.projects.map((p) => p.discipline));
    const prevCustom = (Array.isArray(state.disciplines) ? state.disciplines : []).filter((d) => !builtinIds.has(d.id) && usedDiscIds.has(d.id));
    const discMap = new Map();
    DISCIPLINES.concat(prevCustom, r.newDisciplines).forEach((d) => {
      if (!discMap.has(d.id)) discMap.set(d.id, { id: d.id, label: d.label, color: d.color });
    });
    const nextProjects = r.projects.map((p) => ({ ...p }));
    state = {
      version: DATA_VERSION,
      settings: { ...(state.settings || {}), groupLabel: { ...groupLabel() } },
      franchises: keptFranchises.concat(addedFranchises),
      disciplines: Array.from(discMap.values()),
      projects: nextProjects,
      tasks: [],
    };
    ui.projectFilters = freshProjectFilters();
    ui.taskFilters = freshTaskFilters();
    ui.followUpFilters = freshFollowUpFilters();
    saveMappingForSignature(wiz.mappingSig, wiz.mapping);
    save();
    closeModal();
    toast(`${faNum(nextProjects.length)} فعالیت جایگزین شد؛ پشتیبان خودکار داده‌های قبلی در حافظه‌ی مرورگر ذخیره شد.`, 'success');
    render();
  }

  function wizardHeaderNext() {
    const wiz = importWiz;
    if (!wiz) return;
    const rows = wizSheet(wiz).rows;
    const row = rows[wiz.headerRow];
    if (!row || !row.some((c) => wizCellText(c) !== '')) {
      toast('سطر انتخابی خالی است؛ سطری را انتخاب کنید که نام ستون‌ها در آن باشد.', 'error');
      return;
    }
    prepareMappingStep(wiz, { useSaved: true });
    wiz.step = 'mapping';
    renderWizard();
  }

  function wizardMappingNext() {
    const wiz = importWiz;
    if (!wiz) return;
    const issue = mappingIssue(wiz.mapping);
    if (issue) {
      refreshWizardMappingUi();
      toast(issue, 'error');
      return;
    }
    wiz.mappingCache[wiz.mappingSig] = wiz.mapping.slice();
    saveMappingForSignature(wiz.mappingSig, wiz.mapping);
    buildPreviewResult(wiz);
    wiz.step = 'preview';
    renderWizard();
  }

  function decodeCsvBuffer(buffer) {
    let text = '';
    try { text = new TextDecoder('utf-8').decode(buffer); } catch (e) { text = ''; }
    // فایل‌های CSV ذخیره‌شده از Excel فارسی گاهی UTF-8 نیستند (کدپیج ویندوز)؛ در صورت وجود کاراکتر نامعتبر، windows-1256 را امتحان کن
    if (!text || text.indexOf('\uFFFD') !== -1) {
      try {
        const alt = new TextDecoder('windows-1256').decode(buffer);
        if (alt && (alt.indexOf('\uFFFD') === -1 || text.indexOf('\uFFFD') !== -1)) text = alt;
      } catch (e) { /* ignore */ }
    }
    return text;
  }

  function readAutoBackupInfo() {
    try {
      const raw = localStorage.getItem(AUTO_BACKUP_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const data = parsed && parsed.data ? parsed.data : parsed;
      if (!data || typeof data !== 'object') return null;
      return {
        raw,
        savedAt: parsed && parsed.savedAt ? String(parsed.savedAt) : '',
        projects: Array.isArray(data.projects) ? data.projects.length : 0,
      };
    } catch (e) { return null; }
  }

  function handleImportFile(file) {
    if (!file) return;
    const isExcel = isExcelFile(file);
    const kind = isExcel ? 'اکسل' : 'CSV';
    if (file.size > 8 * 1024 * 1024) { toast(`حجم فایل ${kind} بیش از حد مجاز (۸ مگابایت) است.`, 'error'); return; }
    const reader = new FileReader();
    if (isExcel) {
      reader.onload = () => {
        const read = readExcelWorkbook(reader.result, file.name || '');
        if (read.error) { toast(read.error, 'error'); return; }
        startImportWizard({ kind: 'excel', fileName: file.name || '', sheets: read.sheets });
      };
      reader.onerror = () => toast('خواندن فایل اکسل ناموفق بود.', 'error');
      reader.readAsArrayBuffer(file);
      return;
    }
    reader.onload = () => {
      const text = decodeCsvBuffer(reader.result);
      const rows = parseCsvText(text);
      if (!rows.some((r) => r.some((c) => String(c).trim() !== ''))) { toast('فایل CSV خالی است یا داده‌ای برای واردسازی ندارد.', 'error'); return; }
      startImportWizard({ kind: 'csv', fileName: file.name || '', sheets: [{ name: 'CSV', rows }] });
    };
    reader.onerror = () => toast('خواندن فایل CSV ناموفق بود.', 'error');
    reader.readAsArrayBuffer(file);
  }
  // ردیف‌های قالب نمونه (مشترک بین قالب CSV و Excel)
  function templateRows() {
    const gs = gSingular();
    const isoToJalaliSlash = (iso) => {
      try {
        const [gy, gm, gd] = iso.split('-').map(Number);
        const j = toJalaali(gy, gm, gd);
        return `${j.jy}/${pad2(j.jm)}/${pad2(j.jd)}`;
      } catch (e) { return ''; }
    };
    const headers = ['عنوان فعالیت', gs, 'رشته کاری', 'پیمانکار', 'مسئول', 'تاریخ شروع برنامه‌ای', 'تاریخ پایان برنامه‌ای', 'تاریخ شروع واقعی', 'تاریخ پایان واقعی', 'پیشرفت برنامه‌ای', 'پیشرفت واقعی', 'وضعیت', 'وضعیت اقدام', 'تاریخ پیگیری', 'مرجع پیگیری کننده', 'آخرین اقدام انجام شده', 'تاریخ بروزرسانی', 'توضیحات'];
    const rows = [
      headers,
      ['فونداسیون و اسکلت بتنی', `${gs} نمونه ۱`, 'عمران', 'شرکت عمران آبان', 'امیر حسینی', isoToJalaliSlash(addDays(-30)), isoToJalaliSlash(addDays(20)), isoToJalaliSlash(addDays(-28)), '', 60, 45, 'در حال انجام', 'در حال پیگیری', isoToJalaliSlash(addDays(3)), 'امیر حسینی / دفتر فنی', 'پیگیری تأمین میلگرد و تأیید نقشه‌های اجرایی', addDays(-1), 'نمونه ردیف در حال انجام با تاریخ شمسی'],
      ['نصب روشنایی و تابلوهای برق', `${gs} نمونه ۲`, 'برق', 'برق و صنعت پارس', 'رضا کریمی', isoToJalaliSlash(addDays(-60)), isoToJalaliSlash(addDays(-10)), isoToJalaliSlash(addDays(-58)), isoToJalaliSlash(addDays(-8)), 100, 100, 'تکمیل', 'بسته‌شده', '', 'رضا کریمی', 'تحویل مدارک و تست نهایی روشنایی انجام شد', addDays(-8), 'نمونه ردیف تکمیل‌شده'],
      ['تست و راه‌اندازی تجهیزات', `${gs} نمونه ۱`, 'پیش‌راه‌اندازی', '', 'حسین محمدنژاد', addDays(5), addDays(25), '', '', 0, 0, 'شروع‌نشده', 'باز', addDays(12), 'حسین محمدنژاد', 'هماهنگی جلسه‌ی راه‌اندازی با پیمانکار', addDays(-2), 'نمونه با تاریخ میلادی'],
    ];
    return { headers, rows };
  }

  function exportExcelTemplate() {
    const XLSX = window.XLSX;
    if (!XLSX || !XLSX.utils || typeof XLSX.writeFile !== 'function') {
      toast('کتابخانه اکسل بارگذاری نشده است؛ از «دانلود قالب CSV» استفاده کنید.', 'error');
      return;
    }
    try {
      const { rows } = templateRows();
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!cols'] = rows[0].map((h, i) => ({ wch: i === rows[0].length - 1 ? 38 : Math.max(14, String(h).length + 4) }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'فعالیت‌ها');
      XLSX.writeFile(wb, 'projectyar-template.xlsx');
      toast('قالب Excel دانلود شد؛ نمونه‌ها را با فعالیت‌های واقعی جایگزین کنید و همان فایل را وارد نمایید.', 'success');
    } catch (err) {
      console.error(err);
      toast('تهیه قالب Excel ناموفق بود.', 'error');
    }
  }

  function exportCsvTemplate() {
    const { rows } = templateRows();
    const escCell = (v) => {
      const s = String(v == null ? '' : v);
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = '\uFEFF' + rows.map((r) => r.map(escCell).join(',')).join('\r\n') + '\r\n';
    try {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'projectyar-csv-template.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast('قالب CSV دانلود شد؛ آن را در Excel باز کنید و فعالیت‌ها را جایگزین نمونه‌ها نمایید.', 'success');
    } catch (err) {
      console.error(err);
      toast('تهیه قالب CSV ناموفق بود.', 'error');
    }
  }

  /* ========================================================================
     ۱۷) عملیات (اکشن‌ها)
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
  function clearFollowUpFilters() {
    ui.followUpFilters = freshFollowUpFilters();
    render();
    const s = $('#followup-search'); if (s) s.focus({ preventScroll: true });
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
    'set-group-preset': (el) => {
      const singular = el.dataset.singular || '';
      if (!singular) return;
      saveGroupLabel(singular, el.dataset.plural || '');
    },
    goto: (el) => navigate(el.dataset.view),
    'new-franchise': () => openFranchiseModal(),
    'edit-franchise': (el) => openFranchiseModal(el.dataset.id),
    'delete-franchise': (el) => askDeleteFranchise(el.dataset.id),
    'franchise-projects': (el) => {
      const f = getFranchise(el.dataset.id);
      ui.projectFilters = { ...freshProjectFilters(), franchise: el.dataset.id };
      navigate('projects');
      if (f) toast(`فعالیت‌های «${f.name}» نمایش داده می‌شود.`, 'info');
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
    'clear-followup-filters': () => clearFollowUpFilters(),
    'fu-quick-filter': (el) => {
      const id = el.dataset.status || 'all';
      ui.followUpFilters.actionStatus = id === 'all' ? 'all' : (ACTION_STATUS_MAP[id] ? id : 'all');
      render();
    },
    'edit-action': (el) => openActionModal(el.dataset.id),
    'new-followup': (el) => openActionModal(el.dataset.id),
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
    'restore-auto-backup': () => {
      const info = readAutoBackupInfo();
      if (!info) { toast('پشتیبان خودکاری پیش از جایگزینی ذخیره نشده است.', 'info'); return; }
      importDataFromText(info.raw);
    },
    'export-excel-template': () => exportExcelTemplate(),
    'export-csv-template': () => exportCsvTemplate(),
    'wiz-pick-sheet': (el) => {
      const wiz = importWiz;
      if (!wiz) return;
      const idx = Number(el.dataset.sheet);
      if (!Number.isInteger(idx) || idx < 0 || idx >= wiz.sheets.length) return;
      wiz.sheetIdx = idx;
      wiz.templatePath = false;
      wiz.mappingCache = {};
      enterHeaderStep(wiz);
      renderWizard();
    },
    'wiz-pick-header-row': (el) => {
      const wiz = importWiz;
      if (!wiz) return;
      const rows = wizSheet(wiz).rows;
      const row = Number(el.dataset.row);
      if (!Number.isInteger(row) || row < 0 || row >= rows.length) return;
      wiz.headerRow = row;
      renderWizard();
    },
    'wiz-header-next': () => wizardHeaderNext(),
    'wiz-go-step': (el) => {
      const wiz = importWiz;
      if (!wiz) return;
      const step = el.dataset.step;
      if (step === 'sheet') {
        if (wiz.sheets.length > 1) { wiz.step = 'sheet'; renderWizard(); }
        return;
      }
      if (step === 'header') { wiz.step = 'header'; renderWizard(); return; }
      if (step === 'mapping') { wiz.step = 'mapping'; renderWizard(); return; }
      if (step === 'preview') {
        if (wiz.result && !wiz.result.error) { wiz.step = 'preview'; renderWizard(); }
      }
    },
    'wiz-auto-map': () => {
      const wiz = importWiz;
      if (!wiz) return;
      delete wiz.mappingCache[wiz.mappingSig];
      prepareMappingStep(wiz, { useSaved: false });
      renderWizard();
    },
    'wiz-mapping-next': () => wizardMappingNext(),
    'wiz-apply': () => {
      const wiz = importWiz;
      if (!wiz || !wiz.result || wiz.result.error || !wiz.result.projects.length) return;
      if (wiz.mode === 'replace') { wiz.step = 'replace-confirm'; renderWizard(); return; }
      applyWizardAdd(wiz);
    },
    'wiz-confirm-replace': () => {
      const wiz = importWiz;
      if (wiz) applyWizardReplace(wiz);
    },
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
     ۱۸) رویدادها
     ======================================================================== */
  let searchTimer = null;
  function scheduleSearchRender() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const el = document.activeElement;
      const caret = el && el.dataset && el.dataset.input === '1' && typeof el.selectionStart === 'number' ? el.selectionStart : null;
      render();
      if (caret !== null && el && el.id) {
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
    if (!el.matches) return;
    if (el.matches('#import-file')) {
      const file = el.files && el.files[0];
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) { toast('حجم فایل پشتیبان بیش از حد مجاز (۸ مگابایت) است.', 'error'); el.value = ''; return; }
      const reader = new FileReader();
      reader.onload = () => { importDataFromText(String(reader.result || '')); el.value = ''; };
      reader.onerror = () => { toast('خواندن فایل ناموفق بود.', 'error'); el.value = ''; };
      reader.readAsText(file, 'utf-8');
      return;
    }
    if (el.matches('#csv-file')) {
      const file = el.files && el.files[0];
      el.value = '';
      if (file) handleImportFile(file);
      return;
    }
    if (el.matches('#wiz-header-row')) {
      const wiz = importWiz;
      if (!wiz) return;
      const raw = enDigits(String(el.value || '')).replace(/[^\d]/g, '');
      const n = parseInt(raw, 10);
      const rows = wizSheet(wiz).rows;
      if (!Number.isFinite(n) || n < 1 || n > rows.length) {
        toast(`شماره‌ی سطر باید عددی بین ۱ تا ${faNum(Math.max(1, rows.length))} باشد.`, 'error');
        el.value = faNum(wiz.headerRow + 1);
        try { el.focus(); el.select(); } catch (e) { /* ignore */ }
        return;
      }
      wiz.headerRow = n - 1;
      renderWizard();
      return;
    }
    if (el.matches('[data-wiz-map]')) {
      const wiz = importWiz;
      if (!wiz) return;
      const idx = Number(el.dataset.wizMap);
      if (!Number.isInteger(idx) || idx < 0) return;
      wiz.mapping[idx] = IMPORT_FIELD_IDS.indexOf(el.value) !== -1 ? el.value : '';
      refreshWizardMappingUi();
      return;
    }
    if (el.matches('[name="wiz-mode"]')) {
      const wiz = importWiz;
      if (!wiz) return;
      wiz.mode = el.value === 'replace' ? 'replace' : 'add';
      refreshWizardModeUi();
      return;
    }
    if (el.matches('[data-jalali-for]')) { updateJalaliHint(el); return; }
    if (el.matches('[data-pfilter]')) {
      ui.projectFilters[el.dataset.pfilter] = el.value;
      render();
      return;
    }
    if (el.matches('[data-tfilter]')) {
      const key = el.dataset.tfilter;
      ui.taskFilters[key] = el.value;
      if (key === 'franchise' && ui.taskFilters.project !== 'all') {
        const p = getProject(ui.taskFilters.project);
        if (!p || (el.value !== 'all' && p.franchiseId !== el.value)) ui.taskFilters.project = 'all';
      }
      render();
      return;
    }
    if (el.matches('[data-fufilter]')) {
      const key = el.dataset.fufilter;
      if (key === 'q') return;
      if (key === 'franchise' || key === 'discipline' || key === 'actionStatus' || key === 'due') {
        ui.followUpFilters[key] = el.value;
        if (key === 'franchise' || key === 'discipline') ui.followUpFilters[key] = el.value || 'all';
        render();
      }
      return;
    }
    if (el.matches('#pf-status')) {
      const form = el.closest('form');
      const range = form && form.querySelector('#pf-actual');
      const out = form && form.querySelector('#pf-actual-out');
      if (el.value === 'done' && range) {
        range.value = 100;
        if (out) out.textContent = `${faNum(100)}٪`;
      }
      return;
    }
    if (el.matches('[data-check-toggle]')) {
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

  function updateGroupLabelPreview(form) {
    if (!form) return;
    const sInput = form.querySelector('#gl-singular');
    const pInput = form.querySelector('#gl-plural');
    const preview = document.getElementById('gl-preview');
    if (!sInput || !preview) return;
    const next = normalizeGroupLabel({
      singular: String(sInput.value || '').replace(/\s+/g, ' ').trim(),
      plural: String(pInput ? pInput.value : '').replace(/\s+/g, ' ').trim(),
    });
    preview.textContent = `پیش‌نمایش: «${next.singular} جدید» • «${next.plural}» • «افزودن ${next.singular}» • «مقایسه ${next.plural}»`;
  }

  function onDocumentInput(event) {
    const el = event.target;
    if (!el.matches) return;
    if (el.matches('[data-range-out]')) {
      const out = document.getElementById(el.dataset.rangeOut);
      if (out) out.textContent = `${faNum(el.value)}٪`;
      return;
    }
    if (el.id === 'gl-singular' || el.id === 'gl-plural') {
      updateGroupLabelPreview(el.closest('form'));
      return;
    }
    if (el.matches('[data-pfilter="q"]')) {
      ui.projectFilters.q = el.value;
      scheduleSearchRender();
      return;
    }
    if (el.matches('[data-tfilter="q"]')) {
      ui.taskFilters.q = el.value;
      scheduleSearchRender();
      return;
    }
    if (el.matches('[data-fufilter="q"]')) {
      ui.followUpFilters.q = el.value;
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
    if (form.id === 'group-label-form') {
      event.preventDefault();
      const sInput = form.querySelector('#gl-singular');
      const pInput = form.querySelector('#gl-plural');
      const singular = String(sInput ? sInput.value : '').replace(/\s+/g, ' ').trim().slice(0, 30);
      const pluralRaw = String(pInput ? pInput.value : '').replace(/\s+/g, ' ').trim().slice(0, 30);
      let ok = true;
      markInvalid(sInput, !singular);
      fieldError('gl-singular-err', singular ? '' : 'نام مفرد گروه‌بندی را وارد کنید.');
      if (!singular) { ok = false; if (sInput) sInput.focus(); }
      if (pluralRaw && singular && pluralRaw === singular) {
        markInvalid(pInput, true);
        fieldError('gl-plural-err', 'نام جمع نباید با نام مفرد یکسان باشد.');
        ok = false;
        if (pInput) pInput.focus();
      } else {
        markInvalid(pInput, false);
        fieldError('gl-plural-err', '');
      }
      if (!ok) return;
      saveGroupLabel(singular, pluralRaw);
      return;
    }
    if (form.id === 'franchise-form') { event.preventDefault(); submitFranchiseForm(form); return; }
    if (form.id === 'project-form') { event.preventDefault(); submitProjectForm(form); return; }
    if (form.id === 'action-form') { event.preventDefault(); submitActionForm(form); return; }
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
    // سرویس‌ور در index.html با مسیر نسبی ./sw.js ثبت می‌شود؛ این رویداد پس از آماده‌شدن نسخه جدید می‌رسد.
    window.addEventListener('py:sw-update', () => {
      toast('نسخه جدید برنامه آماده است؛ صفحه را یک‌بار تازه‌سازی کنید.', 'info');
    });
  }

  /* ========================================================================
     ۱۹) راه‌اندازی
     ======================================================================== */
  const RENDERERS = {
    dashboard: renderDashboard,
    franchises: renderFranchises,
    compare: renderCompare,
    projects: renderProjects,
    followups: renderFollowups,
    gantt: renderGantt,
    tasks: renderTasks,
    settings: renderSettings,
  };
  const AFTER_RENDER = {};

  function init() {
    hydrateIcons(document);
    bindEvents();
    applyTheme(currentTheme());
    render();
    if (ui.loadWarning) toast(ui.loadWarning, 'error');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
