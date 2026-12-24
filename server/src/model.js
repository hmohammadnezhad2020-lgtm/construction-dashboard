'use strict';

const crypto = require('node:crypto');
const { ApiError } = require('./errors');

/* --------------------------------------------------------------------------
   ثابت‌های مدل داده — هم‌راستا با dashboard/app.js (نسخه‌ی داده ۳ / برنامه 3.5.0)
   -------------------------------------------------------------------------- */

const DATA_VERSION = 3;

const ROLES = ['manager', 'editor', 'viewer'];
const ROLE_LABELS = {
  manager: 'مدیر واحد',
  editor: 'ویرایشگر',
  viewer: 'مشاهده‌گر',
};

const NORMAL_UNIT_IDS = ['wtpg', 'swi', 'asu1'];
const SHARED_UNIT_ID = '__shared__';
const UNMAPPED_UNIT_ID = '__unmapped__';
const ALL_UNIT_IDS = NORMAL_UNIT_IDS.concat([SHARED_UNIT_ID, UNMAPPED_UNIT_ID]);

const UNIT_DEFS = [
  {
    id: 'wtpg',
    name: 'واحد آب (WTPG)',
    code: 'WTPG',
    color: '#0284c7',
    openedOffset: -390,
    city: 'بندرعباس',
    manager: 'امیر حسینی',
    phone: '۰۷۶-۳۱۲۳۴۵۶۷',
    description: 'تصفیه‌خانه‌ی آب صنعتی؛ شامل مخازن، زلال‌سازها، پمپ‌خانه و تأسیسات برقی و کنترلی.',
  },
  {
    id: 'swi',
    name: 'واحد آبگیر (SWI)',
    code: 'SWI',
    color: '#4f46e5',
    openedOffset: -350,
    city: 'بندرعباس',
    manager: 'سارا احمدی',
    phone: '۰۷۶-۳۱۲۳۴۵۶۸',
    description: 'سازه‌ی آبگیری از دریا، آشغال‌گیرها، پمپ‌های آب خام و خط انتقال تا تصفیه‌خانه.',
  },
  {
    id: 'asu1',
    name: 'واحد هوای شماره یک (ASU1)',
    code: 'ASU1',
    color: '#db2777',
    openedOffset: -320,
    city: 'بندرعباس',
    manager: 'حسین محمدنژاد',
    phone: '۰۷۶-۳۱۲۳۴۵۶۹',
    description: 'واحد تولید هوای شماره یک؛ شامل کمپرسور اصلی، کلدباکس، برج تقطیر هوا و تجهیزات کنترل.',
  },
];

const PROJECT_STATUSES = [
  { id: 'notstarted', label: 'شروع‌نشده' },
  { id: 'active', label: 'در حال انجام' },
  { id: 'done', label: 'تکمیل' },
  { id: 'onhold', label: 'متوقف' },
];
const STATUS_IDS = PROJECT_STATUSES.map((s) => s.id);

const ACTION_STATUSES = [
  { id: 'open', label: 'باز' },
  { id: 'following', label: 'در حال پیگیری' },
  { id: 'overdue', label: 'معوق' },
  { id: 'closed', label: 'بسته‌شده' },
];
const ACTION_STATUS_IDS = ACTION_STATUSES.map((s) => s.id);
const ACTION_STATUS_ALIASES = {
  open: ['open', 'باز', 'باز است', 'در انتظار', 'در انتظار اقدام', 'در انتظار پیگیری', 'شروع نشده', 'شروع‌نشده', 'pending', 'new', 'todo', 'to do', 'awaiting'],
  following: ['following', 'در حال پیگیری', 'درحال پیگیری', 'در دست پیگیری', 'در حال اقدام', 'در حال انجام', 'در دست اقدام', 'پیگیری', 'follow up', 'in progress', 'inprogress', 'doing', 'ongoing', 'under follow up'],
  closed: ['closed', 'بسته شده', 'بسته‌شده', 'بسته', 'تکمیل شده', 'تکمیل‌شده', 'انجام شده', 'پایان یافته', 'مختومه', 'close', 'done', 'completed', 'complete', 'finished', 'resolved'],
  overdue: ['overdue', 'معوق', 'معوقه', 'عقب افتاده', 'عقب‌افتاده', 'سررسید گذشته', 'گذشته از موعد', 'دارای تاخیر', 'دارای تأخیر', 'تاخیر', 'تأخیر', 'late', 'delayed', 'past due'],
};
const ACTION_STATUS_LOOKUP = (() => {
  const out = {};
  for (const [id, aliases] of Object.entries(ACTION_STATUS_ALIASES)) {
    for (const a of aliases) out[actionStatusKey(a)] = id;
  }
  return out;
})();

