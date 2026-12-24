'use strict';

const { ApiError } = require('./errors');
const { nowIso, nextSyncSeq, serverTimeIso, getSyncSeq } = require('./db');
const { readStateExtra, writeStateExtra } = require('./state');
const {
  DATA_VERSION,
  normalizeActivityInput,
  normalizeStateExtra,
  activityRowToDto,
  activityFieldsToColumnValues,
  activityDtoToDashboardProject,
  diffActivityFields,
} = require('./model');

const SERVER_VERSION = (() => {
  try {
    return require('../package.json').version || '1.0.0';
  } catch (_) {
    return '1.0.0';
  }
})();

function extractDashboardState(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ApiError(400, 'ساختار فایل ورودی باید یک شیء JSON باشد.', 'INVALID_IMPORT');
  }

  const isState = (v) => v && typeof v === 'object' && !Array.isArray(v) && Array.isArray(v.projects) && Array.isArray(v.tasks);

  if (isState(payload)) return payload;
  if (payload.data && isState(payload.data)) return payload.data;

  // پشتیبان دسکتاپ/داشبورد ممکن است وضعیت را در localStorage['py-data-v3'] داشته باشد
  if (payload.localStorage && typeof payload.localStorage['py-data-v3'] === 'string') {
    try {
      const parsed = JSON.parse(payload.localStorage['py-data-v3']);
      if (isState(parsed)) return parsed;
    } catch (_) {
      /* ignore */
    }
  }
  if (payload.data && typeof payload.data === 'object' && typeof payload.data['py-data-v3'] === 'string') {
    try {
      const parsed = JSON.parse(payload.data['py-data-v3']);
      if (isState(parsed)) return parsed;
    } catch (_) {
      /* ignore */
    }
  }

  throw new ApiError(400, 'ساختار فایل پشتیبان با این برنامه سازگار نیست (projects و tasks باید آرایه باشند).', 'INVALID_IMPORT');
}

