-- 證交所的損益表給的是「累計」EPS(第 2 季 = 上半年合計)。
-- eps 欄位存換算後的單季 EPS(缺上一季資料時為空),eps_ytd 存財報原始的累計值。
alter table public.eps_quarterly add column if not exists eps_ytd numeric;
