function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`缺少環境變數 ${name},請檢查 .env`);
  return v;
}

export const env = {
  supabaseUrl: required('SUPABASE_URL'),
  serviceRoleKey: required('SUPABASE_SERVICE_ROLE_KEY'),
  pollIntervalMs: Number(process.env.QUOTE_POLL_INTERVAL_MS ?? 5000),
  twseMinGapMs: Number(process.env.TWSE_MIN_REQUEST_GAP_MS ?? 3000),
};
