@echo off
rem ZYS PC helpers: AI runner + after-close scheduler (backup for GitHub schedule). Runs HIDDEN (no window to close by accident).
rem Started at logon by the Startup shortcut; double-click this file to start them manually. Use stop-ai-runner.cmd to stop.
rem Logs: %TEMP%\zys-ai-runner.log and %TEMP%\zys-scheduler.log
powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0start-hidden.ps1"
