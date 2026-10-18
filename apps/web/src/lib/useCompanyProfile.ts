'use client';

import { useCallback, useEffect, useState } from 'react';
import type { CompanyProfile } from '@zys/shared';
import { supabase } from './supabase/client';

export interface ProfileRecord extends CompanyProfile {
  status: 'draft' | 'approved';
  reviewed_at: string | null;
}

/**
 * 載入公司概況。社員只讀得到已核准的內容;幹部讀得到草稿。
 * 資料表不存在或尚無資料時回傳 profile = null,畫面顯示「尚未提供」,不會出錯。
 */
export function useCompanyProfile(code: string) {
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    const [p, me] = await Promise.all([
      supabase.from('company_profiles').select('*').eq('code', code).maybeSingle(),
      auth.user ? supabase.from('profiles').select('role').eq('id', auth.user.id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    setIsAdmin(me.data?.role === 'admin');
    setProfile(p.error ? null : ((p.data as ProfileRecord | null) ?? null));
    setLoading(false);
  }, [code]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  /** 幹部核准或退回草稿 */
  async function review(approve: boolean) {
    setError(null);
    const { error } = await supabase.rpc('review_company_profile', { p_code: code, p_approve: approve });
    if (error) {
      setError(error.message);
      return;
    }
    await load();
  }

  return { profile, isAdmin, loading, error, review };
}
