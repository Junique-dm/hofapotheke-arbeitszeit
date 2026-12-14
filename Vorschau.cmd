@echo off
where node >nul 2>nul
if errorlevel 1 (
  echo Fuer die lokale Vorschau wird Node.js benoetigt.
  pause
  exit /b 1
)
node "%~dp0tools\vorschau.mjs" --open
if errorlevel 1 pause
