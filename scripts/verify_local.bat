@echo off
setlocal
echo ===================================================
echo   Prezo - Local Code Quality and Test Verification
echo ===================================================
echo.

cd /d "%~dp0.."

echo 1. Running TypeScript check
call npm run typecheck
if %errorlevel% neq 0 (
    echo [ERROR] TypeScript check failed.
    exit /b %errorlevel%
)
echo [PASS] TypeScript check passed!
echo.

echo 2. Running Test Suite
call npm test
if %errorlevel% neq 0 (
    echo [ERROR] Tests failed.
    exit /b %errorlevel%
)
echo [PASS] All tests passed!
echo.
echo ===================================================
echo   Verification Completed Successfully!
echo ===================================================
pause
