-- 【編號 25】資安加強
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 25 資安加強:AI 分析資料表改成只有伺服器能寫入(會員只能讀);學號不再開放給其他會員讀取
-- 一、AI 分析結果與工作佇列:拿掉「所有登入者都能新增與修改」的規則,避免會員偽造分析內容或塞入任意指令。
--     網站的 API 與分析程式都是用伺服器端的管理權限寫入,不受這個影響。
drop policy if exists ai_analyses_insert on public.ai_analyses;
drop policy if exists ai_analyses_update on public.ai_analyses;
drop policy if exists ai_jobs_insert on public.ai_jobs;
drop policy if exists ai_jobs_update on public.ai_jobs;
-- 二、個人資料表 profiles:學號只有伺服器端能讀,會員(包含本人)的網頁讀不到(網站畫面本來就沒有用到學號)。
revoke select on public.profiles from authenticated, anon;
grant select (id, display_name, role, is_active, created_at) on public.profiles to authenticated;
