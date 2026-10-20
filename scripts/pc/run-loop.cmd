@echo off
rem usage: run-loop.cmd <script-name> <log-file>
cd /d "%~dp0..\..\apps\worker"
:loop
call npx tsx --env-file=../../.env src\%1.ts >> "%TEMP%\%2" 2>&1
timeout /t 15 /nobreak >nul
goto loop
