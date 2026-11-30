@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js from https://nodejs.org first & pause & exit /b)
if not exist private.pem node keys.js init
if not exist admin-pass.txt start "" cmd /c "timeout /t 3 >nul & notepad admin-pass.txt"
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000/admin"
echo.
echo  License server is running. Keep this window open.
echo  Admin panel: http://localhost:3000/admin
echo.
node server.js
