import { parseNum } from './history';

/**
 * 證交所「三大法人買賣金額統計表」(BFI82U)→ 全市場每類法人當日買進、賣出、買賣差額(新台幣元)。
 * 這是「在股票市場上買賣的金額」,不是資金匯入匯出:外資買超不等於有資金匯入台灣。
 */
export type FlowInvestor = 'foreign' | 'foreign_dealer' | 'trust' | 'dealer_self' | 'dealer_hedge' | 'total';

export interface FlowRow {
  investor: FlowInvestor;
  buy: number;
  sell: number;
  net: number;
}

const NAME_TO_KEY: [string, FlowInvestor][] = [
  ['外資及陸資(不含外資自營商)', 'foreign'],
  ['外資自營商', 'foreign_dealer'],
  ['投信', 'trust'],
  ['自營商(自行買賣)', 'dealer_self'],
  ['自營商(避險)', 'dealer_hedge'],
  ['合計', 'total'],
];

/** 單位名稱的括號有全形半形的差異,先統一再比對 */
const norm = (s: string) => s.replace(/（/g, '(').replace(/）/g, ')').replace(/\s+/g, '');

export function parseBfi82u(json: unknown): { date: string | null; rows: FlowRow[] } {
  const j = json as { stat?: string; date?: string; data?: unknown[][] };
  if (j?.stat !== 'OK' || !Array.isArray(j.data)) return { date: null, rows: [] };
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(j.date ?? ''));
  const date = m ? `${m[1]}-${m[2]}-${m[3]}` : null;
  const rows: FlowRow[] = [];
  for (const r of j.data) {
    const name = norm(String(r[0] ?? ''));
    const hit = NAME_TO_KEY.find(([n]) => norm(n) === name);
    const buy = parseNum(r[1]);
    const sell = parseNum(r[2]);
    const net = parseNum(r[3]);
    if (!hit || buy === null || sell === null || net === null) continue;
    rows.push({ investor: hit[1], buy, sell, net });
  }
  return { date, rows };
}

export const FLOW_NAMES: Record<FlowInvestor, string> = {
  foreign: '外資及陸資',
  foreign_dealer: '外資自營商',
  trust: '投信',
  dealer_self: '自營商(自行買賣)',
  dealer_hedge: '自營商(避險)',
  total: '三大法人合計',
};

export const FLOW_NOTE =
  '外資買賣超是外資「在證券市場上買進與賣出股票的金額差」,每個交易日收盤後由證交所公布;它不等於資金匯入或匯出台灣(匯入匯出看的是跨境匯款,由金管會證期局與中央銀行每月公布,兩者統計口徑還不一樣)。買超、賣超只反映資金流向,不等於看多或看空。';
