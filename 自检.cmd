@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Node.js 24 is required.
 pause
 exit /b 2
)
if not exist "node_modules\pngjs\package.json" (
 echo Run npm ci --ignore-scripts from the project root, or use the deps ZIP.
 pause
 exit /b 2
)
node tools/selftest.mjs
set code=%errorlevel%
pause
exit /b %code%