function actionStatusKey(v) {
  return String(v == null ? '' : v)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u200c\u200f\u200e]/g, ' ')
    .replace(/[\s*:：()（）_\-–—.%٪/\\]+/g, '')
    .toLowerCase();
}

const DISCIPLINES = [
  { id: 'execution', label: 'اجرا', color: '#0d9488' },
  { id: 'engineering', label: 'مهندسی', color: '#4f46e5' },
  { id: 'procurement', label: 'خرید', color: '#d97706' },
  { id: 'delivery', label: 'تحویل‌دهی', color: '#0284c7' },
  { id: 'qc', label: 'QC', color: '#db2777' },
  { id: 'commissioning', label: 'راه‌اندازی', color: '#059669' },
];
const LEGACY_DISCIPLINE_IDS = {
  civil: 'execution',
  mechanical: 'execution',
  piping: 'execution',
  electrical: 'execution',
  instrumentation: 'execution',
  painting: 'execution',
  precommissioning: 'commissioning',
};

const DEFAULT_GROUP_LABEL = { singular: 'واحد', plural: 'واحدها' };
const TASK_STATUS_IDS = ['todo', 'doing', 'done'];
const TASK_PRIORITY_IDS = ['low', 'medium', 'high', 'urgent'];
const PALETTE = ['#0d9488', '#4f46e5', '#db2777', '#d97706', '#0284c7', '#7c3aed', '#059669', '#e11d48'];

// فیلدهای کاری فعالیت (بدون متادیتای همگام‌سازی) برای ثبت changedFields در history
const BUSINESS_FIELDS = [
  'title',
  'franchiseId',
  'franchiseIds',
  'priority',
  'discipline',
  'contractor',
  'manager',
  'plannedStart',
  'plannedEnd',
  'actualStart',
  'actualEnd',
  'plannedProgress',
  'actualProgress',
  'status',
  'actionStatus',
  'followUpDate',
  'followUpRef',
  'lastAction',
  'actionUpdatedAt',
  'description',
];

const ID_RE = /^[A-Za-z0-9_.:-]{1,80}$/;

/* --------------------------------------------------------------------------
   کمک‌تابع‌ها
   -------------------------------------------------------------------------- */

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const str = (v, d = '') => (typeof v === 'string' ? v : (v == null ? d : String(v)));

