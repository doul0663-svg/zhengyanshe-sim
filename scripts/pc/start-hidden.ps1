# Starts the AI runner and the after-close scheduler with NO visible window, so they cannot be closed by accident.
# Safe to run repeatedly: it skips whatever is already running. Logs: %TEMP%\zys-ai-runner.log and %TEMP%\zys-scheduler.log
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$loop = Join-Path $here 'run-loop.cmd'
foreach ($job in @(@('ai-runner', 'zys-ai-runner.log'), @('pc-scheduler', 'zys-scheduler.log'))) {
  $name = $job[0]
  $running = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'run-loop\.cmd' -and $_.CommandLine -match [regex]::Escape($name) }
  if (-not $running) {
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "`"$loop`" $name $($job[1])" -WindowStyle Hidden
  }
}
