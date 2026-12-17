@echo off
title Hearthship
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Hearthship needs Node.js. Get the LTS version from https://nodejs.org, install it, then double-click this again.
  pause
  exit /b 1
)
node launch.mjs %*
pause
