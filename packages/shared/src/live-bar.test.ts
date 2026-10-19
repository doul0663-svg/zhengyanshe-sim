import { describe, expect, it } from 'vitest';
import { buildLiveBar, type LiveQuote } from './live-bar';

const TODAY = '2026-10-19';
// 台北 2026-10-19 11:00 = UTC 03:00
const NOW = '2026-10-19T03:00:00Z';
const q = (over: Partial<LiveQuote> = {}): LiveQuote => ({ price: 2405, open: 2395, high: 2405, low: 2390, volume: 14529, updated_at: NOW, quote_time: '11:00:00', ...over });

describe('buildLiveBar', () => {
  it('用報價組出今天的 K 棒', () => {
    expect(buildLiveBar(q(), '2026-10-16', TODAY)).toEqual({ date: TODAY, open: 2395, high: 2405, low: 2390, close: 2405, volume: 14529 });
  });
  it('高低點一定涵蓋開盤價與現價(來源的高低點有延遲時)', () => {
    const b = buildLiveBar(q({ price: 2410, high: 2405, low: 2400, open: 2395 }), '2026-10-16', TODAY)!;
    expect(b.high).toBe(2410);
    expect(b.low).toBe(2395);
  });
  it('沒有高低點時以開盤與現價為準', () => {
    const b = buildLiveBar(q({ high: null, low: null }), '2026-10-16', TODAY)!;
    expect([b.high, b.low]).toEqual([2405, 2395]);
  });
  it('沒有報價或沒有成交價不畫', () => {
    expect(buildLiveBar(null, '2026-10-16', TODAY)).toBeNull();
    expect(buildLiveBar(undefined, '2026-10-16', TODAY)).toBeNull();
    expect(buildLiveBar(q({ price: null }), '2026-10-16', TODAY)).toBeNull();
    expect(buildLiveBar(q({ price: 0 }), '2026-10-16', TODAY)).toBeNull();
  });
  it('不是今天的報價不畫(昨天收盤最後一筆)', () => {
    expect(buildLiveBar(q({ updated_at: '2026-10-17T08:00:00Z' }), '2026-10-16', TODAY)).toBeNull();
  });
  it('台北時間的「今天」以台北日期為準(UTC 前一天 16:30 已經是台北隔天)', () => {
    expect(buildLiveBar(q({ updated_at: '2026-10-18T16:30:00Z' }), '2026-10-16', TODAY)).not.toBeNull();
  });
  it('今天已經有正式日 K 就不畫', () => {
    expect(buildLiveBar(q(), TODAY, TODAY)).toBeNull();
  });
  it('完全沒有歷史日 K 也能畫', () => {
    expect(buildLiveBar(q(), null, TODAY)).not.toBeNull();
  });
  it('還沒開盤(沒有開盤價也沒有成交量)不畫', () => {
    expect(buildLiveBar(q({ open: null, volume: null }), '2026-10-16', TODAY)).toBeNull();
    expect(buildLiveBar(q({ open: null, volume: 0 }), '2026-10-16', TODAY)).toBeNull();
  });
  it('有成交量但還沒有開盤價時,以現價當開盤', () => {
    const b = buildLiveBar(q({ open: null, high: null, low: null, volume: 50 }), '2026-10-16', TODAY)!;
    expect([b.open, b.high, b.low, b.close]).toEqual([2405, 2405, 2405, 2405]);
  });
  it('收盤後:報價時間早於 13:25(盤中最後一筆舊報價)不當成今天收盤的 K 棒', () => {
    expect(buildLiveBar(q({ quote_time: '12:44:00' }), '2026-10-16', TODAY, true)).toBeNull();
    expect(buildLiveBar(q({ quote_time: null }), '2026-10-16', TODAY, true)).toBeNull();
  });
  it('收盤後:13:25 之後的報價(收盤狀態)可以用', () => {
    expect(buildLiveBar(q({ quote_time: '13:30:00' }), '2026-10-16', TODAY, true)).not.toBeNull();
    expect(buildLiveBar(q({ quote_time: '13:25:00' }), '2026-10-16', TODAY, true)).not.toBeNull();
  });
  it('盤中(afterClose = false)不看報價時間', () => {
    expect(buildLiveBar(q({ quote_time: '09:03:00' }), '2026-10-16', TODAY, false)).not.toBeNull();
  });
});
