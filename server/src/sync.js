'use strict';

const { ApiError } = require('./errors');
const { nowIso, serverTimeIso, getSyncSeq } = require('./db');
const {
  activityRowToDto,
  unitsOfActivity,
  editorCanAccessUnits,
  diffActivityFields,
  BUSINESS_FIELDS,
  hasOwn,
  str,
  ID_RE,
} = require('./model');

const MAX_SYNC_CHANGES = 1000;

function createSyncService({ db, activitiesService }) {
  function parseSince(raw) {
    if (raw === undefined || raw === null || String(raw).trim() === '') return null;
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) {
      throw new ApiError(400, 'پارامتر since باید یک زمان معتبر ISO-8601 باشد.', 'VALIDATION_ERROR');
    }
    return d.toISOString();
  }

  function parseSeq(raw) {
    if (raw === undefined || raw === null || String(raw).trim() === '') return null;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0) {
      throw new ApiError(400, 'پارامتر cursor/sinceSeq باید عدد صحیح نامنفی باشد.', 'VALIDATION_ERROR');
    }
    return n;
  }

  // دریافت تغییرات از زمان since یا از شماره‌ی ترتیب cursor؛ شامل حذف‌های نرم
  function pull(query = {}) {
    const q = query && typeof query === 'object' ? query : {};
    const seqRaw = hasOwn(q, 'sinceSeq') ? q.sinceSeq : q.cursor;
    const sinceSeq = parseSeq(seqRaw);
    const since = sinceSeq === null ? parseSince(q.since) : null;

    let rows;
    if (sinceSeq !== null) {
      rows = db.prepare('SELECT * FROM activities WHERE sync_seq > ? ORDER BY sync_seq ASC, updated_at ASC, id ASC').all(sinceSeq);
    } else if (since) {
      rows = db.prepare('SELECT * FROM activities WHERE updated_at > ? ORDER BY updated_at ASC, sync_seq ASC, id ASC').all(since);
    } else {
      rows = db.prepare('SELECT * FROM activities ORDER BY sync_seq ASC, updated_at ASC, id ASC').all();
    }
    const changes = rows.map(activityRowToDto);
    return {
      serverTime: serverTimeIso(db),
      cursor: getSyncSeq(db),
      since: since || null,
      sinceSeq,
      count: changes.length,
      changes,
    };
  }

  function recordConflict({ change, id, server, user, baseVersion, reason, note }) {
    const run = db.transaction(() => {
      const at = nowIso(db);
      // فقط فیلدهای کاری ارسالی کلاینت در changedFields ثبت می‌شوند
      const attemptedFields = Array.isArray(change.changedFields)
        ? change.changedFields.filter((k) => BUSINESS_FIELDS.includes(k))
        : BUSINESS_FIELDS.filter((k) => hasOwn(change, k) && k !== 'id');
      const historyId = activitiesService.recordHistory({
        activityId: id,
        action: 'conflict',
        user,
        at,
        before: server,
        after: change,
        changedFields: attemptedFields,
        source: 'sync',
        note,
      });
      return { historyId, at };
    });
    return run();
  }

  function processChange(change, index, user) {
    if (!change || typeof change !== 'object' || Array.isArray(change)) {
      return { result: { index, id: null, status: 'rejected', code: 'VALIDATION_ERROR', error: 'هر تغییر باید یک شیء باشد.' } };
    }

    const rawId = hasOwn(change, 'id') ? str(change.id).trim() : '';
    const id = rawId || 'p_' + require('node:crypto').randomUUID();
    if (!ID_RE.test(id)) {
      return { result: { index, id: rawId || null, status: 'rejected', code: 'VALIDATION_ERROR', error: 'شناسه‌ی فعالیت نامعتبر است.' } };
    }

    if (user.role === 'viewer') {
      return { result: { index, id, status: 'rejected', code: 'FORBIDDEN', error: 'نقش «مشاهده‌گر» فقط اجازه‌ی خواندن دارد.' } };
    }

    const row = activitiesService.getRow(id);
    const exists = !!row;
    const server = row ? activityRowToDto(row) : null;

    const baseVersionRaw = hasOwn(change, 'baseVersion') && change.baseVersion !== undefined ? change.baseVersion : change.version;
    const baseVersion = baseVersionRaw === undefined || baseVersionRaw === null || baseVersionRaw === '' ? null : Number(baseVersionRaw);

    const isRestore = change.action === 'restore';
    const isDelete = !isRestore && (
      change.action === 'delete'
      || change.deleted === true
      || (hasOwn(change, 'deletedAt') && change.deletedAt !== null && change.deletedAt !== undefined && change.deletedAt !== '' && change.deletedAt !== false)
    );

    // ویرایشگر فقط به فعالیت‌های واحدهای مجاز دسترسی دارد؛ پیش از هر پاسخی این را بررسی می‌کنیم تا اطلاعاتی افشا نشود
    if (user.role !== 'manager' && exists) {
      if (!editorCanAccessUnits(user, unitsOfActivity(server))) {
        return { result: { index, id, status: 'rejected', code: 'UNIT_FORBIDDEN', error: 'این فعالیت در واحدهای مجاز شما نیست.' } };
      }
    }

    try {
      // --- فعالیت جدید ---
      if (!exists) {
        if (isDelete) {
          return { result: { index, id, status: 'unchanged', version: null, deleted: true, note: 'فعالیت روی سرور وجود ندارد.' } };
        }
        if (isRestore) {
          return { result: { index, id, status: 'rejected', code: 'NOT_FOUND', error: 'فعالیت برای بازیابی یافت نشد.' } };
        }
        const created = activitiesService.createActivity({ ...change, id }, user, { source: 'sync' });
        return { result: { index, id, status: 'created', version: created.activity.version, historyId: created.historyId, activity: created.activity } };
      }

      // --- فعالیت موجود: بررسی نسخه ---
      if (baseVersion === null || !Number.isFinite(baseVersion) || baseVersion !== server.version) {
        const reason = server.deleted_at || server.deletedAt ? 'server_deleted' : 'version_conflict';
        const note = baseVersion === null
          ? `تضاد همگام‌سازی: نسخه‌ی پایه ارسال نشده بود؛ نسخه‌ی سرور ${server.version} است.`
          : `تضاد همگام‌سازی: نسخه‌ی کلاینت ${baseVersion}، نسخه‌ی سرور ${server.version}.`;
        const { historyId } = recordConflict({ change, id, server, user, baseVersion, reason, note });
        return {
          result: { index, id, status: 'conflict', version: server.version, historyId, reason, clientVersion: baseVersion, serverVersion: server.version },
          conflict: {
            index,
            id,
            reason,
            clientVersion: baseVersion,
            serverVersion: server.version,
            server,
            attempted: change,
            historyId,
            note,
          },
        };
      }

      // --- بازیابی ---
      if (isRestore) {
        if (!row.deleted_at) {
          return { result: { index, id, status: 'unchanged', version: server.version, activity: server } };
        }
        const restored = activitiesService.restoreActivity(id, user, { source: 'sync' });
        return { result: { index, id, status: 'restored', version: restored.activity.version, historyId: restored.historyId, activity: restored.activity } };
      }

      // --- حذف نرم ---
      if (isDelete) {
        if (row.deleted_at) {
          return { result: { index, id, status: 'unchanged', version: server.version, deleted: true, activity: server } };
        }
        const deleted = activitiesService.deleteActivity(id, user, { source: 'sync', expectedVersion: server.version });
        return { result: { index, id, status: 'deleted', version: deleted.activity.version, historyId: deleted.historyId, activity: deleted.activity } };
      }

      // --- ویرایش ---
      if (row.deleted_at) {
        // نسخه‌ی سرور حذف شده است؛ به‌جای بازگردانی خودکار، تضاد ثبت می‌شود
        const note = `تضاد همگام‌سازی: فعالیت روی سرور حذف شده است (نسخه‌ی سرور ${server.version}).`;
        const { historyId } = recordConflict({ change, id, server, user, baseVersion, reason: 'server_deleted', note });
        return {
          result: { index, id, status: 'conflict', version: server.version, historyId, reason: 'server_deleted', clientVersion: baseVersion, serverVersion: server.version },
          conflict: {
            index,
            id,
            reason: 'server_deleted',
            clientVersion: baseVersion,
            serverVersion: server.version,
            server,
            attempted: change,
            historyId,
            note,
          },
        };
      }

      const updated = activitiesService.updateActivity(id, { ...change, id }, user, {
        source: 'sync',
        expectedVersion: server.version,
      });
      if (!updated.changed) {
        return { result: { index, id, status: 'unchanged', version: updated.activity.version, activity: updated.activity } };
      }
      return { result: { index, id, status: 'updated', version: updated.activity.version, historyId: updated.historyId, activity: updated.activity } };
    } catch (err) {
      if (err instanceof ApiError) {
        return { result: { index, id, status: 'rejected', code: err.code, error: err.message } };
      }
      throw err;
    }
  }

  function push(payload, user) {
    let changes;
    if (Array.isArray(payload)) changes = payload;
    else if (payload && typeof payload === 'object' && Array.isArray(payload.changes)) changes = payload.changes;
    else if (payload && typeof payload === 'object' && Array.isArray(payload.activities)) changes = payload.activities;
    else throw new ApiError(400, 'بدنه‌ی درخواست همگام‌سازی باید شامل آرایه‌ی changes باشد.', 'VALIDATION_ERROR');

    if (changes.length > MAX_SYNC_CHANGES) {
      throw new ApiError(413, `حداکثر ${MAX_SYNC_CHANGES} تغییر در هر درخواست همگام‌سازی مجاز است.`, 'TOO_MANY_CHANGES');
    }

    const results = [];
    const conflicts = [];
    const errors = [];
    const applied = { created: 0, updated: 0, deleted: 0, restored: 0, unchanged: 0, conflicts: 0, rejected: 0 };

    changes.forEach((change, index) => {
      const { result, conflict } = processChange(change, index, user);
      results.push(result);
      if (conflict) conflicts.push(conflict);
      if (result.status === 'rejected') errors.push({ index, id: result.id, code: result.code, error: result.error });
      if (result.status === 'conflict') applied.conflicts += 1;
      else if (result.status === 'rejected') applied.rejected += 1;
      else if (hasOwn(applied, result.status)) applied[result.status] += 1;
    });

    return { results, conflicts, errors, applied };
  }

  // همگام‌سازی کامل: ابتدا دریافت تغییرات از since، سپس اعمال تغییرات محلی
  function sync(payload, user) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new ApiError(400, 'بدنه‌ی درخواست همگام‌سازی باید یک شیء JSON باشد.', 'VALIDATION_ERROR');
    }
    const pulled = pull(payload);
    const pushed = payload.changes !== undefined || payload.activities !== undefined
      ? push(payload, user)
      : { results: [], conflicts: [], errors: [], applied: { created: 0, updated: 0, deleted: 0, restored: 0, unchanged: 0, conflicts: 0, rejected: 0 } };
    return {
      serverTime: serverTimeIso(db),
      cursor: getSyncSeq(db),
      since: pulled.since,
      sinceSeq: pulled.sinceSeq,
      count: pulled.count,
      changes: pulled.changes,
      ...pushed,
    };
  }

  return { pull, push, sync };
}

module.exports = { createSyncService, MAX_SYNC_CHANGES };
