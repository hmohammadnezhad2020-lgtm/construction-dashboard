'use strict';

const { ApiError } = require('./errors');
const {
  nowIso,
  nextSyncSeq,
} = require('./db');
const {
  normalizeActivityInput,
  activityRowToDto,
  activityFieldsToColumnValues,
  diffActivityFields,
  unitsOfActivity,
  editorCanAccessUnits,
  parseJsonArray,
} = require('./model');
const { readStateExtra } = require('./state');

const SORT_MAP = {
  updatedAt: 'updated_at',
  createdAt: 'created_at',
  priority: 'priority',
  plannedStart: 'planned_start',
  plannedEnd: 'planned_end',
  followUpDate: 'follow_up_date',
  title: 'title',
  status: 'status',
  version: 'version',
};

function historyRowToDto(row) {
  const parseMaybe = (text) => {
    if (text == null) return null;
    try {
      return JSON.parse(text);
    } catch (_) {
      return null;
    }
  };
  return {
    id: row.id,
    activityId: row.activity_id,
    action: row.action,
    userId: row.user_id,
    userName: row.user_name,
    at: row.at,
    before: parseMaybe(row.before_json),
    after: parseMaybe(row.after_json),
    changedFields: parseJsonArray(row.changed_fields),
    source: row.source,
    note: row.note,
  };
}

function escapeLike(term) {
  return String(term).replace(/[\\%_]/g, (m) => '\\' + m);
}

function normalizeFaSql(column) {
  return `REPLACE(REPLACE(${column}, 'ي', 'ی'), 'ك', 'ک')`;
}

