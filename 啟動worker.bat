@echo off
chcp 65001 >nul
title 證研社 Worker(請保持這個視窗開著)
cd /d "%~dp0apps\worker"
echo 證研社 Worker 啟動中... 關閉這個視窗就會停止自動更新。
call npm start
echo.
echo Worker 已停止。按任意鍵關閉。
pause >nul
