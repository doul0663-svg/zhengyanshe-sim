/**
 * 「學習」頁的「股票專業教學」路線：給完全沒接觸過股票的人，由淺入深共 10 級。
 * 每一級分成幾個單元，每個單元有幾堂短課，單元最後有「自我檢查」。
 * 只描述知識與常見解讀，不預測、不給買賣建議；「舉例」的數字都是假設的。標點一律全形。
 *
 * 課的 id 存在使用者的學習紀錄（localStorage 'zys-learn-done'）裡，不要改名；
 * candle、ma、volume、kd、macd、rsi、boll、inst、pcr、curve、where 是舊版學習頁就有的 id。
 */
import type { Track } from '../lessons-types';
import { LEVEL_1 } from './level1-basics';
import { LEVEL_2 } from './level2-data';
import { LEVEL_3 } from './level3-fundamental';
import { LEVEL_4 } from './level4-technical';
import { LEVEL_5 } from './level5-chips';
import { LEVEL_6 } from './level6-patterns';
import { LEVEL_7 } from './level7-macro';
import { LEVEL_8 } from './level8-topdown';
import { LEVEL_9 } from './level9-masters';
import { LEVEL_10 } from './level10-mind';

export const PRO_TRACK: Track = {
  id: 'pro',
  title: '股票專業教學',
  desc: '從「什麼是股票」開始，一路學到基本面、技術面、籌碼面、型態、總經、選股流程、大師思維與紀律。照順序讀，或挑想學的單元。',
  levels: [LEVEL_1, LEVEL_2, LEVEL_3, LEVEL_4, LEVEL_5, LEVEL_6, LEVEL_7, LEVEL_8, LEVEL_9, LEVEL_10],
};
