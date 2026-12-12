const W = innerWidth, out = [], tiny = new Map();
const root = document.querySelector('main') || document.body;
const label = (e) => { const t = (e.innerText || e.textContent || e.value || '').trim().replace(/\s+/g, ' ').slice(0, 18); return e.tagName.toLowerCase() + (t ? '「' + t + '」' : ''); };
root.querySelectorAll('*').forEach((e) => {
  const cs = getComputedStyle(e);
  if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') return;
  const r = e.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return;
  if (r.right > W + 0.5 || r.left < -0.5) { out.push('出螢幕 ' + label(e) + ' 右緣' + Math.round(r.right)); return; }
  const p = e.parentElement; if (!p) return;
  const pr = p.getBoundingClientRect(), pcs = getComputedStyle(p);
  const scroller = /(auto|scroll)/.test(pcs.overflowX);
  // 自己就是橫向捲動列、用負邊距留外框空間（例如 -mx-1）的不算凸出
  const selfScroll = /(auto|scroll)/.test(cs.overflowX) && parseFloat(cs.marginLeft) < 0;
  if (!scroller && !selfScroll && (r.right > pr.right + 1.5 || r.left < pr.left - 1.5) && cs.position !== 'absolute')
    out.push('凸出外框 ' + label(e) + ' ' + Math.round(Math.max(r.right - pr.right, pr.left - r.left)) + 'px');
});
root.querySelectorAll('text, p, span, li, td, th, label, button, a, small, div').forEach((e) => {
  const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  if (!own) return;
  // 隱藏的元素（例如只在電腦版顯示的文字）看不到，不算
  const vs = getComputedStyle(e);
  if (vs.display === 'none' || vs.visibility === 'hidden' || !e.getClientRects().length) return;
  let px;
  if (e.tagName.toLowerCase() === 'text') px = e.getBoundingClientRect().height * 0.8;
  else px = parseFloat(getComputedStyle(e).fontSize);
  if (px && px < 11) { const k = e.tagName.toLowerCase() === 'text' ? '圖表字' : '內文字'; tiny.set(k, Math.min(tiny.get(k + 'min') ?? 99, px)), tiny.set(k + '數', (tiny.get(k + '數') || 0) + 1), tiny.set(k + 'min', Math.min(tiny.get(k + 'min') ?? 99, px)); }
});
const t = ['圖表字', '內文字'].filter((k) => tiny.get(k + '數')).map((k) => k + '<11px:' + tiny.get(k + '數') + '處(最小' + tiny.get(k + 'min').toFixed(1) + ')').join(' ');
return [...new Set(out)].slice(0, 6).join(' ; ') + (t ? ' || ' + t : '');
