@echo off
setlocal
where node.exe >nul 2>&1
if errorlevel 1 (
    echo Install Node.js with built-in SQLite support, then run this file again.
    pause
    exit /b 1
)
node.exe -e "require('node:sqlite')" 2>nul
if errorlevel 1 (
    echo Please install Node.js 24 or later.
    pause
    exit /b 1
)
node.exe "%~dp0server.mjs" --open
if errorlevel 1 (
    pause
    exit /b 1
)
