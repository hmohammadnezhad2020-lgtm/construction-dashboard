# سرور پروژه‌یار (Node.js + Express + SQLite)

سرور مرکزی «پروژه‌یار» برای مدیریت فعالیت‌ها، کاربران و همگام‌سازی آفلاین. این برنامه داده‌های خود را در پایگاه داده‌ی SQLite نگه می‌دارد، داشبورد موجود در پوشه‌ی `dashboard/` را از همان دامنه سرو می‌کند (بدون CORS) و API احراز هویت‌شده با JWT در اختیار کلاینت‌ها (از جمله اپ دسکتاپ) قرار می‌دهد.

> پاسخ‌های خطا همیشه به شکل `{ "error": "پیام فارسی", "code": "کد_خطا" }` هستند و در صورت وجود جزئیات، فیلد `details` اضافه می‌شود.

## فهرست

- [ویژگی‌ها](#ویژگیها)
- [پیش‌نیازها و ساختار](#پیشنیازها-و-ساختار)
- [اجرای سریع در ویندوز](#اجرای-سریع-در-ویندوز)
- [اجرای مستقیم در لینوکس / مک](#اجرای-مستقیم-در-لینوکس--مک)
- [تنظیمات `.env`](#تنظیمات-env)
- [کاربران، نقش‌ها و دسترسی‌ها](#کاربران-نقشها-و-دسترسیها)
- [پشتیبان‌گیری خودکار روزانه](#پشتیبانگیری-خودکار-روزانه)
- [بازیابی پایگاه داده](#بازیابی-پایگاه-داده)
- [امنیت](#امنیت)
- [مستندات API](#مستندات-api)
- [مدل داده و تطابق با داشبورد](#مدل-داده-و-تطابق-با-داشبورد)
- [تست‌های خودکار](#تستهای-خودکار)
- [انتقال به سرور مجازی (VPS)؛ راهنمای گام‌به‌گام](#انتقال-به-سرور-مجازی-vps-راهنمای-گامبهگام)
- [رفع اشکال](#رفع-اشکال)

## ویژگی‌ها

- **کاربران و نقش‌ها:** مدیر واحد (`manager`)، ویرایشگر (`editor`) و مشاهده‌گر (`viewer`)؛ رمزها فقط با **bcrypt** هش می‌شوند.
- **فعالیت‌ها:** همه‌ی فیلدهای فعلی داشبورد (عنوان، واحد/واحدهای مرتبط، اولویت، رشته، پیمانکار، مسئول، تاریخ‌های برنامه‌ای/واقعی، درصدها، وضعیت، وضعیت اقدام، تاریخ/مرجع پیگیری، آخرین اقدام، تاریخ بروزرسانی اقدام، شرح، تاریخ ایجاد) به‌همراه `version`، `updatedAt` سرور، `updatedBy` و حذف نرم.
- **تاریخچه (history):** برای هر تغییر (ایجاد، ویرایش، حذف، بازیابی، تضاد همگام‌سازی، واردسازی) مقدارهای قبل/بعد، فهرست فیلدهای تغییرکرده، کاربر، زمان، منبع و توضیح ثبت می‌شود.
- **همگام‌سازی:** دریافت تغییرات از یک زمان (`since`) یا شماره‌ی ترتیب (`cursor` / `sinceSeq`) و ارسال تغییرات محلی؛ در صورت ارسال نسخه‌ی کهنه، تضاد تشخیص داده می‌شود، داده‌ی سرور تغییر نمی‌کند و تضاد با جزئیات در `history` ثبت می‌شود.
- **خروجی/ورودی کامل JSON:** سازگار با پشتیبان داشبورد (`{ app: 'projectyar', version: 3, data: {...} }`) و خروجی دسکتاپ.
- **داشبورد استاتیک:** در مسیر `/dashboard/` از همان مبدأ؛ `/` به `/dashboard/` هدایت می‌شود. دامنه‌ی Service Worker داشبورد `/dashboard/` است و درخواست‌های `/api/*` را قطع نمی‌کند.
- **پشتیبان‌گیری خودکار:** هر ۲۴ ساعت یک نسخه‌ی سالم SQLite ساخته می‌شود و فقط **۳۰ نسخه‌ی آخر** نگه داشته می‌شود.
- **امنیت:** هدرهای `helmet` با CSP، محدودیت تلاش‌های ناموفق ورود، عدم ثبت رمز/توکن در لاگ‌ها، احراز هویت JWT با الگوریتم ثابت HS256.
- **حدود ۵۰ کاربر هم‌زمان:** SQLite در حالت WAL با `busy_timeout` و منطق همگام‌سازی ترتیبی؛ تست ۵۰ درخواست هم‌زمان در تست‌ها وجود دارد.

## پیش‌نیازها و ساختار

- **Node.js نسخه‌ی ۲۲ یا بالاتر** (توسعه و تست با Node 26 انجام شده است).
- ویندوز، لینوکس یا مک. نصب وابستگی‌ها: `npm install` (یا در سرور `npm ci --omit=dev`).
- پایگاه‌های داده و پشتیبان‌ها در `server/data/` و `server/backups/` ساخته می‌شوند و در `.gitignore` هستند.

```
quiz-project/
├── dashboard/                 # داشبورد استاتیک (بدون تغییر) — در /dashboard/ سرو می‌شود
├── server/
│   ├── src/
│   │   ├── server.js          # ورودی اجرا، وب‌سرور، پشتیبان‌گیری، خاموشی تمیز
│   │   ├── app.js             # برنامه‌ی Express، مسیرها، helmet، rate limit، خطاها
│   │   ├── config.js          # خواندن .env و اعتبارسنجی پیکربندی
│   │   ├── db.js              # باز کردن SQLite، WAL، ساعت منطقی و sync_seq
│   │   ├── schema.sql         # جدول‌های users, activities, history, meta
│   │   ├── model.js           # نرمال‌سازی فعالیت‌ها، تبدیل ردیف/API/داشبورد
│   │   ├── users.js           # سرویس کاربران
│   │   ├── passwords.js       # bcrypt و اعتبارسنجی رمز
│   │   ├── auth.js            # ورود، JWT، میان‌افزار احراز هویت و نقش‌ها
│   │   ├── activities.js      # CRUD، جستجو/فیلتر، حذف نرم، تاریخچه
│   │   ├── sync.js            # pull/push/combined و تضادها
│   │   ├── dataset.js         # خروجی/واردسازی کامل JSON
│   │   ├── state.js           # داده‌های غیرفعالیتی داشبورد در meta.state_extra
│   │   └── backup.js          # پشتیبان‌گیری و نگهداری ۳۰ نسخه
│   ├── scripts/
│   │   ├── create-admin.js    # ساخت اولین کاربر مدیر
│   │   ├── init-env.js        # ساخت .env با کلید JWT تصادفی
│   │   └── backup-manual.js   # ساخت فوری پشتیبان دستی
│   ├── test/                  # تست‌های خودکار (node --test)
│   ├── deploy/
│   │   ├── projectyar-server.service   # واحد systemd
│   │   └── nginx-projectyar.conf       # نمونه‌ی reverse proxy با HTTPS
│   ├── run.bat                # اجرای ویندوز
│   ├── .env.example           # نمونه‌ی تنظیمات (بدون راز واقعی)
│   ├── package.json
│   └── README.md
```

## اجرای سریع در ویندوز

1. Node.js 22 یا جدیدتر را از <https://nodejs.org> نصب کنید.
2. روی `server\run.bat` دوبار کلیک کنید (یا در ترمینال `cd server` و سپس `run.bat`).
   - بار اول وابستگی‌ها را با `npm install` نصب می‌کند.
   - اگر `.env` نباشد، با اجرای `scripts/init-env.js` فایلی با کلید JWT تصادفی ۹۶ کاراکتری می‌سازد.
   - سرور روی `http://127.0.0.1:3000` بالا می‌آید؛ داشبورد: `http://127.0.0.1:3000/dashboard/`
3. **بار اول** یک کاربر مدیر بسازید (پنجره‌ی ترمینال دیگر، در پوشه‌ی `server`):

```bat
node scripts\create-admin.js --username admin --name "مدیر سامانه" --password "یک-رمز-قوی-حداقل-۸-کاراکتر"
```

اگر `--password` را ندهید و ترمینال تعاملی باشد، رمز به‌صورت پنهان پرسیده می‌شود. شناسه‌های تلگرام و بله اختیاری‌اند: `--telegram-id @myid --bale-id 12345`.
می‌توانید از متغیرهای محیطی `ADMIN_USERNAME`، `ADMIN_NAME`، `ADMIN_PASSWORD` هم استفاده کنید.

4. ورود از API:

```bat
curl -s -X POST http://127.0.0.1:3000/api/auth/login -H "Content-Type: application/json" -d "{\"username\":\"admin\",\"password\":\"یک-رمز-قوی-حداقل-۸-کاراکتر\"}"
```

پاسخ شامل `token` است که در هدر `Authorization: Bearer <token>` درخواست‌های بعدی قرار می‌گیرد.

## اجرای مستقیم در لینوکس / مک

```bash
cd server
npm install
npm run init-env          # فقط اگر .env ندارید
node scripts/create-admin.js --username admin --name "مدیر سامانه" --password "رمز-قوی-شما"
npm start
```

## تنظیمات `.env`

فایل `server/.env` فقط از روی `server/.env.example` ساخته می‌شود. **هرگز `.env` را در مخزن قرار ندهید** (در `.gitignore` است). مقادیر موجود در محیط (Environment) بر فایل `.env` اولویت دارند.

| متغیر | پیش‌فرض | توضیح |
|---|---|---|
| `NODE_ENV` | `production` در نمونه | `production` یا `development`/`test` |
| `HOST` | `127.0.0.1` | نشانی گوش‌دادن سرور. پشت nginx همان `127.0.0.1` بماند |
| `PORT` | `3000` | پورت سرور HTTP |
| `JWT_SECRET` | — (الزامی) | حداقل ۳۲ بایت؛ با `npm run init-env` تصادفی ساخته می‌شود. مقدار نمونه پذیرفته نمی‌شود |
| `JWT_EXPIRES_IN` | `12h` | مدت اعتبار توکن ورود |
| `DB_PATH` | `./data/projectyar.db` | مسیر فایل SQLite (نسبت به پوشه‌ی `server` یا مطلق) |
| `BACKUP_DIR` | `./backups` | پوشه‌ی پشتیبان‌ها |
| `BACKUP_INTERVAL_HOURS` | `24` | فاصله‌ی پشتیبان‌گیری خودکار (ساعت) |
| `BACKUP_KEEP` | `30` | تعداد نسخه‌های نگهداری‌شده (قدیمی‌ترها حذف می‌شوند) |
| `BACKUP_ON_START` | `true` | اگر از آخرین پشتیبان بیش از فاصله‌ی مقرر گذشته باشد، هنگام شروع سرور پشتیبان بگیر |
| `DASHBOARD_DIR` | `../dashboard` | پوشه‌ی فایل‌های استاتیک داشبورد |
| `BCRYPT_ROUNDS` | `10` | هزینه‌ی bcrypt (۴ تا ۱۵) |
| `LOGIN_RATE_LIMIT_MAX` | `10` | حداکثر تلاش‌های **ناموفق** ورود در هر بازه |
| `LOGIN_RATE_LIMIT_WINDOW_MIN` | `15` | طول بازه‌ی محدودیت ورود (دقیقه) |
| `TRUST_PROXY` | `loopback` | پشت nginx همین بماند تا IP واقعی کاربر برای محدودیت ورود تشخیص داده شود؛ در اتصال مستقیم بدون پروکسی `false` بگذارید |
| `API_BODY_LIMIT` | `10mb` | حداکثر حجم بدنه‌ی JSON (برای واردسازی پشتیبان) |
| `LOG_REQUESTS` | `true` | ثبت خطوط خلاصه‌ی درخواست‌های `/api` (بدون بدنه، هدر، رمز یا توکن) |

## کاربران، نقش‌ها و دسترسی‌ها

| نقش | برچسب فارسی | دسترسی |
|---|---|---|
| `manager` | مدیر واحد | همه‌ی کارها: فعالیت‌ها (همه‌ی واحدها از جمله `__shared__` و `__unmapped__`)، حذف/بازیابی، مشاهده‌ی حذف‌شده‌ها، مدیریت کاربران، واردسازی کامل داده، خروجی داده، رسیدگی به تضادها با ویرایش/تأیید از طریق API |
| `editor` | ویرایشگر | خواندن همه‌ی فعالیت‌ها؛ ایجاد/ویرایش/حذف/بازیابی و همگام‌سازی فقط برای فعالیت‌هایی که **همه‌ی واحدهای فعلی و واحدهای مقصد** آن‌ها در `allowedUnits` کاربر باشد (زیرمجموعه‌ی `wtpg`, `swi`, `asu1`) |
| `viewer` | مشاهده‌گر | فقط خواندن: فعالیت‌ها، تاریخچه، خروجی داده و دریافت تغییرات همگام‌سازی |

- کاربر غیرفعال (`active=false`) نمی‌تواند وارد شود و توکن‌های قبلی‌اش هم بلافاصله بی‌اعتبار می‌شوند (کاربر در هر درخواست از پایگاه داده بازخوانی می‌شود).
- حذف کاربر در API به‌معنی **غیرفعال‌سازی** است تا سوابق `history` و نام کاربر حفظ شود (`DELETE /api/users/:id`).
- همیشه باید دست‌کم یک مدیر فعال باقی بماند؛ تنزل نقش یا غیرفعال‌سازی آخرین مدیر با خطای `LAST_MANAGER` رد می‌شود.
- واحدهای ویژه‌ی `__shared__` و `__unmapped__` فقط برای مدیر قابل استفاده‌اند.
- «تأیید تغییرات» مدیر: تغییرات همگام‌سازی‌شده بلافاصله اعمال می‌شوند و تضادها در `history` با اکشن `conflict` ثبت می‌شوند؛ مدیر با مشاهده‌ی تضادها (`GET /api/history?action=conflict`) می‌تواند نسخه‌ی درست را با ویرایش عادی فعالیت یا واردسازی کامل داده اعمال/جایگزین کند.

## پشتیبان‌گیری خودکار روزانه

- هنگام شروع سرور، اگر پشتیبانی در `BACKUP_DIR` نباشد یا از آخرین پشتیبان بیشتر از `BACKUP_INTERVAL_HOURS` گذشته باشد، یک پشتیبان فوری گرفته می‌شود (`BACKUP_ON_START=true`).
- سرور هر ساعت بررسی می‌کند و در صورت رسیدن موعد، با `db.backup()` یک کپی سازگار (حتی هنگام کار سرور) با نام `projectyar-YYYY-MM-DD_HH-mm-ss-SSS.db` (زمان UTC) در `BACKUP_DIR` می‌سازد.
- پس از هر پشتیبان‌گیری، فقط `BACKUP_KEEP` نسخه‌ی آخر (پیش‌فرض ۳۰) نگه داشته می‌شود و بقیه حذف می‌شوند. فایل‌های غیرمرتبط در آن پوشه دست‌نخورده می‌مانند.
- پشتیبان‌گیری‌های هم‌زمان با هم ادغام می‌شوند تا هم‌پوشانی رخ ندهد. زمان آخرین پشتیبان در `/api/health` و جدول `meta` ثبت می‌شود.
- در لاگ‌ها فقط نام فایل، حجم و تعداد حذف‌شده‌ها ثبت می‌شود (نه محتوای داده یا رازها).
- **توصیه‌ی مهم:** پشتیبان‌ها روی همان سرور هستند؛ برای محافظت در برابر خرابی سرور، پوشه‌ی `backups/` را روزانه به فضای ابری یا سرور دیگر هم منتقل کنید (مثلاً `rclone` یا `scp` در cron). نمونه:

```bash
# در crontab کاربر projectyar (روزی یک‌بار)
0 2 * * * rsync -az /opt/projectyar/server/backups/ backup@other-host:/srv/projectyar-backups/
```

## بازیابی پایگاه داده

1. سرویس را متوقف کنید: `sudo systemctl stop projectyar-server` (یا در ویندوز `Ctrl+C`).
2. فایل‌های فعلی را کنار بگذارید: `data/projectyar.db`، `data/projectyar.db-wal` و `data/projectyar.db-shm` (در صورت وجود).
3. یکی از فایل‌های پشتیبان را کپی کنید:

```bash
cp /opt/projectyar/server/backups/projectyar-2026-12-23_02-00-00-000.db /opt/projectyar/server/data/projectyar.db
```

4. مالکیت فایل را درست کنید (`chown projectyar:projectyar data/projectyar.db`) و سرویس را دوباره شروع کنید.
5. با `GET /api/health` و یک ورود آزمایشی صحت بازیابی را بررسی کنید.

> فایل پشتیبان یک پایگاه SQLite کامل است؛ می‌توانید آن را با `sqlite3 backup.db "PRAGMA integrity_check;"` بررسی کنید.

## امنیت

- **رمزها:** فقط با bcrypt هش می‌شوند (`$2b$...`)؛ نه در پاسخ API، نه در لاگ، نه در خروجی داده برمی‌گردند. حداقل طول ۸ کاراکتر و حداکثر ۷۲ بایت (محدودیت bcrypt؛ کاراکترهای فارسی در UTF-8 دو بایت‌اند).
- **ورود:** در برابر ناموجود بودن کاربر و حساب غیرفعال، مقایسه‌ی ساختگی bcrypt انجام و پیام یکسان برگردانده می‌شود. محدودیت نرخ روی تلاش‌های ناموفق (`429` با کد `RATE_LIMITED`)؛ ورودهای موفق شمرده نمی‌شوند. پشت nginx، `TRUST_PROXY=loopback` باعث می‌شود محدودیت بر اساس IP واقعی کاربر اعمال شود.
- **JWT:** الگوریتم به `HS256` محدود است، همراه با `issuer=projectyar-server` و `audience=projectyar` و انقضا. توکن‌ها در لاگ ثبت نمی‌شوند و در پایگاه داده ذخیره نمی‌شوند.
- **هدرها:** `helmet` با CSP سخت‌گیرانه (اسکریپت/استایل inline فقط از خود منبع برای سازگاری با داشبورد)، `X-Content-Type-Options: nosniff`، `X-Frame-Options: SAMEORIGIN`، `Referrer-Policy: no-referrer` و ... . پاسخ‌های `/api/*` با `Cache-Control: no-store` هستند.
- **لاگ‌ها:** فقط متد، مسیر (بدون query string)، کد وضعیت و مدت‌زمان ثبت می‌شود. خطاهای پیش‌بینی‌نشده فقط با پیام/stack در لاگ سرور می‌آیند نه در پاسخ کاربر.
- **فایل `.env`:** در `.gitignore` است؛ آن را با دسترسی محدود (`chmod 600 .env`) نگه دارید و کلید JWT را در مخزن یا پیام‌رسان‌ها قرار ندهید.
- **HTTPS:** در استقرار واقعی الزاماً پشت nginx با گواهی Let's Encrypt (نمونه در `deploy/nginx-projectyar.conf`). سرور فقط روی `127.0.0.1` گوش دهد.

## مستندات API

نشانی پایه: `https://your-domain` یا `http://127.0.0.1:3000`.
همه‌ی مسیرهای `/api` به‌جز `/api/health` و `/api/auth/login` نیازمند هدر `Authorization: Bearer <token>` هستند (صفحات استاتیک داشبورد در `/dashboard/` بدون احراز هویت سرو می‌شوند). بدنه‌ها JSON با `Content-Type: application/json`.

### سلامت

- `GET /api/health` — بدون احراز هویت. پاسخ `200`:

```json
{
  "status": "ok",
  "ok": true,
  "app": "projectyar-server",
  "version": "1.0.0",
  "time": "2026-12-23T20:00:00.000Z",
  "uptimeSeconds": 123,
  "database": "ok",
  "lastBackupAt": "2026-12-23T02:00:00.000Z"
}
```

### احراز هویت

- `POST /api/auth/login` — بدنه `{ "username": "...", "password": "..." }`.
  پاسخ `200`: `{ "token": "...", "tokenType": "Bearer", "expiresIn": "12h", "user": {...} }`.
  خطاها: `401 INVALID_CREDENTIALS`، `429 RATE_LIMITED`.
- `GET /api/auth/me` — کاربر جاری: `{ "user": {...} }`.

### کاربران (فقط مدیر)

شیء کاربر در پاسخ‌ها: `id, username, name, role, roleLabel, telegramId, baleId, allowedUnits[], active, createdAt, updatedAt`.

- `GET /api/users` → `{ "users": [...] }`
- `POST /api/users` — بدنه: `{ username, name, password, role, telegramId?, baleId?, allowedUnits?, active? }` → `201 { "user": {...} }`
- `GET /api/users/:id` → `{ "user": {...} }`
- `PUT /api/users/:id` یا `PATCH /api/users/:id` — ویرایش جزئی؛ برای تغییر رمز `password` را بفرستید.
- `DELETE /api/users/:id` — غیرفعال‌سازی کاربر → `{ "ok": true, "user": {...}, "deactivated": true }`

قواعد: `username` یکتا (بدون حساسیت به بزرگی/کوچکی حروف)، `role` یکی از `manager|editor|viewer`، `allowedUnits` زیرمجموعه‌ی `wtpg, swi, asu1`. خطاها: `400 VALIDATION_ERROR`، `400 LAST_MANAGER`، `409 USERNAME_TAKEN`، `403 FORBIDDEN`.

### فعالیت‌ها

شیء فعالیت در پاسخ‌ها (`activity`):

```json
{
  "id": "p_...",
  "title": "نصب و راه‌اندازی پمپ",
  "franchiseId": "wtpg",
  "franchiseIds": ["wtpg", "swi"],
  "priority": 1,
  "discipline": "engineering",
  "contractor": "پیمانکار",
  "manager": "مسئول",
  "plannedStart": "2026-02-01",
  "plannedEnd": "2026-03-01",
  "actualStart": "2026-02-03",
  "actualEnd": "",
  "plannedProgress": 40,
  "actualProgress": 50,
  "status": "active",
  "actionStatus": "following",
  "followUpDate": "2026-02-15",
  "followUpRef": "دفتر فنی",
  "lastAction": "پیگیری اولیه",
  "actionUpdatedAt": "2026-02-10",
  "description": "توضیح",
  "createdAt": "2026-02-01T08:00:00.000Z",
  "updatedAt": "2026-12-23T20:00:00.000Z",
  "updatedBy": "editor",
  "version": 1,
  "deletedAt": null,
  "deletedBy": ""
}
```

- `GET /api/activities` — فهرست با فیلترها و صفحه‌بندی. پاسخ: `{ "items": [...], "total": 12, "limit": 100, "offset": 0 }`.
  - فیلترها: `franchise` (یا `franchiseId` / `unit`؛ شامل فعالیت‌های چندواحدی هم می‌شود)، `discipline`، `status`، `actionStatus`، `priority` (۱..۳)، `contractor`، `manager` (جستجوی جزئی)، `updatedBy`، `since` (زمان ISO روی `updatedAt` سرور)، `includeDeleted=true` (فقط مدیر)، `q` یا `search` (جستجوی چندکلمه‌ای AND در عنوان، شرح، پیمانکار، مسئول، مرجع پیگیری و آخرین اقدام؛ «ي/ك» عربی با «ی/ک» فارسی یکسان جستجو می‌شوند).
  - صفحه‌بندی و مرتب‌سازی: `limit` (پیش‌فرض ۱۰۰، حداکثر ۵۰۰)، `offset`، `sort` (`updatedAt` پیش‌فرض، `createdAt`، `priority`، `plannedStart`، `plannedEnd`، `followUpDate`، `title`، `status`، `version`)، `order` (`asc` یا `desc` پیش‌فرض).
- `GET /api/activities/:id` — `{ "activity": {...} }`. حذف‌شده‌ها فقط برای مدیر با `?includeDeleted=true`.
- `POST /api/activities` — ایجاد (مدیر یا ویرایشگر مجاز). فیلد `id` اختیاری است (در صورت نبودن تولید می‌شود). `version`، `updatedBy`، `updatedAt` سرور نادیده گرفته می‌شوند. برای تاریخ اقدام داشبورد بفرستید: `actionUpdatedAt` یا `updatedAt` به شکل تاریخ `YYYY-MM-DD`. پاسخ `201`: `{ "activity": {...}, "historyId": 12 }`.
- `PUT /api/activities/:id` یا `PATCH /api/activities/:id` — ویرایش. اگر `version` بفرستید و با نسخه‌ی سرور برابر نباشد، `409 VERSION_CONFLICT` با `details.current` برمی‌گردد. `PATCH` فقط فیلدهای ارسالی را تغییر می‌دهد. پاسخ: `{ "activity": {...}, "historyId": 13, "changed": true }` (اگر تغییری نباشد `historyId: null, changed: false`).
- `DELETE /api/activities/:id?version=N` — حذف نرم (`deletedAt`, `deletedBy`, افزایش `version`). پاسخ: `{ "ok": true, "activity": {...}, "historyId": 14 }`.
- `POST /api/activities/:id/restore` — بازیابی فعالیت حذف‌شده.
- `GET /api/activities/:id/history` — تاریخچه‌ی یک فعالیت (صفحه‌بندی‌شده مثل `/api/history`).
- `GET /api/history` — تاریخچه‌ی کلی با فیلترهای `activityId`، `action` (`create|update|delete|restore|conflict|import`)، `userId`، `since`، `conflictsOnly=true`، `limit`، `offset`، `order`. پاسخ: `{ "items": [...], "total": 50, "limit": 100, "offset": 0 }`.

هر آیتم تاریخچه: `{ id, activityId, action, userId, userName, at, before, after, changedFields, source, note }`.
`source` یکی از `api|sync|import`. در تضادها، `before` نسخه‌ی سرور، `after` تغییر تلاش‌شده‌ی کلاینت و `note` توضیح تضاد است.

**اعتبارسنجی و نرمال‌سازی:** `title` الزامی (پیش‌فرض «فعالیت بدون عنوان» فقط در واردسازی)، `franchiseId` الزامی و یکی از `wtpg|swi|asu1|__shared__|__unmapped__`. اگر `franchiseId` ست باشد، `franchiseIds` بر اساس آن نرمال می‌شود (اگر `franchiseId` در `franchiseIds` نباشد، به ابتدای آن اضافه می‌شود و تکراری‌ها حذف می‌شوند). `priority` ۱..۳ (پیش‌فرض ۲)، `discipline` باید از رشته‌های موجود باشد (پیش‌فرض `execution`). تاریخ‌های نامعتبر خالی و درصدها به بازه‌ی ۰..۱۰۰ محدود می‌شوند. `status=done` باعث `actualProgress=100` و `actionStatus=closed` می‌شود؛ `plannedEnd` نامعتبر یا قبل از `plannedStart` به `plannedStart` اصلاح می‌شود.

### همگام‌سازی

- `GET /api/sync/pull?since=<ISO>&cursor=<عدد>` (نام‌های جایگزین: `GET /api/sync`، پارامترهای `cursor`، `sinceSeq`، `updatedSince`):
  - با `cursor`/`sinceSeq`: همه‌ی فعالیت‌هایی که `sync_seq` آن‌ها بزرگ‌تر از مقدار داده‌شده است (شامل حذف‌های نرم) به ترتیب `sync_seq`.
  - با `since`: فعالیت‌هایی که `updatedAt` سرور آن‌ها اکیداً بزرگ‌تر از زمان داده‌شده است.
  - بدون پارامتر: همه‌ی فعالیت‌ها (شامل حذف‌شده‌ها).
  - پاسخ: `{ "serverTime": "...", "cursor": 42, "since": "...", "sinceSeq": null, "count": 3, "changes": [activity, ...] }`.
- `POST /api/sync/push` — بدنه `{ "changes": [ ... ] }` یا مستقیماً آرایه‌ی تغییرات. هر تغییر یک شیء شبیه فعالیت است، به‌همراه یکی از حالت‌های زیر:
  - **ایجاد:** بدون `version` (یا `version: null`) و `id` جدید/ناموجود. (اگر `id` ندهید ساخته می‌شود.)
  - **ویرایش:** `id` موجود + `version` برابر نسخه‌ی سرور که کلاینت بر اساس آن تغییر داده است. فقط فیلدهای ارسالی تغییر می‌کنند (مثل PATCH).
  - **حذف:** `{ "id", "version", "deleted": true }` یا `action: "delete"`.
  - **بازیابی:** `{ "id", "version", "action": "restore" }`.
  - پاسخ `200`:

```json
{
  "results": [
    { "index": 0, "id": "p_1", "status": "updated", "version": 3, "historyId": 15, "activity": { } },
    { "index": 1, "id": "p_2", "status": "conflict", "version": 5, "historyId": 16, "reason": "version_conflict", "clientVersion": 4, "serverVersion": 5 }
  ],
  "conflicts": [
    { "index": 1, "id": "p_2", "reason": "version_conflict", "clientVersion": 4, "serverVersion": 5, "server": { }, "attempted": { }, "historyId": 16, "note": "تضاد همگام‌سازی: ..." }
  ],
  "errors": [],
  "applied": { "created": 0, "updated": 1, "deleted": 0, "restored": 0, "unchanged": 0, "conflicts": 1, "rejected": 0 }
}
```

  - `status` هر نتیجه: `created|updated|deleted|restored|unchanged|conflict|rejected`.
  - **تضاد:** اگر `version` با نسخه‌ی سرور برابر نباشد، یا نسخه‌ی پایه ارسال نشود، یا فعالیت روی سرور حذف شده باشد و کلاینت بخواهد ویرایش کند → داده‌ی سرور تغییر نمی‌کند، آیتم در `conflicts` می‌آید و یک رکورد `history` با `action: "conflict"` (شامل `before` = نسخه‌ی سرور، `after` = تلاش کلاینت، `changedFields` = فیلدهای کاری ارسالی، `userName` = ارسال‌کننده) ثبت می‌شود. `reason` یکی از `version_conflict` یا `server_deleted` است.
  - **rejected:** خطای اعتبارسنجی یا نداشتن دسترسی واحد (`UNIT_FORBIDDEN`)؛ در `errors` هم می‌آید.
  - محدودیت: حداکثر ۱۰۰۰ تغییر در هر درخواست. نقش `viewer` اجازه‌ی push ندارد (`403`).
- `POST /api/sync` — همگام‌سازی ترکیبی: بدنه `{ "since": "<ISO>", "cursor": 5, "changes": [...] }`؛ ابتدا تغییرات از سرور از `since`/`cursor` خوانده می‌شود، سپس `changes` اعمال می‌شوند. پاسخ همان ساختار pull است به‌همراه `results`، `conflicts`، `errors`، `applied` و `cursor`/`serverTime` به‌روز.

**الگوی پیشنهادی کلاینت آفلاین:** در هر همگام‌سازی، ابتدا `POST /api/sync` با `since` = `serverTime` دریافتی قبلی و `changes` = تغییرات محلی (هرکدام با `version` پایه) بفرستید؛ نتیجه‌ی هر آیتم را بر اساس `id` اعمال کنید؛ برای `conflict`ها نسخه‌ی `server` را جایگزین یا به کاربر برای تصمیم نشان دهید. `cursor` را برای دریافت بدون از دست رفتن تغییرات به‌کار ببرید (چون `sync_seq` یکتا و صعودی است).

### خروجی و واردسازی کامل داده

- `GET /api/export` — دانلود پشتیبان کامل سازگار با داشبورد (همه‌ی نقش‌ها). هدر `Content-Disposition` با نام `projectyar-backup-YYYY-MM-DD.json`. ساختار:

```json
{
  "app": "projectyar",
  "version": 3,
  "exportedAt": "...",
  "serverVersion": "1.0.0",
  "meta": { "serverTime": "...", "cursor": 42, "counts": { "projects": 10, "deletedProjects": 1, "tasks": 2, "franchises": 3, "disciplines": 6 } },
  "data": {
    "version": 3,
    "settings": { "groupLabel": { "singular": "واحد", "plural": "واحدها" } },
    "franchises": [ { "id": "wtpg", "name": "...", "...": "..." } ],
    "disciplines": [ { "id": "execution", "label": "...", "color": "#..." } ],
    "projects": [ { "id": "p_...", "title": "...", "franchiseId": "wtpg", "franchiseIds": ["wtpg"], "updatedAt": "2026-02-10", "...": "..." } ],
    "tasks": [ { "id": "t_...", "projectId": "p_...", "title": "...", "...": "..." } ]
  }
}
```

  در این خروجی، `updatedAt` هر پروژه همان **تاریخ اقدام داشبورد** (`actionUpdatedAt`) است و فیلدهای خاص سرور (`version`, `updatedBy`, `deletedAt`) در `projects` قرار نمی‌گیرند؛ فعالیت‌های حذف‌شده هم صادر نمی‌شوند. خروجی مستقیماً در داشبورد (بخش پشتیبان‌گیری) و اپ دسکتاپ قابل بازگردانی است.
- `POST /api/import` — **فقط مدیر**. بدنه می‌تواند یکی از این‌ها باشد:
  1. خروجی `GET /api/export` یا پشتیبان داشبورد: `{ app: 'projectyar', version: 3, data: { ... } }`
  2. وضعیت خام داشبورد: `{ version, settings, franchises, disciplines, projects, tasks }`
  3. خروجی اپ دسکتاپ: شیء دارای `localStorage['py-data-v3']` (رشته‌ی JSON وضعیت) یا `data['py-data-v3']`.

  رفتار: کل فعالیت‌ها و داده‌های تکمیلی (واحدها، رشته‌ها، وظایف، تنظیمات) **جایگزین** می‌شوند؛ برای هر فعالیت یک رکورد `history` با `action: "import"` و برای فعالیت‌های حذف‌شده `action: "delete"` با `source: "import"` ثبت می‌شود و یک رکورد خلاصه با `activityId: "__dataset__"`. اعتبارسنجی کامل پیش از تغییر داده انجام می‌شود؛ در صورت خطا (از جمله شناسه‌ی تکراری) هیچ تغییری اعمال نمی‌شود. پاسخ:

```json
{ "ok": true, "imported": { "activities": 10, "removed": 2, "tasks": 3, "franchises": 3, "disciplines": 7 }, "historyId": 120 }
```

## مدل داده و تطابق با داشبورد

- جدول‌های SQLite (نام ستون‌ها snake_case): `users`, `activities`, `history`, `meta` (به‌همراه `schema.sql`).
- API و DTOها camelCase و هم‌نام با فیلدهای داشبورد هستند (`franchiseId`, `franchiseIds`, `plannedStart`, ...).
- **نکته‌ی مهم درباره‌ی `updatedAt`:** در داشبورد، فیلد `updatedAt` هر پروژه تاریخ آخرین اقدام/بروزرسانی به شکل `YYYY-MM-DD` است. در سرور این مقدار در ستون `action_updated_at` نگهداری و در API با نام `actionUpdatedAt` ارائه می‌شود؛ `updatedAt` سرور یک **زمان ISO کامل** و اکیداً صعودی (ساعت منطقی) برای همگام‌سازی است و `updatedBy` نام کاربری آخرین ویرایشگر و `version` عدد نسخه است. در ورودی API اگر `updatedAt` به شکل تاریخ `YYYY-MM-DD` بفرستید، به‌عنوان تاریخ اقدام پذیرفته می‌شود. در خروجی `/api/export` مقدار `actionUpdatedAt` دوباره به `updatedAt` داشبورد نگاشت می‌شود.
- `projects` داشبورد = فعالیت‌ها؛ `franchises` = واحدها؛ `tasks` = وظایف. داده‌های غیرفعالیتی (settings، franchises، disciplines، tasks) در `meta.state_extra` به‌صورت JSON نگهداری می‌شوند و با `POST /api/import` جایگزین می‌شوند.
- واحدها: `wtpg`، `swi`، `asu1` (واحدهای عادی) و `__shared__`، `__unmapped__` (فقط مدیر). رشته‌های پیش‌فرض: `execution, engineering, procurement, delivery, qc, commissioning` به‌همراه رشته‌های سفارشی واردشده از داشبورد.
- وضعیت فعالیت: `notstarted|active|done|onhold`؛ وضعیت اقدام: `open|following|overdue|closed`؛ اولویت: `1..3`.
- **حذف نرم:** حذف‌ها `deleted_at`/`deleted_by` را پر و `version` را زیاد می‌کنند؛ در فهرست عادی دیده نمی‌شوند ولی در pull همگام‌سازی با `deletedAt` غیرتهی می‌آیند تا کلاینت‌ها آن‌ها را حذف کنند.

## تست‌های خودکار

```bash
cd server
npm test
```

تست‌ها با `node --test` اجرا می‌شوند و پایگاه داده‌ی موقت خود را در پوشه‌ی موقت سیستم می‌سازند (به داده‌ی واقعی دست نمی‌زنند). پوشش:

- `test/api.test.js`: سلامت، هدرهای امنیتی، داشبورد استاتیک، احراز هویت/JWT/کاربر غیرفعال، مدیریت کاربران و bcrypt، محافظت از آخرین مدیر، CRUD فعالیت‌ها، اعتبارسنجی، جستجو/فیلتر/صفحه‌بندی، ۵۰ درخواست هم‌زمان، حذف نرم/بازیابی، تاریخچه، همگام‌سازی pull/push/تضاد/حذف/بازیابی، خروجی/واردسازی سازگار با داشبورد، JSON نامعتبر.
- `test/security.test.js`: محدودیت نرخ ورود، عدم افشای رمز/توکن در لاگ‌ها، bcrypt و حدود رمز، قید الگوریتم/issuer/audience توکن، اعتبارسنجی پیکربندی، واحدهای مجاز، آرگومان‌های CLI.
- `test/backup.test.js`: سلامت نسخه‌ی پشتیبان، نگهداری ۳۰ نسخه، حذف قدیمی‌ها، عدم هم‌پوشانی، زمان‌بندی، ساعت منطقی و `sync_seq`.
- `test/cli.test.js`: ساخت مدیر با CLI (بدون افشای رمز/هش)، اجرای مبتنی بر متغیر محیطی، تولید `.env` با کلید تصادفی و عدم بازنویسی آن.

## انتقال به سرور مجازی (VPS)؛ راهنمای گام‌به‌گام

راهنمای زیر برای **Ubuntu 22.04/24.04** (مشابه Debian) با دامنه‌ی فرضی `projectyar.example.com` است. نام دامنه را با دامنه‌ی واقعی خود عوض کنید.

### گام ۰: آماده‌سازی دامنه و دسترسی

1. رکورد DNS نوع `A` دامنه (و در صورت نیاز `AAAA`) را به IP سرور مجازی وصل کنید و تا فعال شدن DNS صبر کنید (`dig +short projectyar.example.com`).
2. با SSH وارد سرور شوید (`ssh root@SERVER_IP`) و بسته‌های پایه را به‌روز کنید:

```bash
apt update && apt upgrade -y
apt install -y curl git nginx ufw build-essential python3 sqlite3 rsync
```

### گام ۱: نصب Node.js ۲۲

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs
node -v   # باید v22 یا بالاتر باشد
npm -v
```

### گام ۲: کاربر اختصاصی و انتقال کد

```bash
adduser --system --group --home /opt/projectyar --shell /bin/bash projectyar
mkdir -p /opt/projectyar
```

کد را از مخزن گیت به سرور منتقل کنید. اگر مخزن روی GitHub/گیت‌سرور خصوصی است:

```bash
su - projectyar
git clone <URL-مخزن> /opt/projectyar/repo
# یا اگر دسترسی گیت نیست، از ویندوز با scp/zip کپی کنید:
# scp -r quiz-project\dashboard quiz-project\server root@SERVER_IP:/opt/projectyar/
```

فرض می‌کنیم ساختار `/opt/projectyar/dashboard` و `/opt/projectyar/server` باشد (مثل ساختار مخزن):

```bash
# اگر از گیت کلون کرده‌اید:
ln -s /opt/projectyar/repo/dashboard /opt/projectyar/dashboard
ln -s /opt/projectyar/repo/server /opt/projectyar/server
# در غیر این صورت پوشه‌ها را مستقیم با scp کپی کنید (بدون node_modules، data، backups و .env)
```

> فایل `.env` ریشه‌ی مخزن را هرگز به سرور منتقل نکنید؛ سرور فقط `server/.env` خودش را می‌خواند.

### گام ۳: نصب وابستگی‌ها و ساخت `.env`

```bash
cd /opt/projectyar/server
npm ci --omit=dev
npm run init-env            # فایل .env با JWT_SECRET تصادفی ۹۶ کاراکتری می‌سازد
chmod 600 .env
```

بررسی کنید `better-sqlite3` به‌درستی بارگذاری می‌شود:

```bash
node -e "const D=require('better-sqlite3'); const d=new D(':memory:'); console.log('sqlite', d.prepare('select sqlite_version() v').get().v)"
```

اگر نصب یا بارگذاری `better-sqlite3` به کامپایل نیاز داشت، `build-essential python3` (گام ۰) را نصب کنید و دوباره `npm ci --omit=dev` بزنید. باینری‌های آماده معمولاً برای Node 22 روی لینوکس وجود دارند.

تنظیمات `server/.env` را برای استقرار بررسی کنید. مقادیر پیش‌فرض مناسب‌اند (`HOST=127.0.0.1`، `PORT=3000`، `TRUST_PROXY=loopback`، `BACKUP_INTERVAL_HOURS=24`، `BACKUP_KEEP=30`). مالکیت پوشه را به کاربر سرویس بدهید:

```bash
chown -R projectyar:projectyar /opt/projectyar/server
mkdir -p /opt/projectyar/server/data /opt/projectyar/server/backups
chown -R projectyar:projectyar /opt/projectyar/server/data /opt/projectyar/server/backups
```

ساخت اولین مدیر:

```bash
su - projectyar -c 'cd /opt/projectyar/server && node scripts/create-admin.js --username admin --name "مدیر سامانه"'
# رمز به‌صورت پنهان پرسیده می‌شود
```

### گام ۴: تنظیم سرویس systemd

```bash
cp /opt/projectyar/server/deploy/projectyar-server.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now projectyar-server
systemctl status projectyar-server --no-pager
journalctl -u projectyar-server -n 50 --no-pager
```

نکته: مسیرهای فایل unit فرض کرده برنامه در `/opt/projectyar/server` است و کاربر `projectyar` است. اگر مسیر دیگری دارید، `WorkingDirectory`، `ExecStart`، `EnvironmentFile` و `ReadWritePaths` را متناسب تغییر دهید. اگر Node را جای دیگری نصب کرده‌اید مسیر `/usr/bin/node` را در `ExecStart` اصلاح کنید (`which node`).

آزمودن محلی:

```bash
curl -s http://127.0.0.1:3000/api/health
```

باید `"status":"ok"` ببینید.

### گام ۵: nginx و HTTPS

ابتدا یک تنظیم موقت فقط-HTTP می‌سازیم تا certbot بتواند دامنه را تأیید و گواهی را صادر کند:

```bash
rm -f /etc/nginx/sites-enabled/default
mkdir -p /var/www/html
cat > /etc/nginx/sites-available/projectyar <<'EOF'
server {
    listen 80;
    listen [::]:80;
    server_name projectyar.example.com;
    location /.well-known/acme-challenge/ { root /var/www/html; }
    location / { return 404; }
}
EOF
ln -sf /etc/nginx/sites-available/projectyar /etc/nginx/sites-enabled/projectyar
nginx -t && systemctl reload nginx

apt install -y certbot
certbot certonly --webroot -w /var/www/html -d projectyar.example.com \
  --agree-tos -m admin@projectyar.example.com --no-eff-email
```

> در سه دستور بالا `projectyar.example.com` و ایمیل را با دامنه و ایمیل واقعی خود عوض کنید. اگر certbot به هر دلیل با webroot مشکل داشت، می‌توانید به‌جای آن `certbot --nginx -d دامنه-واقعی-شما` را اجرا کنید و سپس تنظیم نهایی زیر را اعمال کنید.

اکنون تنظیم نهایی HTTPS را از فایل نمونه کپی کنید (فایل نمونه مسیر گواهی `/etc/letsencrypt/live/projectyar.example.com/` را دارد؛ دامنه را در آن جایگزین کنید):

```bash
cp /opt/projectyar/server/deploy/nginx-projectyar.conf /etc/nginx/sites-available/projectyar
sed -i 's/projectyar.example.com/دامنه-واقعی-شما/g' /etc/nginx/sites-available/projectyar
nginx -t && systemctl reload nginx
```

تنظیم نهایی شامل بلوک ۸۰ (تأیید ACME و هدایت به HTTPS) و بلوک ۴۴۳ با TLS، هدر HSTS، `client_max_body_size 10m` و `proxy_pass http://127.0.0.1:3000;` همراه با هدرهای `X-Forwarded-*` است. اگر مسیر گواهی certbot شما متفاوت است (مثلاً `--cert-name` دیگری داده‌اید)، مسیرهای `ssl_certificate` و `ssl_certificate_key` را در فایل تنظیم اصلاح کنید.

تمدید خودکار گواهی توسط timer بسته‌ی certbot انجام می‌شود؛ بررسی کنید:

```bash
systemctl list-timers | grep certbot
certbot renew --dry-run
```

فایروال را فقط برای SSH، HTTP و HTTPS باز کنید:

```bash
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw enable
ufw status
```

### گام ۶: راستی‌آزمایی از بیرون

```bash
curl -s https://دامنه-واقعی-شما/api/health
# داشبورد باید باز شود:
curl -sI https://دامنه-واقعی-شما/dashboard/ | head -n 5
# ورود آزمایشی:
curl -s -X POST https://دامنه-واقعی-شما/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"رمز-مدیر"}'
```

نکات:
- محدودیت تلاش ورود با `TRUST_PROXY=loopback` بر اساس IP واقعی کاربر کار می‌کند چون nginx روی همان سرور است.
- `server/index` روی `127.0.0.1` گوش می‌دهد و از بیرون مستقیماً در دسترس نیست.
- اگر آدرس داشبورد را در مرورگر باز کنید، Service Worker فقط محدوده‌ی `/dashboard/` را کنترل می‌کند و `/api/*` تحت تأثیر کش آفلاین آن نیست.

### گام ۷: انتقال داده‌های موجود داشبورد/دسکتاپ به سرور

داده‌های فعلی داشبورد در مرورگر (localStorage) و اپ دسکتاپ محلی هستند. برای انتقال:

1. در داشبورد فعلی، از بخش پشتیبان‌گیری یک فایل JSON بگیرید (یا از اپ دسکتاپ خروجی بگیرید). ساختار فایل `{ app: 'projectyar', version: 3, data: {...} }` است.
2. توکن مدیر را بگیرید و فایل را با `POST /api/import` وارد کنید:

```bash
TOKEN=$(curl -s -X POST https://دامنه-واقعی-شما/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"رمز-مدیر"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')

curl -s -X POST https://دامنه-واقعی-شما/api/import \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @projectyar-backup.json
```

3. خروجی باید `{"ok":true,"imported":{"activities":N,...}}` باشد. سپس با `GET /api/export` یا `GET /api/activities` صحت داده را بررسی کنید. این عملیات را فقط یک‌بار در زمان راه‌اندازی انجام دهید، چون واردسازی داده‌های فعلی سرور را جایگزین می‌کند.

### گام ۸: انتقال پشتیبان‌ها و مراقبت پس از استقرار

- پشتیبان‌گیری خودکار از همان ابتدای اجرای سرویس فعال است؛ با `curl https://دامنه/api/health` مقدار `lastBackupAt` را ببینید و محتویات `backups/` را بررسی کنید (`ls -lh /opt/projectyar/server/backups`).
- یک نسخه‌ی خارج از سرور هم نگه دارید (بخش پشتیبان‌گیری را ببینید).
- به‌روزرسانی نسخه‌ی بعدی: `cd /opt/projectyar/server && git pull && npm ci --omit=dev && systemctl restart projectyar-server`. پیش از آن یک پشتیبان دستی بگیرید:

```bash
cd /opt/projectyar/server
npm run backup:manual
```

(اسکریپت `scripts/backup-manual.js` یک پشتیبان با دلیل `manual` در `BACKUP_DIR` می‌سازد و فقط نام فایل را چاپ می‌کند.) یا ساده‌تر: سرویس را متوقف کنید، فایل `data/projectyar.db` را کپی کنید و دوباره شروع کنید.

### گام ۹: چک‌لیست امنیتی نهایی

- [ ] `.env` فقط روی سرور است و در گیت نیست (`git status` نباید `.env` نشان دهد).
- [ ] `JWT_SECRET` تصادفی و حداقل ۳۲ بایت است (`npm run init-env`).
- [ ] سرور فقط روی `127.0.0.1` گوش می‌دهد و پورت ۳۰۰۰ از بیرون بسته است (فایروال + `HOST`).
- [ ] HTTPS با گواهی معتبر برقرار است و HTTP به HTTPS هدایت می‌شود.
- [ ] nginx فقط `X-Forwarded-*` را ست می‌کند؛ هدرهای امنیتی از Helmet می‌آیند.
- [ ] پشتیبان‌گیری خودکار فعال است و یک نسخه‌ی خارج از سرور هم گرفته می‌شود؛ بازیابی آزمایشی انجام شده است.
- [ ] رمز مدیر قوی است و برای هر کاربر حساب جداگانه با کمترین نقش لازم ساخته شده است.

## رفع اشکال

- **سرور با پیام «JWT_SECRET ...» بالا نمی‌آید:** `.env` را با `npm run init-env` بسازید یا مقدار `JWT_SECRET` را با یک رشته‌ی تصادفی حداقل ۳۲ کاراکتری جایگزین کنید.
- **`EADDRINUSE`:** پورت ۳۰۰۰ اشغال است؛ سرویس قبلی را ببندید یا `PORT` را در `.env` تغییر دهید (و `proxy_pass` در nginx را هم به‌روز کنید).
- **`EACCES` یا نبود دسترسی به `data/`/`backups/` در لینوکس:** مالکیت را با `chown -R projectyar:projectyar /opt/projectyar/server` درست کنید.
- **`better-sqlite3` بارگذاری نمی‌شود:** Node را هم‌راستا با نسخه‌ای که `npm ci` با آن اجرا شده نگه دارید و `build-essential python3` را نصب و `npm ci --omit=dev` را تکرار کنید.
- **ورود مدام `429` می‌گیرد:** تعداد تلاش‌های ناموفق از `LOGIN_RATE_LIMIT_MAX` در بازه‌ی `LOGIN_RATE_LIMIT_WINDOW_MIN` گذشته است؛ کمی صبر کنید. اگر پشت پروکسی معتبر هستید مطمئن شوید `TRUST_PROXY=loopback` است، وگرنه همه‌ی کاربران یک IP حساب می‌شوند.
- **داشبورد باز می‌شود ولی «پروژه‌یار» صفحه‌ی سفید است:** مطمئن شوید از مسیر `/dashboard/` (با اسلش پایانی) باز کرده‌اید و `DASHBOARD_DIR` در `.env` به پوشه‌ی درست اشاره می‌کند. کش Service Worker را با یک‌بار Hard Refresh پاک کنید.
- **پشتیبان‌گیری انجام نمی‌شود:** `journalctl -u projectyar-server | grep backup` را ببینید؛ از قابل‌نوشتن بودن `BACKUP_DIR` مطمئن شوید. فاصله‌ی پیش‌فرض ۲۴ ساعت است؛ برای آزمایش، مقدار `BACKUP_INTERVAL_HOURS` را موقتاً کم کنید.
- **تضاد زیاد در همگام‌سازی:** کلاینت باید هر تغییر را با `version` آخرین نسخه‌ای که دیده ارسال کند و پس از دریافت `conflict` نسخه‌ی `server` را جایگزین کند. فهرست تضادها: `GET /api/history?action=conflict`.
