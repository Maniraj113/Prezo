@echo off
setlocal
cd /d "%~dp0.."

rem  run_local.bat          app on localhost:3000, AI service on Cloud Run (nothing to set up)
rem  run_local.bat local    app AND AI service both on your laptop (needs: gcloud auth login)
rem  run_local.bat clean    same as default, but clears the Next.js cache first (fixes odd 404/500)

if /i "%1"=="clean" ( if exist .next rmdir /s /q .next )

if /i "%1"=="local" (
    set PREZO_AI_URL=http://localhost:8787
    set AI_MODE=live
    set GEMINI_BACKEND=vertex
    set GOOGLE_CLOUD_PROJECT=meu-amor-prod-2026
    set GOOGLE_CLOUD_LOCATION=global
    set GEMINI_MODEL=gemini-3.8-flash
    set TOOL_TIMEOUT_MS=30000
    set CARD_TIMEOUT_MS=90000
    curl -s -m 2 http://localhost:8787/health >nul 2>&1
    if errorlevel 1 start "Prezo AI service (local)" cmd /k "npm --prefix services/prezo-ai run dev"
    echo AI service: LOCAL http://localhost:8787  ^(Vertex AI via your gcloud login^)
) else (
    if "%PREZO_AI_URL%"=="" set PREZO_AI_URL=https://prezo-ai-1093797978925.asia-south1.run.app
    echo AI service: %PREZO_AI_URL%  ^(the app itself runs locally^)
    curl -s -m 20 %PREZO_AI_URL%/health
    echo.
)

start "" cmd /c "timeout /t 12 >nul & start http://localhost:3000/dashboard"
echo.
echo App: http://localhost:3000   First card can take up to a minute.
echo.
call npm run dev
