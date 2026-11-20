@echo off
setlocal
echo ===================================================
echo   Prezo Field Intelligence - Starting Local Server
echo ===================================================
echo.

cd /d "%~dp0.."

echo Starting Prezo AI Service on http://localhost:8787
start "Prezo AI Agent Service" cmd /c "npm --prefix services/prezo-ai run dev"

echo Starting Prezo development server on http://localhost:3000
echo.

start "" http://localhost:3000

call npm run dev
