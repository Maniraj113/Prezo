@echo off
setlocal
echo ===================================================
echo   Prezo - local app (real AI service on Cloud Run)
echo ===================================================
echo.

cd /d "%~dp0.."

rem Always use the live AI service. This overrides any old localhost value in .env.local.
rem To use a different service, run:  set PREZO_AI_URL=https://your-service   before this file.
if "%PREZO_AI_URL%"=="" set PREZO_AI_URL=https://prezo-ai-1093797978925.asia-south1.run.app
echo AI service: %PREZO_AI_URL%
curl -s -m 20 %PREZO_AI_URL%/health
echo.
echo.

start "" cmd /c "timeout /t 12 >nul & start http://localhost:3000/dashboard/doctors"

echo App: http://localhost:3000   (open a doctor, tab PREP (AI); first card can take up to a minute)
echo Close this window to stop.
echo.
call npm run dev
