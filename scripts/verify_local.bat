@echo off
setlocal
echo ===================================================
echo   Prezo - Local Code Quality and Test Verification
echo ===================================================
echo.

cd /d "%~dp0.."

echo 1. Running App TypeScript check
call npm run typecheck
if %errorlevel% neq 0 (
    echo [ERROR] App TypeScript check failed.
    exit /b %errorlevel%
)
echo [PASS] App TypeScript check passed!
echo.

echo 2. Running AI Service TypeScript check
call npm --prefix services/prezo-ai run typecheck
if %errorlevel% neq 0 (
    echo [ERROR] AI Service TypeScript check failed.
    exit /b %errorlevel%
)
echo [PASS] AI Service TypeScript check passed!
echo.

echo 3. Running AI Service Test Suite (44 tests)
call npm --prefix services/prezo-ai test
if %errorlevel% neq 0 (
    echo [ERROR] AI Service tests failed.
    exit /b %errorlevel%
)
echo [PASS] AI Service tests passed!
echo.

echo 4. Running App Test Suite (266 tests)
call npm test
if %errorlevel% neq 0 (
    echo [ERROR] App tests failed.
    exit /b %errorlevel%
)
echo [PASS] All app tests passed!
echo.
echo ===================================================
echo   Verification Completed Successfully!
echo ===================================================
pause
