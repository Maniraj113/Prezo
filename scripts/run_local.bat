@echo off
echo ===================================================
echo   Prezo Field Intelligence - Starting Local Server
echo ===================================================
echo.

cd /d "%~dp0\.."

REM Free port 3000 if in use
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000 ^| findstr LISTENING 2^>nul') do (
    echo Freeing port 3000 (PID: %%a)...
    taskkill /F /PID %%a >nul 2>&1
)

REM Clear stale .next cache if exists
if exist ".next" (
    echo Cleaning stale .next cache...
    rmdir /s /q ".next" >nul 2>&1
)

echo Starting Prezo development server on http://localhost:3000 ...
echo.

REM Open browser after 2 seconds in parallel
start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3000"

npm run dev
