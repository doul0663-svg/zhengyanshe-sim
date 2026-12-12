@echo off
rem Stops the after-close scheduler (runs hidden). Start it again with start-ai-runner.cmd.
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'run-loop\.cmd|src\\pc-scheduler\.ts' -and $_.ProcessId -ne $PID } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
echo Stopped.
pause
