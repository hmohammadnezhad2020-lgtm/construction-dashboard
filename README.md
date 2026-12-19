# quiz-project

این مخزن شامل تمرین‌های خط فرمان و پروژهٔ **پروژه‌یار** (داشبورد مدیریت پروژه‌ی احداث) است.

## محتویات

| مسیر | توضیح |
|---|---|
| `dashboard/` | وب‌اپلیکیشن «پروژه‌یار» — داشبورد مدیریت پروژه‌ی احداث با HTML/CSS/JS خالص، فارسی و راست‌به‌چپ، کاملاً آفلاین و قابل نصب (PWA)؛ شامل نمودار S، نمودار گانت، پشتیبان‌گیری JSON و واردسازی CSV |
| `about/team.txt` | نام و نقش اعضای تیم (تمرین خط فرمان) |
| `docs/checklist.md` | چک‌لیست تمرین‌ها |
| `scripts/`، `data/` | پوشه‌های خالی تمرین |
| `.github/workflows/deploy-pages.yml` | ورک‌فلو انتشار خودکار داشبورد روی GitHub Pages |
| `.env.example` | نمونه متغیرهای محیطی دیتابیس (فایل واقعی `.env` هرگز commit نمی‌شود) |

## تمرین‌های خط فرمان (Git Bash)

```bash
pwd                                  # /c/Users/IT
mkdir quiz-project && cd quiz-project
mkdir about temp
cd about
echo "Hosein Mohammadnezhad" > team.txt
echo "Role: Unit Manager" >> team.txt
cat team.txt
touch ../temp/test.txt
rm -r ../temp
```

نتیجه: `about/team.txt` شامل نام و نقش است و پوشهٔ `temp` پس از ساخت فایل آزمایشی حذف شد.

## اجرای داشبورد

- **نسخهٔ منتشرشده:** <https://hmohammadnezhad2020-lgtm.github.io/quiz-project/dashboard/>
- **آفلاین و بدون سرور:** فایل `dashboard/index.html` را مستقیماً در مرورگر باز کنید.
- **با فعال شدن PWA:**

  ```bash
  cd dashboard
  python -m http.server 8080
  # http://localhost:8080
  ```

جزئیات امکانات و ساختار در [`dashboard/README.md`](dashboard/README.md) آمده است.

## انتشار روی GitHub Pages

ورک‌فلو آماده است (`deploy-pages.yml`) و با هر push روی `main` پوشهٔ `dashboard` را منتشر می‌کند. از روی سیستم خودتان (در پوشهٔ `quiz-project`) اجرا کنید:

```bash
git init -b main
git add .
git commit -m "Add ProjectYar dashboard and shell exercises"
git remote add origin https://github.com/<USERNAME>/quiz-project.git
git push -u origin main
```

سپس در GitHub:

1. مخزن خالی `quiz-project` را بسازید (بدون README یا فایل اضافه).
2. در **Settings → Pages** گزینهٔ **Source** را روی **GitHub Actions** قرار دهید.
3. آدرس نهایی در قالب `https://<USERNAME>.github.io/quiz-project/dashboard/` منتشر می‌شود.

> در حال حاضر Pages روی حالت سرو از ریشهٔ شاخهٔ `main` است و داشبورد در همان مسیر `dashboard/` قابل دسترسی است.

> فایل `.env` حاوی اطلاعات حساس است و در `.gitignore` قرار دارد؛ پیش از push مطمئن شوید با `git status` در فهرست فایل‌های commit نیست.