function parseJsonArray(text) {
  try {
    const v = JSON.parse(text);
    return Array.isArray(v) ? v : [];
  } catch (_) {
    return [];
  }
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function validColor(c) {
  return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : PALETTE[0];
}

function validDateStr(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function addDaysIso(days, base = Date.now()) {
  const d = new Date(base + days * 86400000);
  return d.toISOString().slice(0, 10);
}

function defaultActionStatusForProject(projectStatus) {
  if (projectStatus === 'done') return 'closed';
  if (projectStatus === 'active') return 'following';
  if (projectStatus === 'onhold') return 'overdue';
  return 'open';
}

function normalizeActionStatus(raw, projectStatus) {
  const k = actionStatusKey(raw);
  if (k && ACTION_STATUS_LOOKUP[k]) return ACTION_STATUS_LOOKUP[k];
  return defaultActionStatusForProject(projectStatus);
}

function normalizeProjectStatus(raw) {
  const v = str(raw).trim();
  if (v === 'pending') return 'notstarted';
  return STATUS_IDS.includes(v) ? v : 'notstarted';
}

function normalizeProjectPriority(raw, fallback = 2) {
  const n = Number(raw);
  return n === 1 || n === 2 || n === 3 ? n : fallback;
}

function normalizeProgress(raw) {
  const n = Number(raw);
  return clamp(Math.round(Number.isFinite(n) ? n : 0), 0, 100);
}

function normalizeDisciplineId(raw, validIds) {
  const id = str(raw).trim();
  const ids = validIds || new Set(DISCIPLINES.map((d) => d.id));
  if (ids.has(id)) return id;
  const legacy = LEGACY_DISCIPLINE_IDS[id];
  if (legacy && ids.has(legacy)) return legacy;
  return 'execution';
}

function newActivityId() {
  return 'p_' + crypto.randomUUID();
}

/* --------------------------------------------------------------------------
   وضعیت تکمیلی داشبورد (واحدها، رشته‌ها، تنظیمات، وظایف) — در meta.state_extra
   -------------------------------------------------------------------------- */

function buildFixedFranchises(nowMs = Date.now(), nowIsoStr = new Date().toISOString()) {
  return UNIT_DEFS.map((def) => ({
    id: def.id,
    name: def.name,
    code: def.code,
    city: def.city,
    manager: def.manager,
    phone: def.phone,
    color: def.color,
    openedAt: addDaysIso(def.openedOffset, nowMs),
    description: def.description,
    createdAt: nowIsoStr,
  }));
}

function defaultStateExtra(nowMs = Date.now(), nowIsoStr = new Date().toISOString()) {
  return {
    settings: { groupLabel: { ...DEFAULT_GROUP_LABEL } },
    franchises: buildFixedFranchises(nowMs, nowIsoStr),
    disciplines: DISCIPLINES.map((d) => ({ ...d })),
    tasks: [],
  };
}

// مشابه normalizeState داشبورد برای بخش‌های غیرفعالیتی (settings, franchises, disciplines, tasks)
function normalizeStateExtra(raw, { nowIsoStr = new Date().toISOString(), nowMs = Date.now(), projectIds = null } = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};

  const franchisesSrc = Array.isArray(src.franchises) ? src.franchises : [];
  const franchises = UNIT_DEFS.map((def) => {
    const old = franchisesSrc.find((f) => f && f.id === def.id) || null;
    return {
      id: def.id,
      name: def.name,
      code: def.code,
      city: str(old && old.city, '').slice(0, 60) || def.city,
      manager: str(old && old.manager, '').slice(0, 100) || def.manager,
      phone: str(old && old.phone, '').slice(0, 40) || def.phone,
      color: old && old.color ? validColor(old.color) : def.color,
      openedAt: old && validDateStr(old.openedAt) ? old.openedAt : addDaysIso(def.openedOffset, nowMs),
      description: old && str(old.description, '').slice(0, 1000) ? str(old.description, '').slice(0, 1000) : def.description,
      createdAt: old ? str(old.createdAt, nowIsoStr) : nowIsoStr,
    };
  });

  const disciplines = DISCIPLINES.map((d) => ({ ...d }));
  const seen = new Set(disciplines.map((d) => d.id));
  const legacyIds = new Set(Object.keys(LEGACY_DISCIPLINE_IDS));
  (Array.isArray(src.disciplines) ? src.disciplines : []).forEach((d) => {
    if (!d || typeof d !== 'object') return;
    const id = str(d.id).trim().slice(0, 40);
    const label = str(d.label).trim().slice(0, 60);
    if (!id || !label || seen.has(id) || legacyIds.has(id)) return;
    seen.add(id);
    disciplines.push({ id, label, color: validColor(d.color) });
  });

  let tasks = [];
  const srcTasks = Array.isArray(src.tasks) ? src.tasks : [];
  srcTasks.forEach((t) => {
    if (!t || typeof t !== 'object' || !t.id) return;
    const pid = str(t.projectId);
    if (projectIds && !projectIds.has(pid)) return;
    const checklist = Array.isArray(t.checklist)
      ? t.checklist
          .filter((c) => c && typeof c === 'object' && str(c.text).trim())
          .slice(0, 60)
          .map((c, i) => ({
            id: str(c.id, 'c' + i),
            text: str(c.text).trim().slice(0, 180),
            done: !!c.done,
          }))
      : [];
    const allDone = checklist.length > 0 && checklist.every((c) => c.done);
    let status = TASK_STATUS_IDS.includes(t.status) ? t.status : 'todo';
    if (allDone) status = 'done';
    else if (status === 'done') status = 'doing';
    const priority = TASK_PRIORITY_IDS.includes(t.priority) ? t.priority : 'medium';
    tasks.push({
      id: str(t.id),
      projectId: pid,
      title: str(t.title, 'وظیفه بدون عنوان').slice(0, 160) || 'وظیفه بدون عنوان',
      status,
      priority,
      assignee: str(t.assignee, '').slice(0, 100),
      dueDate: validDateStr(t.dueDate) ? t.dueDate : '',
      checklist,
      createdAt: str(t.createdAt, nowIsoStr),
    });
  });

  return {
    settings: { groupLabel: { ...DEFAULT_GROUP_LABEL } },
    franchises,
    disciplines,
    tasks,
  };
}

/* --------------------------------------------------------------------------
   نرمال‌سازی فعالیت (پروژه در داشبورد) — هم‌راستا با normalizeState
   -------------------------------------------------------------------------- */

// input: بدنه‌ی ورودی؛ existing: DTO فعلی (در ویرایش)؛ mode: 'api' | 'sync' | 'import'
function normalizeActivityInput(input, { existing = null, mode = 'api', stateExtra = null, nowIsoStr = new Date().toISOString() } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ApiError(400, 'داده‌های فعالیت باید یک شیء JSON باشد.', 'VALIDATION_ERROR');
  }
  const base = existing
    ? { ...existing }
    : {
        id: '',
        title: '',
        franchiseId: '',
        franchiseIds: [],
        priority: 2,
        discipline: 'execution',
        contractor: '',
        manager: '',
        plannedStart: '',
        plannedEnd: '',
        actualStart: '',
        actualEnd: '',
        plannedProgress: 0,
        actualProgress: 0,
        status: 'notstarted',
        actionStatus: 'open',
        followUpDate: '',
        followUpRef: '',
        lastAction: '',
        actionUpdatedAt: '',
        description: '',
        createdAt: nowIsoStr,
      };

  const extra = stateExtra || defaultStateExtra();
  const validDisciplineIds = new Set((extra.disciplines || DISCIPLINES).map((d) => d.id));

  // --- شناسه ---
  let id;
  if (hasOwn(input, 'id') && input.id !== undefined && input.id !== null && str(input.id).trim() !== '') {
    id = str(input.id).trim();
    if (mode !== 'import') {
      if (!ID_RE.test(id)) throw new ApiError(400, 'شناسه‌ی فعالیت نامعتبر است.', 'VALIDATION_ERROR');
    } else if (id.length > 100) {
      throw new ApiError(400, 'شناسه‌ی فعالیت بیش از حد طولانی است.', 'VALIDATION_ERROR');
    }
  } else if (existing) {
    id = existing.id;
  } else if (mode === 'import') {
    id = newActivityId();
  } else {
    id = newActivityId();
  }

  // --- واحد ---
  let rawFid;
  if (hasOwn(input, 'franchiseId') && input.franchiseId !== undefined) rawFid = input.franchiseId;
  else if (hasOwn(input, 'unit') && input.unit !== undefined) rawFid = input.unit;
  else if (hasOwn(input, 'unitId') && input.unitId !== undefined) rawFid = input.unitId;

  let franchiseId;
  if (rawFid !== undefined && rawFid !== null && str(rawFid).trim() !== '') {
    franchiseId = str(rawFid).trim();
    if (!ALL_UNIT_IDS.includes(franchiseId)) {
      if (mode === 'import') franchiseId = UNMAPPED_UNIT_ID;
      else throw new ApiError(400, `واحد «${franchiseId}» معتبر نیست. واحدهای معتبر: ${ALL_UNIT_IDS.join('، ')}`, 'VALIDATION_ERROR');
    }
  } else if (existing) {
    franchiseId = existing.franchiseId;
  } else if (mode === 'import') {
    franchiseId = UNMAPPED_UNIT_ID;
  } else {
    throw new ApiError(400, 'انتخاب واحد فعالیت الزامی است (franchiseId).', 'VALIDATION_ERROR');
  }

  // --- عضویت چندواحدی ---
  let franchiseIds;
  const normalizeIdsForFid = (candidate) => {
    if (NORMAL_UNIT_IDS.includes(franchiseId)) {
      const out = [franchiseId];
      const add = (x) => {
        const v = str(x);
        if (NORMAL_UNIT_IDS.includes(v) && !out.includes(v)) out.push(v);
      };
      if (Array.isArray(candidate)) candidate.forEach(add);
      else if (typeof candidate === 'string' && candidate) add(candidate);
      return out;
    }
    return [franchiseId];
  };
  if (hasOwn(input, 'franchiseIds') && input.franchiseIds !== undefined) {
    franchiseIds = normalizeIdsForFid(input.franchiseIds);
  } else if (existing) {
    // ویرایش سایر فیلدها عضویت چندواحدی را حفظ می‌کند؛ تغییر واحد اصلی آن را بازنشانی می‌کند
    franchiseIds = franchiseId === existing.franchiseId
      ? normalizeIdsForFid(existing.franchiseIds)
      : [franchiseId];
  } else {
    franchiseIds = [franchiseId];
  }

  // --- عنوان ---
  const rawTitle = hasOwn(input, 'title') ? input.title : base.title;
  let title = str(rawTitle, '').trim().slice(0, 160);
  if (!title) {
    if (mode === 'import') title = 'فعالیت بدون عنوان';
    else throw new ApiError(400, 'عنوان فعالیت الزامی است.', 'VALIDATION_ERROR');
  }

  // --- سایر فیلدها ---
  const pick = (key) => (hasOwn(input, key) ? input[key] : base[key]);
  const pickStr = (key, max, { trim = true } = {}) => {
    let v = str(pick(key), '');
    if (trim) v = v.trim();
    return v.slice(0, max);
  };

  let priority = normalizeProjectPriority(pick('priority'), existing ? base.priority : 2);
  let plannedProgress = hasOwn(input, 'plannedProgress') ? normalizeProgress(input.plannedProgress) : base.plannedProgress;
  let actualProgress = hasOwn(input, 'actualProgress') ? normalizeProgress(input.actualProgress) : base.actualProgress;

  const rawStatus = hasOwn(input, 'status') ? input.status : base.status;
  const status = normalizeProjectStatus(rawStatus);
  if (status === 'done') actualProgress = 100;

  let actionStatus;
  if (hasOwn(input, 'actionStatus') && input.actionStatus !== undefined && input.actionStatus !== null && str(input.actionStatus).trim() !== '') {
    actionStatus = normalizeActionStatus(input.actionStatus, status);
  } else if (existing) {
    actionStatus = base.actionStatus;
  } else {
    actionStatus = defaultActionStatusForProject(status);
  }

  const plannedStart = validDateStr(str(pick('plannedStart')).trim()) ? str(pick('plannedStart')).trim() : '';
  let plannedEnd = validDateStr(str(pick('plannedEnd')).trim()) ? str(pick('plannedEnd')).trim() : '';
  if (plannedStart && plannedEnd && plannedEnd < plannedStart) plannedEnd = plannedStart;
  const actualStart = validDateStr(str(pick('actualStart')).trim()) ? str(pick('actualStart')).trim() : '';
  let actualEnd = validDateStr(str(pick('actualEnd')).trim()) ? str(pick('actualEnd')).trim() : '';
  if (actualStart && actualEnd && actualEnd < actualStart) actualEnd = '';

  const followUpDate = validDateStr(str(pick('followUpDate')).trim()) ? str(pick('followUpDate')).trim() : '';

  // تاریخ «بروزرسانی اقدام» داشبورد با نام actionUpdatedAt ذخیره می‌شود.
  // برای سازگاری با خروجی خام داشبورد، اگر updatedAt ورودی تاریخ YYYY-MM-DD باشد همان به‌عنوان این فیلد پذیرفته می‌شود.
  let actionDateSrc;
  if (hasOwn(input, 'actionUpdatedAt')) actionDateSrc = input.actionUpdatedAt;
  else if (hasOwn(input, 'updatedAt') && typeof input.updatedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.updatedAt.trim())) actionDateSrc = input.updatedAt;
  let actionUpdatedAt;
  if (actionDateSrc !== undefined) {
    const v = str(actionDateSrc).trim();
    actionUpdatedAt = validDateStr(v) ? v : '';
  } else {
    actionUpdatedAt = base.actionUpdatedAt || '';
  }

  const createdAt = existing
    ? base.createdAt
    : (mode !== 'api' && typeof input.createdAt === 'string' && input.createdAt.trim()
        ? input.createdAt.trim().slice(0, 40)
        : nowIsoStr);

  return {
    id,
    title,
    franchiseId,
    franchiseIds,
    priority,
    discipline: normalizeDisciplineId(pick('discipline'), validDisciplineIds),
    contractor: pickStr('contractor', 120),
    manager: pickStr('manager', 100),
    plannedStart,
    plannedEnd,
    actualStart,
    actualEnd,
    plannedProgress,
    actualProgress,
    status,
    actionStatus,
    followUpDate,
    followUpRef: pickStr('followUpRef', 120),
    lastAction: pickStr('lastAction', 1500),
    actionUpdatedAt,
    description: pickStr('description', 1500),
    createdAt,
  };
}

