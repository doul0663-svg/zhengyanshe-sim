'use client';

import { useCallback, useEffect, useState } from 'react';
import type { CompanyBasic, CompanyProfileRow, CompanySubsidiary } from '@zys/shared';
import { supabase } from './supabase/client';
import { cachedFrom } from './supabase/cached';

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** 持有本公司的上市櫃公司(反向查詢:別家公司財報的被投資公司表裡有本公司) */
export interface ParentHolder {
  parent_id: string;
  name: string;
  stake: number | null;
  relation: string | null;
  source_year: number;
}

export interface MarketInfo {
  code: string;
  name: string;
  close: number | null;
  /** 較前一個交易日的漲跌幅(%) */
  pct: number | null;
  /** 市值(億元)= 收盤價 × 已發行普通股數 */
  cap: number | null;
}

/** 一批公司的最新收盤、漲跌幅與市值(用最近兩個交易日的日 K 與已發行股數算) */
async function loadMarket(companies: { stock_id: string; short_name: string; issued_shares: number | null }[]): Promise<Map<string, MarketInfo>> {
  const out = new Map<string, MarketInfo>();
  if (companies.length === 0) return out;
  const { data: d } = await cachedFrom('daily_bars').select('date').eq('code', '2330').order('date', { ascending: false }).limit(2);
  const dates = (d ?? []).map((r) => r.date as string);
  if (dates.length === 0) return out;
  const closes = new Map<string, Map<string, number>>();
  for (let i = 0; i < companies.length; i += 150) {
    const ids = companies.slice(i, i + 150).map((c) => c.stock_id);
    const { data } = await cachedFrom('daily_bars').select('code, date, close').in('code', ids).in('date', dates);
    for (const r of data ?? []) {
      const m = closes.get(r.code as string) ?? new Map<string, number>();
      m.set(r.date as string, Number(r.close));
      closes.set(r.code as string, m);
    }
  }
  for (const c of companies) {
    const m = closes.get(c.stock_id);
    const close = m?.get(dates[0]!) ?? null;
    const prev = dates[1] ? (m?.get(dates[1]) ?? null) : null;
    out.set(c.stock_id, {
      code: c.stock_id,
      name: c.short_name,
      close,
      pct: close !== null && prev ? (close / prev - 1) * 100 : null,
      cap: close !== null && c.issued_shares ? (close * c.issued_shares) / 1e8 : null,
    });
  }
  return out;
}

/**
 * 載入公司簡介:基本資料(company_basic)、子公司(company_subsidiaries,取最新年度)、敘述內容(company_profile),
 * 以及市場資訊(股價、漲跌幅、市值)。
 * 資料表不存在或沒資料時對應欄位是 null / 空陣列,畫面會顯示「尚未建立」,不會出錯。
 * request():使用者按「申請建立」,呼叫資料庫函式 request_profile(重複申請只加次數)。
 */
export function useCompanyProfile(code: string) {
  const [basic, setBasic] = useState<CompanyBasic | null>(null);
  const [profile, setProfile] = useState<CompanyProfileRow | null>(null);
  const [subs, setSubs] = useState<CompanySubsidiary[]>([]);
  const [parents, setParents] = useState<ParentHolder[]>([]);
  const [market, setMarket] = useState<Map<string, MarketInfo>>(new Map());
  const [loading, setLoading] = useState(true);
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setRequested(false);
    setMarket(new Map());
    setParents([]);
    (async () => {
      const [b, p, s] = await Promise.all([
        cachedFrom('company_basic').select('*').eq('stock_id', code).maybeSingle(),
        cachedFrom('company_profile').select('*').eq('stock_id', code).maybeSingle(),
        cachedFrom('company_subsidiaries').select('*').eq('parent_id', code).order('source_year', { ascending: false }).order('stake', { ascending: false, nullsFirst: false }),
      ]);
      if (!alive) return;
      const basicRow = b.error || !b.data ? null : ({ ...(b.data as CompanyBasic), capital: num((b.data as CompanyBasic).capital), issued_shares: num((b.data as CompanyBasic).issued_shares) } as CompanyBasic);
      setBasic(basicRow);
      setProfile(p.error ? null : ((p.data as CompanyProfileRow | null) ?? null));
      const rows = ((s.error ? [] : s.data) ?? []) as CompanySubsidiary[];
      const latest = rows[0]?.source_year;
      const subRows = rows.filter((r) => r.source_year === latest).map((r) => ({ ...r, stake: num(r.stake) }));
      setSubs(subRows);
      setLoading(false);

      // 反向查詢:哪些上市櫃公司的財報列出本公司為子公司或轉投資(每家母公司只取最新年度)
      try {
        const { data: up } = await cachedFrom('company_subsidiaries').select('parent_id, stake, relation, source_year').eq('sub_stock_id', code).order('source_year', { ascending: false });
        const seen = new Set<string>();
        const ups = ((up ?? []) as { parent_id: string; stake: unknown; relation: string | null; source_year: number }[]).filter((r) => (seen.has(r.parent_id) ? false : (seen.add(r.parent_id), true)));
        if (ups.length > 0) {
          const { data: pn } = await cachedFrom('company_basic').select('stock_id, short_name').in('stock_id', ups.map((r) => r.parent_id));
          const names = new Map((pn ?? []).map((r) => [r.stock_id as string, r.short_name as string]));
          if (alive) setParents(ups.map((r) => ({ parent_id: r.parent_id, name: names.get(r.parent_id) ?? r.parent_id, stake: num(r.stake), relation: r.relation, source_year: r.source_year })).sort((a, b) => (b.stake ?? -1) - (a.stake ?? -1)));
        }
      } catch {
        /* 反向查詢失敗就不顯示 */
      }

      // 市場資訊:本公司與列出的上市櫃子公司/轉投資(失敗不影響其他內容)
      try {
        const need = [code, ...subRows.map((r) => r.sub_stock_id).filter((c): c is string => !!c)];
        const { data: named } = await cachedFrom('company_basic').select('stock_id, short_name, issued_shares').in('stock_id', need);
        const all = await loadMarket((named ?? []).map((r) => ({ stock_id: r.stock_id as string, short_name: r.short_name as string, issued_shares: num(r.issued_shares) })));
        if (!alive) return;
        setMarket(all);
      } catch {
        /* 市場資訊讀不到就不顯示 */
      }
    })();
    return () => {
      alive = false;
    };
  }, [code]);

  const request = useCallback(async () => {
    setError(null);
    const { error: err } = await supabase.rpc('request_profile', { p_stock_id: code });
    if (err) {
      setError(err.message);
      return;
    }
    setRequested(true);
  }, [code]);

  return { basic, profile, subs, parents, market, loading, requested, error, request };
}
