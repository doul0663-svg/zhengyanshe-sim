import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

/** 伺服器端(API route)用的 Supabase 連線,沿用使用者的登入狀態(資料表的權限規則照常生效)。 */
export async function createClient() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: () => {
        /* API route 不需要更新登入 cookie(middleware 已處理) */
      },
    },
  });
}
