/**
 * 中文內文的標點一律用全形。只轉「緊鄰中文」的標點:
 * - 數字之間的 . , : 不轉(1,257.01、09:00)
 * - 純英文句子(例如網址、程式碼、英文縮寫)不轉
 * - 括號成對處理:左括號轉了,對應的右括號也跟著轉
 * - 全形標點後面若緊接空白再接中文,空白移除(「停止, 請」→「停止，請」)
 */
const CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/;
const isCjk = (c: string | undefined) => !!c && CJK.test(c);
const isDigit = (c: string | undefined) => !!c && /[0-9]/.test(c);

const MAP: Record<string, string> = { ',': '，', '.': '。', ':': '：', ';': '；', '?': '？', '!': '！' };

export function toFullwidthPunct(text: string): string {
  if (!/[,.:;?!()]/.test(text) || !CJK.test(text)) return text;
  const chars = [...text];
  const out: string[] = [];
  const stack: boolean[] = [];
  // 往前/往後找第一個非空白字元
  const prevNonSpace = (i: number) => {
    for (let k = i - 1; k >= 0; k--) if (!/\s/.test(chars[k]!)) return chars[k];
    return undefined;
  };
  const nextNonSpace = (i: number) => {
    for (let k = i + 1; k < chars.length; k++) if (!/\s/.test(chars[k]!)) return chars[k];
    return undefined;
  };
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;
    const prev = chars[i - 1];
    const next = chars[i + 1];
    if (c === '(') {
      // 對應的右括號(找不到就當作字串結尾)後面接中文,也視為中文句子裡的括號
      let depth = 0;
      let close = chars.length;
      for (let k = i; k < chars.length; k++) {
        if (chars[k] === '(') depth++;
        else if (chars[k] === ')' && --depth === 0) {
          close = k;
          break;
        }
      }
      const conv = isCjk(prev) || isCjk(next) || isCjk(prevNonSpace(i)) || isCjk(chars[close + 1]) || isCjk(chars[close - 1]);
      stack.push(conv);
      out.push(conv ? '（' : c);
      continue;
    }
    if (c === ')') {
      const conv = stack.length ? stack.pop()! : isCjk(prev);
      out.push(conv ? '）' : c);
      continue;
    }
    const full = MAP[c];
    if (!full) {
      out.push(c);
      continue;
    }
    if ((c === '.' || c === ',' || c === ':') && isDigit(prev) && isDigit(next)) {
      out.push(c);
      continue;
    }
    // 網址、小數點開頭等:前面是英數字、後面直接接英數字或斜線,視為一般用法
    if (!isCjk(prev) && !isCjk(nextNonSpace(i)) && !(c === '.' && isCjk(prevNonSpace(i)))) {
      out.push(c);
      continue;
    }
    if (c === ':' && next === '/') {
      out.push(c);
      continue;
    }
    out.push(full);
    // 全形標點後面的空白不需要
    let k = i + 1;
    while (k < chars.length && (chars[k] === ' ' || chars[k] === ' ')) k++;
    if (k > i + 1) i = k - 1;
  }
  return out.join('');
}
