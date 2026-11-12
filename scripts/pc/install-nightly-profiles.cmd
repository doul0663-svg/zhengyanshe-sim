@echo off
rem Double-click to enable the nightly company-profile drafting (every day 02:30, 2 companies, drafts only).
rem To remove: schtasks /Delete /TN ZYS-nightly-profiles /F
schtasks /Create /TN "ZYS-nightly-profiles" /SC DAILY /ST 02:30 /F /TR "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \"%~dp0nightly-profiles.ps1\""
echo.
schtasks /Query /TN "ZYS-nightly-profiles"
pause
