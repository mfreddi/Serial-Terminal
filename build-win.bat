
@echo off
setlocal
cd /d "%~dp0"

echo [1/3] Installing dependencies...
call npm ci
if errorlevel 1 goto error

echo [2/3] Running checks...
call npm run lint
if errorlevel 1 goto error

call npm test
if errorlevel 1 goto error

echo [3/3] Building Windows application...
call npm run build:win
if errorlevel 1 goto error

echo.
echo Build completed successfully.
echo Installer is available in the dist directory.
exit /b 0

:error
echo.
echo Build failed.
exit /b 1
