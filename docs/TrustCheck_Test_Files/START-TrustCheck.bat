@echo off
title HAY PDF - PDF Trust Check (local)
cd /d "D:\QA\hay-pdf (3)"
set PORT=3100
set DISABLE_HMR=true
echo.
echo   ============================================================
echo      HAY PDF  -  PDF Trust Check  (local test server)
echo   ============================================================
echo.
echo   Starting the server...
echo   Your browser will open automatically in ~18 seconds at:
echo.
echo      http://localhost:3100/?page=trust-check
echo.
echo   Keep this window OPEN while you test.
echo   Press Ctrl+C to stop the server.
echo.
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 18; Start-Process 'http://localhost:3100/?page=trust-check'"
npx tsx server.qa.ts
echo.
echo   Server stopped.
pause