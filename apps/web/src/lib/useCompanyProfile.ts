'use client';

import { useCallback, useEffect, useState } from 'react';
import type { CompanyBasic, CompanyProfileRow, CompanySubsidiary } from '@zys/shared';
import { supabase } from './supabase/client';

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/**
 * 載入公司簡介(官方資料來源版):基本資料(company_basic)、子公司(company_subsidiaries,取最新年度)、
 * 敘述內容(company_profile)。資料表不存在或沒資料時對應欄位是 null / 空陣列,畫面會顯示「尚未建立」,不會出錯。
 * request():使用者按「申請建立」,呼叫資料庫函式 request_profile(重複申請只加次數)。
 */
export function useCompanyProfile(code: string) {
  const [basic, setBasic] = useState<CompanyBasic | null>(null);
  const [profile, setProfile] = useState<CompanyProfileRow | null>(null);
  const [subs, setSubs] = useState<CompanySubsidiary[]>([]);
  const [loading, setLoading] = useState(true);
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setRequested(false);
    (async () => {
      const [b, p, s] = await Promise.all([
        supabase.from('company_basic').select('*').eq('stock_id', code).maybeSingle(),
        supabase.from('company_profile').select('*').eq('stock_id', code).maybeSingle(),
        supabase.from('company_subsidiaries').select('*').eq('parent_id', code).order('source_year', { ascending: false }).order('stake', { ascending: false, nullsFirst: false }),
      ]);
      if (!alive) return;
      setBasic(b.error ? null : ((b.data as CompanyBasic | null) ? ({ ...(b.data as CompanyBasic), capital: num((b.data as CompanyBasic).capital) } as CompanyBasic) : null));
      setProfile(p.error ? null : ((p.data as CompanyProfileRow | null) ?? null));
      const rows = ((s.error ? [] : s.data) ?? []) as (CompanySubsidiary & { parent_id?: string })[];
      const latest = rows[0]?.source_year;
      setSubs(rows.filter((r) => r.source_year === latest).map((r) => ({ ...r, stake: num(r.stake) })));
      setLoading(false);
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

  return { basic, profile, subs, loading, requested, error, request };
}
