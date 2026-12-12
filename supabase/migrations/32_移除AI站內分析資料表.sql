-- 2026 12/12:站內 AI 分析功能移除(只留「複製提示詞」,網站不再呼叫 AI)。
-- 以下四張表已無任何程式使用,連同其 RLS 政策一起刪除(cascade)。
-- 對應舊的 migration:14(ai_analyses)、15(ai_jobs、ai_usage)、26/27(ai_questions)。

drop table if exists public.ai_questions cascade;
drop table if exists public.ai_jobs cascade;
drop table if exists public.ai_analyses cascade;
drop table if exists public.ai_usage cascade;