function createActivitiesService({ db }) {
  const selectByIdStmt = db.prepare('SELECT * FROM activities WHERE id = ?');
  const insertHistoryStmt = db.prepare(
    `INSERT INTO history (activity_id, action, user_id, user_name, at, before_json, after_json, changed_fields, source, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  function getRow(id) {
    return selectByIdStmt.get(id) || null;
  }

  function recordHistory({ activityId, action, user, at, before = null, after = null, changedFields = [], source = 'api', note = '' }) {
    const info = insertHistoryStmt.run(
      activityId,
      action,
      user && user.id != null ? user.id : null,
      user ? (user.username || '') : 'system',
      at,
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
      JSON.stringify(changedFields || []),
      source,
      note || ''
    );
    return Number(info.lastInsertRowid);
  }

  function assertCanWriteUnits(user, beforeUnits, afterUnits) {
    if (!user) throw new ApiError(401, 'احراز هویت لازم است.', 'AUTH_REQUIRED');
    if (user.role === 'manager') return;
    if (user.role !== 'editor') {
      throw new ApiError(403, 'نقش «مشاهده‌گر» فقط اجازه‌ی خواندن دارد.', 'FORBIDDEN');
    }
    if (beforeUnits && !editorCanAccessUnits(user, beforeUnits)) {
      throw new ApiError(403, 'این فعالیت در واحدهای مجاز شما نیست.', 'UNIT_FORBIDDEN');
    }
    if (afterUnits && !editorCanAccessUnits(user, afterUnits)) {
      throw new ApiError(403, 'واحدهای این فعالیت خارج از واحدهای مجاز شماست.', 'UNIT_FORBIDDEN');
    }
  }

  function getActivity(id, { includeDeleted = false } = {}) {
    const row = getRow(String(id));
    if (!row) return null;
    if (row.deleted_at && !includeDeleted) return null;
    return activityRowToDto(row);
  }

  function listActivities(query = {}, user = null) {
    const q = query && typeof query === 'object' ? query : {};
    const where = [];
    const params = {};

    const includeDeleted = q.includeDeleted === true || q.includeDeleted === 'true' || q.includeDeleted === '1';
    if (!(includeDeleted && user && user.role === 'manager')) {
      where.push('deleted_at IS NULL');
    }

    const franchise = String(q.franchise ?? q.franchiseId ?? q.unit ?? '').trim();
    if (franchise && franchise !== 'all') {
      if (!['wtpg', 'swi', 'asu1', '__shared__', '__unmapped__'].includes(franchise)) {
        throw new ApiError(400, 'فیلتر واحد نامعتبر است.', 'VALIDATION_ERROR');
      }
      where.push(`(franchise_id = @franchise OR EXISTS (SELECT 1 FROM json_each(activities.franchise_ids) WHERE json_each.value = @franchise))`);
      params.franchise = franchise;
    }

    const discipline = String(q.discipline ?? '').trim();
    if (discipline && discipline !== 'all') {
      where.push('discipline = @discipline');
      params.discipline = discipline;
    }

    const status = String(q.status ?? '').trim();
    if (status && status !== 'all') {
      where.push('status = @status');
      params.status = status;
    }

    const actionStatus = String(q.actionStatus ?? '').trim();
    if (actionStatus && actionStatus !== 'all') {
      where.push('action_status = @actionStatus');
      params.actionStatus = actionStatus;
    }

    const priority = String(q.priority ?? '').trim();
    if (priority && priority !== 'all') {
      const p = Number(priority);
      if (![1, 2, 3].includes(p)) throw new ApiError(400, 'فیلتر اولویت باید ۱ تا ۳ باشد.', 'VALIDATION_ERROR');
      where.push('priority = @priority');
      params.priority = p;
    }

    const contractor = String(q.contractor ?? '').trim();
    if (contractor) {
      where.push(`${normalizeFaSql('contractor')} LIKE @contractor ESCAPE '\\'`);
      params.contractor = `%${escapeLike(contractor.replace(/ي/g, 'ی').replace(/ك/g, 'ک'))}%`;
    }

    const manager = String(q.manager ?? '').trim();
    if (manager) {
      where.push(`${normalizeFaSql('manager')} LIKE @manager ESCAPE '\\'`);
      params.manager = `%${escapeLike(manager.replace(/ي/g, 'ی').replace(/ك/g, 'ک'))}%`;
    }

    const updatedBy = String(q.updatedBy ?? '').trim();
    if (updatedBy) {
      where.push('updated_by = @updatedBy COLLATE NOCASE');
      params.updatedBy = updatedBy;
    }

    const since = String(q.since ?? q.updatedSince ?? '').trim();
    if (since) {
      where.push('updated_at > @since');
      params.since = since;
    }

    const search = String(q.q ?? q.search ?? '').trim();
    if (search) {
      const terms = search.split(/\s+/).filter(Boolean).slice(0, 8);
      const searchCols = ['title', 'description', 'contractor', 'manager', 'follow_up_ref', 'last_action'];
      terms.forEach((rawTerm, i) => {
        const term = rawTerm.replace(/ي/g, 'ی').replace(/ك/g, 'ک');
        const key = `q${i}`;
        const clauses = searchCols.map((col) => `${normalizeFaSql(col)} LIKE @${key} ESCAPE '\\'`);
        where.push(`(${clauses.join(' OR ')})`);
        params[key] = `%${escapeLike(term)}%`;
      });
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = db.prepare(`SELECT COUNT(*) AS c FROM activities ${whereSql}`).get(params).c;

    const sortKey = String(q.sort ?? 'updatedAt');
    const sortCol = SORT_MAP[sortKey] || SORT_MAP.updatedAt;
    const order = String(q.order ?? '').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    let limit = Number.parseInt(q.limit ?? '100', 10);
    if (!Number.isFinite(limit) || limit <= 0) limit = 100;
    limit = Math.min(limit, 500);
    let offset = Number.parseInt(q.offset ?? '0', 10);
    if (!Number.isFinite(offset) || offset < 0) offset = 0;

    const rows = db
      .prepare(
        `SELECT * FROM activities ${whereSql}
         ORDER BY ${sortCol} ${order}, id ASC
         LIMIT @limit OFFSET @offset`
      )
      .all({ ...params, limit, offset });

    return { items: rows.map(activityRowToDto), total, limit, offset };
  }

  function createActivity(input, user, { source = 'api' } = {}) {
    const stateExtra = readStateExtra(db);
    const ts = nowIso(db);
    const fields = normalizeActivityInput(input, {
      mode: source === 'sync' ? 'sync' : 'api',
      stateExtra,
      nowIsoStr: ts,
    });
    if (getRow(fields.id)) {
      throw new ApiError(409, 'فعالیتی با این شناسه از قبل وجود دارد.', 'ACTIVITY_EXISTS');
    }
    const afterUnits = unitsOfActivity(fields);
    assertCanWriteUnits(user, null, afterUnits);

    const run = db.transaction(() => {
      const at = nowIso(db);
      const seq = nextSyncSeq(db);
      const colVals = activityFieldsToColumnValues(fields);
      const row = {
        ...colVals,
        id: fields.id,
        updated_at: at,
        updated_by: user.username,
        version: 1,
        sync_seq: seq,
        deleted_at: null,
        deleted_by: '',
      };
      const cols = Object.keys(row);
      db.prepare(`INSERT INTO activities (${cols.join(', ')}) VALUES (${cols.map((c) => '@' + c).join(', ')})`).run(row);
      const dto = activityRowToDto(getRow(fields.id));
      const changedFields = diffActivityFields(null, dto);
      const historyId = recordHistory({
        activityId: dto.id,
        action: 'create',
        user,
        at,
        before: null,
        after: dto,
        changedFields,
        source,
      });
      return { activity: dto, historyId, changed: true };
    });
    return run();
  }

  function updateActivity(id, input, user, { source = 'api', note = '', expectedVersion = undefined } = {}) {
    const row = getRow(String(id));
    if (!row || row.deleted_at) throw new ApiError(404, 'فعالیت یافت نشد.', 'NOT_FOUND');
    const existing = activityRowToDto(row);

    if (expectedVersion !== undefined && expectedVersion !== null && Number(expectedVersion) !== existing.version) {
      throw new ApiError(409, 'این فعالیت در سرور تغییر کرده است؛ ابتدا نسخه‌ی جدید را دریافت کنید.', 'VERSION_CONFLICT', {
        current: existing,
        serverVersion: existing.version,
        providedVersion: Number(expectedVersion),
      });
    }

    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new ApiError(400, 'داده‌های فعالیت باید یک شیء JSON باشد.', 'VALIDATION_ERROR');
    }

    const stateExtra = readStateExtra(db);
    const fields = normalizeActivityInput(input, {
      existing,
      mode: source === 'sync' ? 'sync' : 'api',
      stateExtra,
    });
    fields.id = existing.id;

    assertCanWriteUnits(user, unitsOfActivity(existing), unitsOfActivity(fields));

    const preview = { ...existing, ...fields, id: existing.id };
    const changedFields = diffActivityFields(existing, preview);
    if (changedFields.length === 0) {
      return { activity: existing, historyId: null, changed: false };
    }

    const run = db.transaction(() => {
      const at = nowIso(db);
      const seq = nextSyncSeq(db);
      const version = existing.version + 1;
      const colVals = activityFieldsToColumnValues(fields);
      delete colVals.created_at;
      const after = {
        ...existing,
        ...fields,
        id: existing.id,
        createdAt: existing.createdAt,
        updatedAt: at,
        updatedBy: user.username,
        version,
        deletedAt: null,
        deletedBy: '',
      };
      const setSql = Object.keys(colVals).map((c) => `${c} = @${c}`).join(', ');
      db.prepare(
        `UPDATE activities
            SET ${setSql ? setSql + ', ' : ''} updated_at = @updated_at, updated_by = @updated_by,
                version = @version, sync_seq = @sync_seq
          WHERE id = @id`
      ).run({
        ...colVals,
        updated_at: at,
        updated_by: user.username,
        version,
        sync_seq: seq,
        id: existing.id,
      });
      const afterDto = activityRowToDto(getRow(existing.id));
      const historyId = recordHistory({
        activityId: existing.id,
        action: 'update',
        user,
        at,
        before: existing,
        after: afterDto,
        changedFields,
        source,
        note,
      });
      return { activity: afterDto, historyId, changed: true };
    });
    return run();
  }

  function deleteActivity(id, user, { source = 'api', note = '', expectedVersion = undefined } = {}) {
    const row = getRow(String(id));
    if (!row || row.deleted_at) throw new ApiError(404, 'فعالیت یافت نشد.', 'NOT_FOUND');
    const existing = activityRowToDto(row);

    if (expectedVersion !== undefined && expectedVersion !== null && Number(expectedVersion) !== existing.version) {
      throw new ApiError(409, 'این فعالیت در سرور تغییر کرده است؛ ابتدا نسخه‌ی جدید را دریافت کنید.', 'VERSION_CONFLICT', {
        current: existing,
        serverVersion: existing.version,
        providedVersion: Number(expectedVersion),
      });
    }

    const units = unitsOfActivity(existing);
    assertCanWriteUnits(user, units, units);

    const run = db.transaction(() => {
      const at = nowIso(db);
      const seq = nextSyncSeq(db);
      const version = existing.version + 1;
      db.prepare(
        `UPDATE activities
            SET deleted_at = @at, deleted_by = @by, updated_at = @at, updated_by = @by,
                version = @version, sync_seq = @sync_seq
          WHERE id = @id`
      ).run({ at, by: user.username, version, sync_seq: seq, id: existing.id });
      const afterDto = activityRowToDto(getRow(existing.id));
      const historyId = recordHistory({
        activityId: existing.id,
        action: 'delete',
        user,
        at,
        before: existing,
        after: afterDto,
        changedFields: diffActivityFields(existing, afterDto),
        source,
        note,
      });
      return { activity: afterDto, historyId, changed: true };
    });
    return run();
  }

  function restoreActivity(id, user, { source = 'api', note = '' } = {}) {
    const row = getRow(String(id));
    if (!row) throw new ApiError(404, 'فعالیت یافت نشد.', 'NOT_FOUND');
    if (!row.deleted_at) throw new ApiError(409, 'این فعالیت حذف نشده است.', 'NOT_DELETED');
    const existing = activityRowToDto(row);
    const units = unitsOfActivity(existing);
    assertCanWriteUnits(user, units, units);

    const run = db.transaction(() => {
      const at = nowIso(db);
      const seq = nextSyncSeq(db);
      const version = existing.version + 1;
      db.prepare(
        `UPDATE activities
            SET deleted_at = NULL, deleted_by = '', updated_at = @at, updated_by = @by,
                version = @version, sync_seq = @sync_seq
          WHERE id = @id`
      ).run({ at, by: user.username, version, sync_seq: seq, id: existing.id });
      const afterDto = activityRowToDto(getRow(existing.id));
      const historyId = recordHistory({
        activityId: existing.id,
        action: 'restore',
        user,
        at,
        before: existing,
        after: afterDto,
        changedFields: diffActivityFields(existing, afterDto),
        source,
        note,
      });
      return { activity: afterDto, historyId, changed: true };
    });
    return run();
  }

  function listHistoryForActivity(activityId, query = {}) {
    const row = getRow(String(activityId));
    if (!row) throw new ApiError(404, 'فعالیت یافت نشد.', 'NOT_FOUND');
    return listHistory({ ...query, activityId: String(activityId) });
  }

  function listHistory(query = {}) {
    const q = query && typeof query === 'object' ? query : {};
    const where = [];
    const params = {};
    if (q.activityId) {
      where.push('activity_id = @activityId');
      params.activityId = String(q.activityId);
    }
    if (q.action) {
      where.push('action = @action');
      params.action = String(q.action);
    }
    if (q.userId) {
      where.push('user_id = @userId');
      params.userId = Number(q.userId);
    }
    if (q.since) {
      where.push('at > @since');
      params.since = String(q.since);
    }
    if (q.conflictsOnly === true || q.conflictsOnly === 'true' || q.conflictsOnly === '1') {
      where.push("action = 'conflict'");
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = db.prepare(`SELECT COUNT(*) AS c FROM history ${whereSql}`).get(params).c;
    let limit = Number.parseInt(q.limit ?? '100', 10);
    if (!Number.isFinite(limit) || limit <= 0) limit = 100;
    limit = Math.min(limit, 500);
    let offset = Number.parseInt(q.offset ?? '0', 10);
    if (!Number.isFinite(offset) || offset < 0) offset = 0;
    const order = String(q.order ?? '').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const rows = db
      .prepare(`SELECT * FROM history ${whereSql} ORDER BY id ${order} LIMIT @limit OFFSET @offset`)
      .all({ ...params, limit, offset });
    return { items: rows.map(historyRowToDto), total, limit, offset };
  }

  return {
    getActivity,
    getRow,
    listActivities,
    createActivity,
    updateActivity,
    deleteActivity,
    restoreActivity,
    listHistory,
    listHistoryForActivity,
    recordHistory,
  };
}

module.exports = { createActivitiesService, historyRowToDto };
