-- 【編號 27】AI 問答加上資訊來源
-- (這一段 SQL 的用途與執行狀態見 supabase/SQL索引.md)
-- 27 AI 問答加上「資訊來源」:提問的人可以註明他提供的消息或看法是從哪裡來的
alter table public.ai_questions add column if not exists source text;