/* --------------------------------------------------------------------------
   تبدیل ردیف پایگاه داده ↔ DTO
   -------------------------------------------------------------------------- */

function activityRowToDto(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    franchiseId: row.franchise_id,
    franchiseIds: parseJsonArray(row.franchise_ids),
    priority: row.priority,
    discipline: row.discipline,
    contractor: row.contractor,
    manager: row.manager,
    plannedStart: row.planned_start,
    plannedEnd: row.planned_end,
    actualStart: row.actual_start,
    actualEnd: row.actual_end,
    plannedProgress: row.planned_progress,
    actualProgress: row.actual_progress,
    status: row.status,
    actionStatus: row.action_status,
    followUpDate: row.follow_up_date,
    followUpRef: row.follow_up_ref,
    lastAction: row.last_action,
    actionUpdatedAt: row.action_updated_at,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
    version: row.version,
    deletedAt: row.deleted_at || null,
    deletedBy: row.deleted_by || '',
    description: row.description,
    createdAt: row.created_at,
  };
}

// فیلدهای قابل نوشتن در جدول (بدون id) → نام ستون‌ها
const COLUMN_MAP = {
  title: 'title',
  franchiseId: 'franchise_id',
  franchiseIds: 'franchise_ids',
  priority: 'priority',
  discipline: 'discipline',
  contractor: 'contractor',
  manager: 'manager',
  plannedStart: 'planned_start',
  plannedEnd: 'planned_end',
  actualStart: 'actual_start',
  actualEnd: 'actual_end',
  plannedProgress: 'planned_progress',
  actualProgress: 'actual_progress',
  status: 'status',
  actionStatus: 'action_status',
  followUpDate: 'follow_up_date',
  followUpRef: 'follow_up_ref',
  lastAction: 'last_action',
  actionUpdatedAt: 'action_updated_at',
  description: 'description',
  createdAt: 'created_at',
};

