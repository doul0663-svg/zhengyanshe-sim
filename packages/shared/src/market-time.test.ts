import { describe, expect, it } from 'vitest';
import { isAfterClose, isMarketHours, isWeekend, taipeiParts } from './market-time';

// 2026-10-19 是週一;台北 UTC+8,所以 09:00 台北 = 01:00 UTC
const at = (iso: string) => taipeiParts(new Date(iso));

describe('taipeiParts', () => {
  it('轉成台北日期與時間', () => {
    const p = at('2026-10-19T01:00:00Z');
    expect(p.date).toBe('2026-10-19');
    expect(p.hour).toBe(9);
    expect(p.minute).toBe(0);
    expect(p.weekday).toBe(1);
  });
  it('UTC 傍晚已是台北隔天凌晨', () => {
    const p = at('2026-10-18T17:00:00Z'); // 台北 10/19 01:00
    expect(p.date).toBe('2026-10-19');
    expect(p.hour).toBe(1);
  });
  it('午夜是 0 時而不是 24 時', () => {
    expect(at('2026-10-18T16:00:00Z').hour).toBe(0);
  });
});

describe('盤中判斷', () => {
  it('08:59 未開盤,09:00 開盤', () => {
    expect(isMarketHours(at('2026-10-19T00:59:00Z'))).toBe(false);
    expect(isMarketHours(at('2026-10-19T01:00:00Z'))).toBe(true);
  });
  it('13:30 仍可撮合,13:31 起收盤', () => {
    expect(isMarketHours(at('2026-10-19T05:30:30Z'))).toBe(true);
    expect(isMarketHours(at('2026-10-19T05:31:00Z'))).toBe(false);
    expect(isAfterClose(at('2026-10-19T05:30:30Z'))).toBe(false);
    expect(isAfterClose(at('2026-10-19T05:31:00Z'))).toBe(true);
  });
  it('週末', () => {
    expect(isWeekend(at('2026-10-18T03:00:00Z'))).toBe(true); // 週日
    expect(isWeekend(at('2026-10-19T03:00:00Z'))).toBe(false);
  });
});

import { inAutoRunWindow } from './market-time';
describe('inAutoRunWindow(手機自動結束的判斷)', () => {
  const at = (iso: string) => taipeiParts(new Date(iso));
  it('平日 08:00–13:44 在時段內(UTC+8)', () => {
    expect(inAutoRunWindow(at('2026-10-19T00:00:00Z'))).toBe(true); // 週一 08:00
    expect(inAutoRunWindow(at('2026-10-19T02:30:00Z'))).toBe(true); // 10:30
    expect(inAutoRunWindow(at('2026-10-19T05:44:00Z'))).toBe(true); // 13:44
  });
  it('13:45 起與 08:00 之前不在時段內', () => {
    expect(inAutoRunWindow(at('2026-10-19T05:45:00Z'))).toBe(false); // 13:45
    expect(inAutoRunWindow(at('2026-10-18T23:59:00Z'))).toBe(false); // 週一 07:59
    expect(inAutoRunWindow(at('2026-10-19T12:00:00Z'))).toBe(false); // 20:00
  });
  it('週末整天都不在時段內', () => {
    expect(inAutoRunWindow(at('2026-10-17T02:30:00Z'))).toBe(false); // 週六 10:30
    expect(inAutoRunWindow(at('2026-10-18T02:30:00Z'))).toBe(false); // 週日 10:30
  });
});
