'use strict';

// ساخت فایل server/.env از روی .env.example با کلید JWT تصادفی (در صورت نبودن .env)
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const serverRoot = path.resolve(__dirname, '..');
const envPath = path.join(serverRoot, '.env');
const examplePath = path.join(serverRoot, '.env.example');

if (fs.existsSync(envPath)) {
  console.log('.env از قبل وجود دارد و تغییر نکرد.');
  process.exit(0);
}
if (!fs.existsSync(examplePath)) {
  console.error('فایل .env.example پیدا نشد.');
  process.exit(1);
}

const secret = crypto.randomBytes(48).toString('hex'); // 96 کاراکتر hex
const example = fs.readFileSync(examplePath, 'utf8');
if (!/^JWT_SECRET=.*$/m.test(example)) {
  console.error('خط JWT_SECRET در .env.example پیدا نشد.');
  process.exit(1);
}
const content = example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`);
fs.writeFileSync(envPath, content, { encoding: 'utf8', mode: 0o600 });
console.log('فایل .env با کلید JWT تصادفی ساخته شد. (مقدار کلید نمایش داده نمی‌شود)');
console.log('مسیر: ' + envPath);
