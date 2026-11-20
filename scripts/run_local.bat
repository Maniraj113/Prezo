@echo off
setlocal
echo ===================================================
echo   Prezo - Starting local servers
echo ===================================================
echo.

cd /d "%~dp0.."

rem --- Real content only: the app uses the live AI service on Cloud Run (Gemini + Google Search on Vertex AI).
rem     To use your own service instead, set PREZO_AI_URL in .env.local.
echo AI service: see PREZO_AI_URL in .env.local (live Cloud Run service by default)

rem --- Open the browser on the Prezo cards after the app has had time to start
start "" cmd /c "timeout /t 12 >nul & start http://localhost:3000/prezo"

echo.
echo Starting the app on http://localhost:3000   (Prezo cards: http://localhost:3000/prezo)
echo Close this window to stop the app. Close the "Prezo AI Agent Service" window to stop the AI service.
echo.
call npm run dev
