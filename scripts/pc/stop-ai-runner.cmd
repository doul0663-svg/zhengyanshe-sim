@echo off
rem Stops the AI runner and the scheduler (they run hidden). Start them again with start-ai-runner.cmd.
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'run-loop\.cmd|src\\ai-runner\.ts|src\\pc-scheduler\.ts' -and $_.ProcessId -ne $PID } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
echo Stopped.
pause
