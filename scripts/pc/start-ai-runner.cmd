@echo off
rem ZYS PC helpers: AI runner + after-close scheduler (backup for GitHub schedule). Started hidden at logon; each restarts itself if it exits.
rem Logs: %TEMP%\zys-ai-runner.log and %TEMP%\zys-scheduler.log
start "" /min cmd /c ""%~dp0run-loop.cmd" ai-runner zys-ai-runner.log"
start "" /min cmd /c ""%~dp0run-loop.cmd" pc-scheduler zys-scheduler.log"
