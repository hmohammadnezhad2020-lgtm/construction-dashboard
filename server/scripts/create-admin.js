'use strict';

// ساخت اولین کاربر مدیر واحد از خط فرمان
// نمونه:
//   node scripts/create-admin.js --username admin --name "مدیر سامانه" --password "********"
// یا اجرای تعاملی: node scripts/create-admin.js

const path = require('node:path');
const { loadConfig } = require('../src/config');
const { openDb, closeDb } = require('../src/db');
const { createUsersService } = require('../src/users');
const { ensureStateExtra } = require('../src/state');

function usage() {
  console.log(`ساخت کاربر مدیر (مدیر واحد) برای سرور پروژه‌یار

استفاده:
  node scripts/create-admin.js [گزینه‌ها]

گزینه‌ها:
  --username <نام کاربری>   نام کاربری (۳ تا ۴۰ کاراکتر)
  --name <نام>              نام نمایشی (پیش‌فرض: مدیر واحد)
  --password <رمز>          رمز عبور (حداقل ۸ کاراکتر و حداکثر ۷۲ بایت)
  --telegram-id <شناسه>     شناسه‌ی تلگرام (اختیاری)
  --bale-id <شناسه>         شناسه‌ی بله (اختیاری)
  --help                    نمایش همین راهنما

اگر نام کاربری یا رمز عبور داده نشود، به‌صورت تعاملی و با رمز پنهان پرسیده می‌شود.
متغیرهای محیطی ADMIN_USERNAME، ADMIN_NAME، ADMIN_PASSWORD نیز پشتیبانی می‌شوند.
`);
}

function parseArgs(argv) {
  const args = {};
  const map = {
    '--username': 'username',
    '--name': 'name',
    '--password': 'password',
    '--telegram-id': 'telegramId',
    '--bale-id': 'baleId',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--help' || token === '-h') return { help: true };
    if (map[token]) {
      const value = argv[i + 1];
      if (value === undefined) throw new Error(`مقدار ${token} داده نشده است.`);
      args[map[token]] = value;
      i += 1;
    } else if (token.startsWith('--') && token.includes('=')) {
      const idx = token.indexOf('=');
      const key = token.slice(0, idx);
      if (!map[key]) throw new Error(`گزینه‌ی ناشناخته: ${key}`);
      args[map[key]] = token.slice(idx + 1);
    } else {
      throw new Error(`گزینه‌ی ناشناخته: ${token}`);
    }
  }
  return args;
}

function askHidden(question) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    if (!stdin.isTTY) {
      reject(new Error('ورودی تعاملی در دسترس نیست؛ رمز عبور را با --password یا ADMIN_PASSWORD بدهید.'));
      return;
    }
    stdout.write(question);
    let value = '';
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(!!wasRaw);
      stdin.pause();
    };
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          cleanup();
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          cleanup();
          stdout.write('\n');
          reject(new Error('عملیات لغو شد.'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          value = value.slice(0, -1);
        } else if (ch >= ' ') {
          value += ch;
        }
      }
    };
    stdin.on('data', onData);
  });
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error('خطا: ' + err.message);
    usage();
    process.exitCode = 1;
    return;
  }
  if (args.help) {
    usage();
    return;
  }

  let username = args.username ?? process.env.ADMIN_USERNAME ?? '';
  let name = args.name ?? process.env.ADMIN_NAME ?? '';
  let password = args.password ?? process.env.ADMIN_PASSWORD ?? '';
  const telegramId = args.telegramId ?? process.env.ADMIN_TELEGRAM_ID ?? '';
  const baleId = args.baleId ?? process.env.ADMIN_BALE_ID ?? '';

  if (!username || !name) {
    if (!process.stdin.isTTY) {
      if (!username) throw new Error('نام کاربری داده نشده است (--username).');
      if (!name) name = 'مدیر واحد';
    } else {
      const { createInterface } = require('node:readline/promises');
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try {
        if (!username) username = (await rl.question('نام کاربری مدیر: ')).trim();
        if (!name) name = (await rl.question('نام نمایشی مدیر [مدیر واحد]: ')).trim() || 'مدیر واحد';
      } finally {
        rl.close();
      }
    }
  }
  if (!name) name = 'مدیر واحد';
  if (!password) {
    if (process.stdin.isTTY) {
      password = await askHidden('رمز عبور (حداقل ۸ کاراکتر، نمایش داده نمی‌شود): ');
      const confirm = await askHidden('تکرار رمز عبور: ');
      if (password !== confirm) throw new Error('رمز عبور و تکرار آن یکسان نیستند.');
    } else {
      throw new Error('رمز عبور داده نشده است (--password یا ADMIN_PASSWORD).');
    }
  }

  const config = loadConfig(process.env);
  const db = openDb(config.dbPath);
  try {
    ensureStateExtra(db);
    const usersService = createUsersService({ db, config });
    const user = await usersService.createUser({
      username,
      name,
      password,
      role: 'manager',
      telegramId,
      baleId,
      allowedUnits: [],
      active: true,
    });
    console.log(`کاربر مدیر با موفقیت ساخته شد: ${user.username} — ${user.name} (${user.roleLabel})`);
    console.log('پایگاه داده: ' + config.dbPath);
  } finally {
    closeDb(db);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('خطا: ' + (err && err.message ? err.message : err));
    process.exitCode = 1;
  });
}

module.exports = { parseArgs };
