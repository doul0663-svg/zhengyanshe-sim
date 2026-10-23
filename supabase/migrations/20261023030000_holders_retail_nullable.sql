-- 24 集保大戶散戶:散戶比例改為可以空白(補進來的歷史週別只有大戶比例,沒有散戶比例)
alter table public.holders_weekly alter column retail drop not null;
