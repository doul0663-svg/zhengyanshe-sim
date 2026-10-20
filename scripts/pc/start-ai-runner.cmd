@echo off
rem ZYS AI runner (PC): started hidden at logon; restarts itself if it exits. Log: %TEMP%\zys-ai-runner.log
cd /d "%~dp0..\..\apps\worker"
:loop
call npx tsx --env-file=../../.env src/ai-runner.ts >> "%TEMP%\zys-ai-runner.log" 2>&1
timeout /t 15 /nobreak >nul
goto loop
