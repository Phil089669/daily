@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules" (
  echo Abhaengigkeiten werden installiert...
  call npm install
  if errorlevel 1 goto :error
)

echo Tagesklar wird gebaut...
call npm run build
if errorlevel 1 goto :error

start "Tagesklar" /D "%~dp0" cmd /k node server/index.mjs
"%SystemRoot%\System32\timeout.exe" /t 2 /nobreak >nul
start "" "http://localhost:4173/"
echo.
echo Tagesklar laeuft auf http://localhost:4173/ (App und lokaler Server).
echo Der lokale Server holt Kalender- und WebUntis-Daten und speichert die
echo Zugangsdaten nur auf diesem PC unter server\.data\.
echo Zum Beenden das Fenster "Tagesklar" schliessen.
exit /b 0

:error
echo.
echo Start fehlgeschlagen. Bitte die Meldung oben pruefen.
pause
exit /b 1
