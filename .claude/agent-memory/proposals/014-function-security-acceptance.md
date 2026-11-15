# 提案 014：近期功能與安全驗收（product）
狀態：待審　日期：11/15　只讀程式與 SQL，未連線資料庫、未實測寄信（後台設定無法從程式驗證）
目的：對忘記密碼、自選股、管理員狀態、new-listings、容量、金鑰逐項判定。

## 1 忘記密碼：可接受
- 不洩漏帳號：前端不論有無註冊都顯示同一句，OK（Supabase 本身也回成功）。
- 風險 A：有人可替別人的信箱狂按，造成騷擾信並耗盡內建寄信額度（免費內建寄信每小時很少）。建議：Supabase 設自訂 SMTP、調高額度、開啟驗證碼 CAPTCHA（可選）。
- 風險 B：Supabase「Redirect URLs」須含 /login/reset，否則連結會跳回 Site URL；未驗證，請使用者實測一次（用 @example.com 外的自己信箱）。
- 已登入者進重設頁：middleware 允許，頁面只要有 session 就顯示表單，可不輸入舊密碼改密碼；需已登入，風險低（共用電腦才有事）。可接受。
- 重設後：其他裝置的舊 session 不會被登出。建議成功後呼叫 signOut({scope:'others'})。
- 密碼最少 6 字偏弱，建議 Supabase 設 8 字以上＋前端同步。

## 2 自選股：可接受
- RLS：watchlist／watchlist_groups 的 select／insert／update／delete 皆 user_id = auth.uid()，只能存取本人，OK。
- 一次貼多代號：只接受「全部為有效代號」，上限＝全站股票數（約 2000），逐檔 insert＋reload，等於 N×3 次請求，只傷自己的連線；不影響他人。
- 缺口：watchlist.group_name 無長度限制、分類數無上限（前端截 30 字，直接打 API 可繞過）。40 位邀請制，風險低。建議（低優先）加 check(char_length(group_name)<=30) 與每人 300 檔上限觸發器，SQL 草稿待編號。

## 3 AdminHealthDot／系統狀態：滿意
- 小點只在 Header isAdmin 時渲染；狀態頁自己再檢查 role='admin'；job_runs 的 RLS 為 is_admin() 才可 select，資料層也擋住。
- 小缺口：daily_bars 對全體登入者可讀（本就是公開行情，OK）。

## 4 new-listings：可接受
- 保險：清單過短（上市<800、上櫃<500）丟錯；一次>30 檔不處理；只收 4 碼；先 is_active=false，補資料成功才啟用；已收錄不動。
- 失敗行為：單檔失敗保持未啟用、整個工作標失敗（job_runs 會在狀態頁與健康點亮黃）；下次重跑會再試。OK。
- 與官方優先一致：名單來自證交所 OpenAPI 與櫃買，產業也用官方代碼。
- 小風險：未啟用的殘留列若一直失敗，每晚重試並對來源重複請求；建議失敗 3 次後只報警不重試。公司概述／持股仍要等人工，不應自動產生（合規則）。

## 5 資料庫容量：不滿意（最大單點風險）
- 好消息：retention.ts 已存在：擴充層日 K／指標／籌碼／估值只留 400 天、核心 3 年、訊號與 job_runs 90 天。但無人看得見大小，且「近 400 MB」的估算若含索引，則 400 天仍會隨新股增加。
- 建議（低成本，由主 agent 審）：①狀態頁加「資料庫 MB／500」唯讀函式，85% 轉黃；②擴充層改 250 天（約降 35%）；③核心股 1100 天改 750 天；④每月對大表 VACUUM（Supabase 自動，刪除後空間多半不還給磁碟，需看 pg_total_relation_size）；⑤實在不夠再升級 Pro（費用由使用者決定）。

## 6 金鑰：滿意
- git ls-files 無 .env；git log 沒有曾提交過 .env；git grep 找常見金鑰樣式（JWT、sb_secret_、sk-ant-、AIza、ghp_）在已追蹤檔案零命中；.gitignore 含 .env*。本機 .env／.env.local 存在但未進倉庫。
- 提醒：倉庫是私有，仍建議對 Supabase service role 金鑰定期更換；GitHub Secrets 勿印在 log。

## 總結
滿意：3、6。可接受：1、2、4。不滿意：5。
待決定：擴充層保留天數（250／400）；是否設自訂 SMTP；密碼長度提高到 8。
