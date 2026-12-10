import { describe, expect, it } from 'vitest';
import { afterCloseDate, isRealFinal, previousDate, recordCoversDate, tagJobMessage } from './job-date';

describe('isRealFinal(是否真的是最後一次機會)', () => {
  it('前一晚的排程延遲到隔天下午:今天資料還沒公布,不算', () => {
    expect(isRealFinal('2026-12-01', { date: '2026-12-01', minutesOfDay: 13 * 60 + 38 })).toBe(false);
  });
  it('當天傍晚以後、或延遲到隔天凌晨處理前一天:算', () => {
    expect(isRealFinal('2026-12-01', { date: '2026-12-01', minutesOfDay: 17 * 60 + 40 })).toBe(true);
    expect(isRealFinal('2026-12-01', { date: '2026-12-02', minutesOfDay: 20 })).toBe(true);
  });
});

describe('previousDate', () => {
  it('跨月、跨年', () => {
    expect(previousDate('2026-10-19')).toBe('2026-10-18');
    expect(previousDate('2026-11-01')).toBe('2026-10-31');
    expect(previousDate('2027-01-01')).toBe('2026-12-31');
    expect(previousDate('2028-03-01')).toBe('2028-02-29'); // 閏年
  });
});

describe('afterCloseDate(收盤後工作處理哪一天)', () => {
  it('白天與晚上處理當天', () => {
    expect(afterCloseDate({ date: '2026-10-19', minutesOfDay: 14 * 60 })).toBe('2026-10-19');
    expect(afterCloseDate({ date: '2026-10-19', minutesOfDay: 23 * 60 + 59 })).toBe('2026-10-19');
    expect(afterCloseDate({ date: '2026-10-19', minutesOfDay: 13 * 60 + 30 })).toBe('2026-10-19');
  });
  it('延遲到隔天早上(13:30 前)處理前一天', () => {
    expect(afterCloseDate({ date: '2026-10-20', minutesOfDay: 35 })).toBe('2026-10-19'); // 週二 00:35 → 週一
    expect(afterCloseDate({ date: '2026-10-20', minutesOfDay: 5 * 60 + 59 })).toBe('2026-10-19');
    expect(afterCloseDate({ date: '2026-10-20', minutesOfDay: 6 * 60 + 49 })).toBe('2026-10-19'); // 11/12 06:49 的誤報就是這種情形
    expect(afterCloseDate({ date: '2026-10-20', minutesOfDay: 13 * 60 + 29 })).toBe('2026-10-19');
    expect(afterCloseDate({ date: '2026-10-17', minutesOfDay: 35 })).toBe('2026-10-16'); // 週六 00:35 → 週五
  });
});

describe('recordCoversDate(這天是否已經做過)', () => {
  const rec = (message: string | null, finishedAt: string) => ({ message, finishedAt });
  it('有標記:以標記為準,不管執行時間', () => {
    // 週二凌晨 00:35(台北)做的週一資料
    const r = rec(tagJobMessage('2026-10-19', '1090 檔'), '2026-10-19T16:35:00Z');
    expect(recordCoversDate(r, '2026-10-19')).toBe(true);
    expect(recordCoversDate(r, '2026-10-20')).toBe(false); // 不會讓週二的工作被誤判成已做過
  });
  it('沒有標記(舊格式):看紀錄時間落在該日的台北時間範圍', () => {
    const r = rec('56 檔', '2026-10-19T09:00:00Z'); // 台北 10/19 17:00
    expect(recordCoversDate(r, '2026-10-19')).toBe(true);
    expect(recordCoversDate(r, '2026-10-20')).toBe(false);
    expect(recordCoversDate(r, '2026-10-18')).toBe(false);
  });
  it('台北日期的邊界(UTC 前一天 16:00 = 台北當天 00:00)', () => {
    expect(recordCoversDate(rec('x', '2026-10-18T16:00:00Z'), '2026-10-19')).toBe(true);
    expect(recordCoversDate(rec('x', '2026-10-18T15:59:00Z'), '2026-10-19')).toBe(false);
    expect(recordCoversDate(rec('x', '2026-10-19T15:59:00Z'), '2026-10-19')).toBe(true);
    expect(recordCoversDate(rec('x', '2026-10-19T16:00:00Z'), '2026-10-19')).toBe(false);
  });
  it('needle:訊息要包含指定文字才算完成', () => {
    const r = rec(tagJobMessage('2026-10-19', '1087 檔,法人待補'), '2026-10-19T08:00:00Z');
    expect(recordCoversDate(r, '2026-10-19', '法人已含')).toBe(false);
    const ok = rec(tagJobMessage('2026-10-19', '1087 檔,法人已含'), '2026-10-19T10:00:00Z');
    expect(recordCoversDate(ok, '2026-10-19', '法人已含')).toBe(true);
  });
  it('訊息為 null 也不會出錯', () => {
    expect(recordCoversDate(rec(null, '2026-10-19T08:00:00Z'), '2026-10-19')).toBe(true);
    expect(recordCoversDate(rec(null, '2026-10-19T08:00:00Z'), '2026-10-19', 'x')).toBe(false);
  });
});