function createDatasetService({ db, activitiesService }) {
  function exportData() {
    const extra = readStateExtra(db);
    const rows = db.prepare("SELECT * FROM activities WHERE deleted_at IS NULL ORDER BY created_at ASC, id ASC").all();
    const deletedCount = db.prepare('SELECT COUNT(*) AS c FROM activities WHERE deleted_at IS NOT NULL').get().c;
    const data = {
      version: DATA_VERSION,
      settings: { groupLabel: { ...extra.settings.groupLabel } },
      franchises: extra.franchises,
      disciplines: extra.disciplines,
      projects: rows.map((r) => activityDtoToDashboardProject(activityRowToDto(r))),
      tasks: extra.tasks,
    };
    return {
      app: 'projectyar',
      version: DATA_VERSION,
      exportedAt: new Date().toISOString(),
      serverVersion: SERVER_VERSION,
      meta: {
        serverTime: serverTimeIso(db),
        cursor: getSyncSeq(db),
        counts: {
          projects: data.projects.length,
          deletedProjects: deletedCount,
          tasks: data.tasks.length,
          franchises: data.franchises.length,
          disciplines: data.disciplines.length,
        },
      },
      data,
    };
  }

  // واردسازی کامل (جایگزینی کل فعالیت‌ها و داده‌های تکمیلی داشبورد) — فقط مدیر
  function importData(payload, user) {
    if (!user || user.role !== 'manager') {
      throw new ApiError(403, 'واردسازی کامل داده فقط توسط مدیر واحد مجاز است.', 'FORBIDDEN');
    }
    const state = extractDashboardState(payload);
    const rawTs = nowIso(db);
    const nowMs = Date.now();

    // ابتدا بخش‌های تکمیلی (رشته‌ها، واحدها، وظایف) نرمال می‌شوند تا رشته‌های سفارشی برای نرمال‌سازی فعالیت‌ها در دسترس باشند
    const extraForProjects = normalizeStateExtra(state, { nowIsoStr: rawTs, nowMs, projectIds: null });

    const seenIds = new Set();
    const normalizedProjects = state.projects
      .filter((p) => p && typeof p === 'object' && p.id)
      .map((p) => {
        const fields = normalizeActivityInput(p, {
          mode: 'import',
          stateExtra: extraForProjects,
          nowIsoStr: rawTs,
        });
        if (seenIds.has(fields.id)) {
          throw new ApiError(400, `شناسه‌ی فعالیت تکراری در فایل ورودی: ${fields.id}`, 'INVALID_IMPORT');
        }
        seenIds.add(fields.id);
        return fields;
      });

    const extra = normalizeStateExtra(state, { nowIsoStr: rawTs, nowMs, projectIds: seenIds });
    const beforeExtra = readStateExtra(db);

    const run = db.transaction(() => {
      const oldRows = db.prepare('SELECT * FROM activities ORDER BY id ASC').all();
      const oldById = new Map(oldRows.map((r) => [r.id, activityRowToDto(r)]));
      const oldLiveCount = oldRows.filter((r) => !r.deleted_at).length;

      const importedIds = new Set(normalizedProjects.map((p) => p.id));
      const removedIds = oldRows.map((r) => r.id).filter((id) => !importedIds.has(id));

      db.prepare('DELETE FROM activities').run();
      writeStateExtra(db, extra);

      const insertStmt = db.prepare(
        `INSERT INTO activities (id, title, franchise_id, franchise_ids, priority, discipline, contractor, manager,
           planned_start, planned_end, actual_start, actual_end, planned_progress, actual_progress, status,
           action_status, follow_up_date, follow_up_ref, last_action, action_updated_at, updated_at, updated_by,
           description, created_at, version, sync_seq, deleted_at, deleted_by)
         VALUES (@id, @title, @franchise_id, @franchise_ids, @priority, @discipline, @contractor, @manager,
           @planned_start, @planned_end, @actual_start, @actual_end, @planned_progress, @actual_progress, @status,
           @action_status, @follow_up_date, @follow_up_ref, @last_action, @action_updated_at, @updated_at, @updated_by,
           @description, @created_at, @version, @sync_seq, @deleted_at, @deleted_by)`
      );

      let importedCount = 0;
      for (const fields of normalizedProjects) {
        const at = nowIso(db);
        const seq = nextSyncSeq(db);
        const colVals = activityFieldsToColumnValues(fields);
        insertStmt.run({
          ...colVals,
          id: fields.id,
          updated_at: at,
          updated_by: user.username,
          version: 1,
          sync_seq: seq,
          deleted_at: null,
          deleted_by: '',
        });
        const afterDto = activityRowToDto(activitiesService.getRow(fields.id));
        const beforeDto = oldById.get(fields.id) || null;
        activitiesService.recordHistory({
          activityId: fields.id,
          action: 'import',
          user,
          at,
          before: beforeDto,
          after: afterDto,
          changedFields: diffActivityFields(beforeDto, afterDto),
          source: 'import',
          note: 'واردسازی کامل داده (جایگزینی)',
        });
        importedCount += 1;
      }

      for (const id of removedIds) {
        const beforeDto = oldById.get(id);
        const at = nowIso(db);
        activitiesService.recordHistory({
          activityId: id,
          action: 'delete',
          user,
          at,
          before: beforeDto,
          after: null,
          changedFields: diffActivityFields(beforeDto, null),
          source: 'import',
          note: 'حذف در واردسازی کامل داده (جایگزینی)',
        });
      }

      const summaryAt = nowIso(db);
      const summaryId = activitiesService.recordHistory({
        activityId: '__dataset__',
        action: 'import',
        user,
        at: summaryAt,
        before: {
          activities: oldRows.length,
          liveActivities: oldLiveCount,
          tasks: beforeExtra.tasks.length,
        },
        after: {
          activities: importedCount,
          removed: removedIds.length,
          tasks: extra.tasks.length,
          franchises: extra.franchises.length,
          disciplines: extra.disciplines.length,
        },
        changedFields: ['dataset'],
        source: 'import',
        note: 'واردسازی کامل داده‌ی داشبورد از JSON',
      });

      return { importedCount, removedCount: removedIds.length, summaryId };
    });

    const res = run();
    return {
      ok: true,
      imported: {
        activities: res.importedCount,
        removed: res.removedCount,
        tasks: extra.tasks.length,
        franchises: extra.franchises.length,
        disciplines: extra.disciplines.length,
      },
      historyId: res.summaryId,
    };
  }

  return { exportData, importData };
}

module.exports = { createDatasetService, extractDashboardState, SERVER_VERSION };
