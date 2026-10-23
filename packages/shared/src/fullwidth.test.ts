import { describe, expect, it } from 'vitest';
import { toFullwidthPunct } from './fullwidth';

describe('toFullwidthPunct', () => {
  it('中文句子的標點轉全形', () => {
    expect(toFullwidthPunct('停止, 請稍候.')).toBe('停止，請稍候。');
    expect(toFullwidthPunct('資料日: 2026 年')).toBe('資料日：2026 年');
    expect(toFullwidthPunct('真的嗎? 是的!')).toBe('真的嗎？是的！');
    expect(toFullwidthPunct('第一; 第二')).toBe('第一；第二');
  });
  it('括號成對轉換', () => {
    expect(toFullwidthPunct('SpaceX(SPCX)財報(盤後)')).toBe('SpaceX（SPCX）財報（盤後）');
    expect(toFullwidthPunct('台積電(2330)')).toBe('台積電（2330）');
  });
  it('數字、時間、網址、純英文不動', () => {
    expect(toFullwidthPunct('收盤 1,257.01 億元')).toBe('收盤 1,257.01 億元');
    expect(toFullwidthPunct('09:00–13:30 開盤')).toBe('09:00–13:30 開盤');
    expect(toFullwidthPunct('https://example.com/a.b')).toBe('https://example.com/a.b');
    expect(toFullwidthPunct('Hello, world. (test)')).toBe('Hello, world. (test)');
  });
  it('英文夾在中文旁的標點也轉', () => {
    expect(toFullwidthPunct('NVDA, 輝達')).toBe('NVDA，輝達');
    expect(toFullwidthPunct('輝達, NVDA')).toBe('輝達，NVDA');
  });
});
