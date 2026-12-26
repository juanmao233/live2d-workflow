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
if not "%~2"=="" (
 echo Drop only one file or one folder. Use a folder for two images.
 pause
 exit /b 2
)
if "%~1"=="" (
 node tools/open.mjs
) else (
 node tools/open.mjs "%~f1"
)
set code=%errorlevel%
if not "%code%"=="0" pause
exit /b %code%