function activityFieldsToColumnValues(fields) {
  const out = {};
  for (const [key, col] of Object.entries(COLUMN_MAP)) {
    if (!hasOwn(fields, key)) continue;
    out[col] = key === 'franchiseIds' ? JSON.stringify(fields[key] || []) : fields[key];
  }
  return out;
}

// خروجی سازگار با پروژه‌های داشبورد (updatedAt داشبورد همان تاریخ اقدام است)
function activityDtoToDashboardProject(dto) {
  return {
    id: dto.id,
    title: dto.title,
    franchiseId: dto.franchiseId,
    franchiseIds: Array.isArray(dto.franchiseIds) ? dto.franchiseIds.slice() : [dto.franchiseId],
    priority: dto.priority,
    discipline: dto.discipline,
    contractor: dto.contractor,
    manager: dto.manager,
    plannedStart: dto.plannedStart,
    plannedEnd: dto.plannedEnd,
    actualStart: dto.actualStart,
    actualEnd: dto.actualEnd,
    plannedProgress: dto.plannedProgress,
    actualProgress: dto.actualProgress,
    status: dto.status,
    actionStatus: dto.actionStatus,
    followUpDate: dto.followUpDate,
    followUpRef: dto.followUpRef,
    lastAction: dto.lastAction,
    updatedAt: dto.actionUpdatedAt || '',
    description: dto.description,
    createdAt: dto.createdAt,
  };
}

