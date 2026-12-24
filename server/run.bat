@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [ProjectYar] Node.js 22 or newer is required. Install it from https://nodejs.org and run this file again.
  exit /b 1
)

node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
if errorlevel 1 (
  echo [ProjectYar] Node.js 22 or newer is required. Current version:
  node -v
  exit /b 1
)

if not exist "node_modules\better-sqlite3" (
  echo [ProjectYar] Installing dependencies. This is needed only once...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [ProjectYar] npm install failed.
    exit /b 1
  )
)

if not exist ".env" (
  echo [ProjectYar] Creating .env with a random JWT secret...
  call node scripts\init-env.js
  if errorlevel 1 exit /b 1
)

echo [ProjectYar] Starting server... Press Ctrl+C to stop.
echo [ProjectYar] Dashboard: http://127.0.0.1:3000/dashboard/   Health: http://127.0.0.1:3000/api/health
node src\server.js
exit /b %errorlevel%
