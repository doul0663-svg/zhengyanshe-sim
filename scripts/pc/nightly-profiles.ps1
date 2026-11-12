# 每晚自動整理 2 檔公司概述草稿(存到 apps/worker/data/profiles-pending,不會自動上線)。
# 由 Windows 工作排程器在每天 02:30 啟動;也可以手動執行。記錄檔:%TEMP%\zys-nightly-profiles.log
# 使用者 2026-10-23 在對話中明確授權此排程。權限僅限讀寫檔案與執行 node,不能執行其他指令。
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$log = Join-Path $env:TEMP 'zys-nightly-profiles.log'
$prompt = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'nightly-profiles-prompt.md')
Set-Location $root
"=== $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') 開始 ===" | Add-Content -Encoding UTF8 $log
$prompt | & claude -p --model sonnet --permission-mode acceptEdits --allowedTools 'Read' 'Write' 'Edit' 'Glob' 'Grep' 'Bash(node:*)' 2>&1 | Add-Content -Encoding UTF8 $log
"=== $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') 結束 ===" | Add-Content -Encoding UTF8 $log
