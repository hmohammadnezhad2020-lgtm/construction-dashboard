-- پروژه‌یار — طرح پایگاه داده‌ی سرور (SQLite / better-sqlite3)
-- همه‌ی زمان‌ها به‌صورت ISO-8601 (UTC) ذخیره می‌شوند.

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT    NOT NULL,
  role          TEXT    NOT NULL CHECK (role IN ('manager', 'editor', 'viewer')),
  password_hash TEXT    NOT NULL,
  telegram_id   TEXT    NOT NULL DEFAULT '',
  bale_id       TEXT    NOT NULL DEFAULT '',
  allowed_units TEXT    NOT NULL DEFAULT '[]', -- JSON array از شناسه‌ی واحدهای مجاز ویرایشگر
  active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at    TEXT    NOT NULL,
  updated_at    TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS activities (
  id               TEXT    PRIMARY KEY,
  title            TEXT    NOT NULL,
  franchise_id     TEXT    NOT NULL,              -- واحد اصلی (franchiseId در داشبورد)
  franchise_ids    TEXT    NOT NULL DEFAULT '[]', -- JSON array عضویت چندواحدی
  priority         INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
  discipline       TEXT    NOT NULL DEFAULT 'execution',
  contractor       TEXT    NOT NULL DEFAULT '',
  manager          TEXT    NOT NULL DEFAULT '',
  planned_start    TEXT    NOT NULL DEFAULT '',
  planned_end      TEXT    NOT NULL DEFAULT '',
  actual_start     TEXT    NOT NULL DEFAULT '',
  actual_end       TEXT    NOT NULL DEFAULT '',
  planned_progress INTEGER NOT NULL DEFAULT 0 CHECK (planned_progress BETWEEN 0 AND 100),
  actual_progress  INTEGER NOT NULL DEFAULT 0 CHECK (actual_progress BETWEEN 0 AND 100),
  status           TEXT    NOT NULL DEFAULT 'notstarted'
                     CHECK (status IN ('notstarted', 'active', 'done', 'onhold')),
  action_status    TEXT    NOT NULL DEFAULT 'open'
                     CHECK (action_status IN ('open', 'following', 'overdue', 'closed')),
  follow_up_date   TEXT    NOT NULL DEFAULT '',
  follow_up_ref    TEXT    NOT NULL DEFAULT '',
  last_action      TEXT    NOT NULL DEFAULT '',
  action_updated_at TEXT   NOT NULL DEFAULT '',   -- فیلد updatedAt داشبورد (تاریخ بروزرسانی اقدام)
  updated_at       TEXT    NOT NULL,              -- زمان آخرین تغییر در سرور (همگام‌سازی)
  updated_by       TEXT    NOT NULL DEFAULT '',   -- نام کاربری آخرین ویرایشگر
  description      TEXT    NOT NULL DEFAULT '',
  created_at       TEXT    NOT NULL,
  version          INTEGER NOT NULL DEFAULT 1,
  sync_seq         INTEGER NOT NULL DEFAULT 0,    -- شماره‌ی ترتیب جهانی تغییر برای همگام‌سازی
  deleted_at       TEXT,                          -- حذف نرم؛ NULL یعنی فعال
  deleted_by       TEXT    NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_activities_updated_at ON activities (updated_at);
CREATE INDEX IF NOT EXISTS idx_activities_sync_seq ON activities (sync_seq);
CREATE INDEX IF NOT EXISTS idx_activities_franchise ON activities (franchise_id);
CREATE INDEX IF NOT EXISTS idx_activities_status ON activities (status);
CREATE INDEX IF NOT EXISTS idx_activities_action_status ON activities (action_status);
CREATE INDEX IF NOT EXISTS idx_activities_deleted_at ON activities (deleted_at);

CREATE TABLE IF NOT EXISTS history (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  activity_id    TEXT    NOT NULL,                -- برای رویدادهای کل مجموعه: '__dataset__'
  action         TEXT    NOT NULL,                -- create | update | delete | restore | import | conflict | ...
  user_id        INTEGER,
  user_name      TEXT    NOT NULL DEFAULT '',
  at             TEXT    NOT NULL,
  before_json    TEXT,                            -- مقدار قبل (JSON) یا NULL
  after_json     TEXT,                            -- مقدار بعد (JSON) یا NULL
  changed_fields TEXT    NOT NULL DEFAULT '[]',   -- JSON array از نام فیلدهای تغییرکرده
  source         TEXT    NOT NULL DEFAULT 'api',  -- api | sync | import | cli | system
  note           TEXT    NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_history_activity ON history (activity_id);
CREATE INDEX IF NOT EXISTS idx_history_at ON history (at);
CREATE INDEX IF NOT EXISTS idx_history_user ON history (user_id);

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
