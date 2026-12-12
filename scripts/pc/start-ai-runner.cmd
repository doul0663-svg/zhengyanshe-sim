@echo off
rem ZYS PC helper: after-close data-sync scheduler (backup for GitHub schedule). Runs HIDDEN (no window to close by accident).
rem Started at logon by the Startup shortcut; double-click this file to start it manually. Use stop-ai-runner.cmd to stop.
rem Log: %TEMP%\zys-scheduler.log
powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0start-hidden.ps1"
