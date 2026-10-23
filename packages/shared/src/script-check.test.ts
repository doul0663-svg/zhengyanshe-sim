import { describe, expect, it } from 'vitest';
import { looksSimplified } from './script-check';

describe('looksSimplified', () => {
  it('簡體文字判為簡體', () => {
    expect(looksSimplified('今天大盘下跌,个股相对大盘较强,资金面显示外资卖超,技术面转弱,总体来说偏空,这个数据显示价格还在下跌')).toBe(true);
  });
  it('繁體文字不誤判', () => {
    expect(looksSimplified('今天大盤下跌,個股相對大盤較強,資金面顯示外資賣超,技術面轉弱,整體來說偏空,這個數據顯示價格還在下跌')).toBe(false);
    expect(looksSimplified('台積電 2330 收 2,385 元,英文 NVDA 與數字 123 混用')).toBe(false);
  });
});
