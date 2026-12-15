@echo off
setlocal
where node.exe >nul 2>&1
if errorlevel 1 (
    echo Node.js 22 or later is required. Install it, then run this file again.
    pause
    exit /b 1
)
node.exe "%~dp0server.mjs" --open
if errorlevel 1 (
    pause
    exit /b 1
)
