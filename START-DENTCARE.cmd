@echo off
setlocal EnableExtensions DisableDelayedExpansion
title DentCare - Local clinic
cd /d "%~dp0backend" || goto failed
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 or later and reopen this file.
  goto failed
)
set "DOTENV_CONFIG_PATH=%CD%\.env"
if not exist "%DOTENV_CONFIG_PATH%" set "DOTENV_CONFIG_PATH=%USERPROFILE%\Documents\DentCareApp\backend\.env"
if not exist "%DOTENV_CONFIG_PATH%" (
  echo DentCare could not find the original backend .env file.
  echo Place your PRIVATE backend .env inside this copy's backend folder.
  goto failed
)
if not exist "..\frontend\dist\index.html" (
  echo Extract the full archive before running START-DENTCARE.cmd.
  goto failed
)
if exist "node_modules\.bin\prisma.cmd" if exist "node_modules\googleapis\package.json" goto start
echo Installing the backend packages for this copy. Internet is required on first use.
call npm.cmd ci --include=dev --prefer-offline --no-audit --no-fund
if errorlevel 1 goto failed
:start
echo Starting the local application. Leave this window open.
node start-local.cjs
if errorlevel 1 goto failed
exit /b 0
:failed
echo DentCare did not start. Check the error above.
pause
exit /b 1
