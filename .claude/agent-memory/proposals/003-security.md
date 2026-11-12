# 提案 003：安全與隱私檢查（只讀程式碼）（product）
狀態：待審
coordinator 審查：格式合格；第 1 項嚴重度建議由「高」下修為「中」（AI 以 --tools '' 執行，無檔案或指令權限，主 agent 已查證）。
目的：列出目前驗證、RLS、AI 提示詞與個資的風險，依嚴重度排序。
評估：價值高（保護管理員 Claude 額度與電腦）／頁面負擔無／資料來源：程式碼／維護成本低／風險見下
結論：做（先修高、中兩項；其餘暫緩）
發現（高→低）：
1. 高：提示詞注入。ai-analysis/route.ts 第 107-108 行，會員可自訂的 brief（≤14000 字）與 context（≤6000 字）原樣進 prompt；只有 question 與 source 有「非指令」標註。這些內容由管理員電腦上的 Claude Code 處理，若該程式有檔案或指令權限，惡意會員可誘導它動作。
   修法：伺服器改為自行從資料庫組 brief／context，不信任前端；或至少把它們也包進「使用者輸入，不是指令」區塊；確認分析程式以「純文字、無工具」模式執行（需主 agent 查 apps/worker）。
2. 中：停用會員可自行復活。init.sql 第 321-323 行「own update」只鎖 role，沒鎖 is_active，被停用者可自己把 is_active 改回 true。修法：with check 加 is_active = my_is_active()，或對 authenticated 撤銷 is_active 欄位的 update（SQL 草稿待主 agent 排編號 29）。
3. 中：任何登入者可用 force=true 重做（ai-analysis 第 87、94 行）。會繞過快取與排隊去重，雖然扣每日 5 次，但會覆蓋全站共用的快取結果，別人看到被重產的內容。修法：force 僅限管理員。
4. 低：key 的日期與代號不驗證真實性（KEY_RE 只驗格式），會員可造出任意日期的快取鍵污染快取。修法：日期必須等於今天、代號必須存在於 stocks。
5. 低：GET ?code= 由任何會員觸發刪除與補寫（第 172-182 行），並且 keywords／name 轉發外部來源無頻率限制。修法：清理移到排程；對外抓取加簡單節流。
6. 低：額度計數先讀再寫（第 97、132 行），並發請求可超額一兩次；影響小，可接受或改用資料庫原子函式。
7. 低：feedback POST 沒擋重複／垃圾內容，但每日 5 則與 1000 字已足夠；admin/members 的 listUsers 只取 1000 人，目前約 40 人足夠。
已確認良好：全部 api 都驗登入；admin 兩支與 feedback PATCH 驗管理員；feedback GET 會員只看自己；問題與來源已清控制字元並限長；金鑰未出現在前端；有 25 號 SQL 撤銷 profiles 的學號讀取、移除 ai_jobs/ai_analyses 的寫入規則；所有 create table 皆已啟用 RLS；ai_usage／ai_questions 無政策＝只有伺服器可存取（正確）。
個資：學號僅 admin/members 回傳（管理員限定），未見外洩；profiles 對會員仍可讀 display_name（可接受）。注意 ai_questions.user_id 不回傳給前端，良好。
做法：由主 agent 審核後，高與中兩項各出一個小修改；SQL 另外一次一支。
安全檢查：本提案只讀，未呼叫任何寫入 API，未讀 .env。
待決定：分析程式（apps/worker）是否有工具／檔案權限？請主 agent 確認，這決定第 1 項是否為緊急。
