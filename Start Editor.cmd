@echo off
setlocal
cd /d "%~dp0"

rem A tiny local server gives the editor a stable origin, which is what makes
rem IndexedDB reliable in every browser. Close the minimised server window
rem when you are finished to stop it.

set "PORT=8791"
set "PY="
where python >nul 2>nul && set "PY=python"
if not defined PY where py >nul 2>nul && set "PY=py"

if not defined PY (
  echo Python was not found on this computer.
  echo Opening the page directly instead - the editor still works,
  echo but some browsers limit local storage for file:// pages.
  start "" "index.html"
  exit /b 0
)

start "Personal Info Editor - local server" /min %PY% -m http.server %PORT% --bind 127.0.0.1
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:%PORT%/"
exit /b 0
