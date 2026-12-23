'use strict';

const fs = require('fs');
const path = require('path');
const { build, Platform, Arch } = require('electron-builder');

const desktopDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopDir, '..');
const dashboardDir = path.join(repoRoot, 'dashboard');

function readDashboardVersion() {
  const manifestPath = path.join(dashboardDir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest && typeof manifest.version === 'string' && /^\d+\.\d+\.\d+([-.+][0-9A-Za-z.-]+)?$/.test(manifest.version.trim())) {
    return { version: manifest.version.trim(), source: 'dashboard/manifest.json' };
  }
  // manifest داشبورد در حال حاضر فیلد version ندارد؛ نسخه‌ی همان انتشار از نشانگر sw.js خوانده می‌شود
  const swSource = fs.readFileSync(path.join(dashboardDir, 'sw.js'), 'utf8');
  const swMatch = swSource.match(/CACHE_VERSION\s*=\s*['"]projectyar-v([^'"]+)['"]/);
  if (swMatch) return { version: swMatch[1].trim(), source: 'dashboard/manifest.json → dashboard/sw.js' };
  const appSource = fs.readFileSync(path.join(dashboardDir, 'app.js'), 'utf8');
  const appMatch = appSource.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
  if (appMatch) return { version: appMatch[1].trim(), source: 'dashboard/manifest.json → dashboard/app.js' };
  throw new Error('نسخه‌ی داشبورد در dashboard/manifest.json یا نشانگرهای نسخه پیدا نشد.');
}

async function main() {
  const { version, source } = readDashboardVersion();
  const pkg = JSON.parse(fs.readFileSync(path.join(desktopDir, 'package.json'), 'utf8'));
  console.log(`[ProjectYar Desktop] version ${version} (from ${source})`);
  if (pkg.version !== version) {
    console.log(`[ProjectYar Desktop] package.json version is ${pkg.version}; build metadata uses ${version}`);
  }
  const config = Object.assign({}, pkg.build, {
    extraMetadata: Object.assign({}, (pkg.build && pkg.build.extraMetadata) || {}, { version }),
  });
  await build({
    projectDir: desktopDir,
    targets: Platform.WINDOWS.createTarget(['nsis'], Arch.x64),
    config,
    publish: 'never',
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