function sameFieldValue(a, b) {
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b);
  return a === b;
}

function diffActivityFields(before, after) {
  if (!before && after) {
    return BUSINESS_FIELDS.filter((k) => {
      const v = after[k];
      return !(v === '' || v === null || v === undefined || v === false);
    });
  }
  if (before && !after) {
    return BUSINESS_FIELDS.filter((k) => {
      const v = before[k];
      return !(v === '' || v === null || v === undefined || v === false);
    });
  }
  if (!before && !after) return [];
  return BUSINESS_FIELDS.filter((k) => !sameFieldValue(before[k], after[k]));
}

/* --------------------------------------------------------------------------
   واحدهای مجاز
   -------------------------------------------------------------------------- */

function unitsOfActivity(dto) {
  const out = [];
  const add = (u) => {
    if (ALL_UNIT_IDS.includes(u) && !out.includes(u)) out.push(u);
  };
  add(dto.franchiseId);
  (Array.isArray(dto.franchiseIds) ? dto.franchiseIds : []).forEach(add);
  return out;
}

// ویرایشگر باید همه‌ی واحدهای فعالیت (قبل و بعد از تغییر) در فهرست واحدهای مجازش باشد
function editorCanAccessUnits(user, units) {
  if (!user || user.role !== 'editor') return false;
  const allowed = new Set((user.allowedUnits || []).filter((u) => NORMAL_UNIT_IDS.includes(u)));
  const list = Array.isArray(units) ? units : [units];
  if (!list.length) return false;
  return list.every((u) => allowed.has(u));
}

module.exports = {
  DATA_VERSION,
  ROLES,
  ROLE_LABELS,
  NORMAL_UNIT_IDS,
  SHARED_UNIT_ID,
  UNMAPPED_UNIT_ID,
  ALL_UNIT_IDS,
  UNIT_DEFS,
  PROJECT_STATUSES,
  STATUS_IDS,
  ACTION_STATUSES,
  ACTION_STATUS_IDS,
  DISCIPLINES,
  LEGACY_DISCIPLINE_IDS,
  DEFAULT_GROUP_LABEL,
  BUSINESS_FIELDS,
  ID_RE,
  hasOwn,
  str,
  parseJsonArray,
  clamp,
  validColor,
  validDateStr,
  addDaysIso,
  defaultActionStatusForProject,
  normalizeActionStatus,
  normalizeProjectStatus,
  normalizeProjectPriority,
  normalizeProgress,
  normalizeDisciplineId,
  newActivityId,
  buildFixedFranchises,
  defaultStateExtra,
  normalizeStateExtra,
  normalizeActivityInput,
  activityRowToDto,
  activityFieldsToColumnValues,
  activityDtoToDashboardProject,
  diffActivityFields,
  unitsOfActivity,
  editorCanAccessUnits,
};
