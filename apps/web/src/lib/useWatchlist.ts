'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase/client';

export interface WatchRow {
  code: string;
  group_name: string | null;
}

/**
 * 自選股:每個使用者自己的清單(資料表 watchlist,只有本人讀得到),可以分成自己取名的分類(watchlist_groups)。
 * codes 為 null 代表還在載入。分類資料表讀不到時(例如還沒建立)只是沒有分類功能,自選股本身照常運作。
 */
export function useWatchlist() {
  const [rows, setRows] = useState<WatchRow[] | null>(null);
  const [groups, setGroups] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  // 連續加入多檔時會連續重新讀取;只採用「最後一次」的結果,避免較早發出的讀取晚回來蓋掉新的清單
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++seq.current;
    const full = await supabase.from('watchlist').select('code, group_name').order('created_at');
    if (mine !== seq.current) return;
    if (full.error) {
      // 還沒有 group_name 欄位時退回只讀代號
      const basic = await supabase.from('watchlist').select('code').order('created_at');
      if (mine !== seq.current) return;
      if (basic.error) {
        setError(basic.error.message);
        setRows([]);
        return;
      }
      setRows((basic.data ?? []).map((r) => ({ code: r.code as string, group_name: null })));
    } else {
      setRows((full.data ?? []).map((r) => ({ code: r.code as string, group_name: (r.group_name as string | null) ?? null })));
    }
    setError(null);
    const g = await supabase.from('watchlist_groups').select('name').order('created_at');
    if (mine !== seq.current) return;
    setGroups(g.error ? [] : (g.data ?? []).map((r) => r.name as string));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const codes = rows ? rows.map((r) => r.code) : null;

  const toggle = useCallback(
    async (code: string) => {
      if (rows?.some((r) => r.code === code)) {
        await supabase.from('watchlist').delete().eq('code', code);
      } else {
        const { data: u } = await supabase.auth.getUser();
        if (u.user) await supabase.from('watchlist').insert({ user_id: u.user.id, code });
      }
      await reload();
    },
    [rows, reload],
  );

  /** 直接加入一檔並指定分類(已經在清單裡就不動) */
  const add = useCallback(
    async (code: string, group: string | null) => {
      if (rows?.some((r) => r.code === code)) return;
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const payload: Record<string, unknown> = { user_id: u.user.id, code };
      if (group) payload.group_name = group;
      const { error: err } = await supabase.from('watchlist').insert(payload);
      if (err) setError(err.message);
      await reload();
    },
    [rows, reload],
  );

  const setGroup = useCallback(
    async (code: string, group: string | null) => {
      setRows((cur) => cur?.map((r) => (r.code === code ? { ...r, group_name: group } : r)) ?? cur);
      const { error: err } = await supabase.from('watchlist').update({ group_name: group }).eq('code', code);
      if (err) {
        setError(err.message);
        await reload();
      }
    },
    [reload],
  );

  const addGroup = useCallback(
    async (name: string) => {
      const n = name.trim().slice(0, 30);
      if (!n || groups.includes(n)) return;
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { error: err } = await supabase.from('watchlist_groups').insert({ user_id: u.user.id, name: n });
      if (err) setError(err.message);
      await reload();
    },
    [groups, reload],
  );

  const renameGroup = useCallback(
    async (oldName: string, newName: string) => {
      const n = newName.trim().slice(0, 30);
      if (!n || n === oldName || groups.includes(n)) return;
      await supabase.from('watchlist_groups').update({ name: n }).eq('name', oldName);
      await supabase.from('watchlist').update({ group_name: n }).eq('group_name', oldName);
      await reload();
    },
    [groups, reload],
  );

  const removeGroup = useCallback(
    async (name: string) => {
      await supabase.from('watchlist').update({ group_name: null }).eq('group_name', name);
      await supabase.from('watchlist_groups').delete().eq('name', name);
      await reload();
    },
    [reload],
  );

  return { codes, rows, groups, error, toggle, add, reload, setGroup, addGroup, renameGroup, removeGroup };
}
