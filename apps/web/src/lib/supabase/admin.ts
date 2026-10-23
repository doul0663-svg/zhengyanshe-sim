import { createClient as createSupabase } from '@supabase/supabase-js';

/**
 * 伺服器端專用的「管理權限」連線(service role),只給 API route 在「已確認登入」之後寫入 AI 佇列用。
 * 這把金鑰絕對不能被 'use client' 的檔案引入,也不能加上 NEXT_PUBLIC_ 前綴,否則會被送到使用者的瀏覽器。
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('伺服器沒有設定 SUPABASE_SERVICE_ROLE_KEY');
  return createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
