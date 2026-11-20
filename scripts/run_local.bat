@echo off
setlocal
echo ===================================================
echo   Prezo - Starting local servers
echo ===================================================
echo.

cd /d "%~dp0.."

rem --- AI service: start it only if nothing answers on port 8787 (avoids "address already in use")
curl -s -m 2 http://localhost:8787/health >nul 2>&1
if %errorlevel%==0 (
    echo AI service is already running on http://localhost:8787 - not starting another one.
) else (
    echo Starting Prezo AI Service on http://localhost:8787
    start "Prezo AI Agent Service" cmd /k "npm --prefix services/prezo-ai run dev"
)

rem --- Open the browser on the Prezo cards after the app has had time to start
start "" cmd /c "timeout /t 12 >nul & start http://localhost:3000/prezo"

echo.
echo Starting the app on http://localhost:3000   (Prezo cards: http://localhost:3000/prezo)
echo Close this window to stop the app. Close the "Prezo AI Agent Service" window to stop the AI service.
echo.
call npm run dev
