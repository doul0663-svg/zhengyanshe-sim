'use client';

import { useEffect } from 'react';
import { toFullwidthPunct } from '@zys/shared';

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'NOSCRIPT']);
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

function fixText(node: Text) {
  const v = node.nodeValue;
  if (!v) return;
  const out = toFullwidthPunct(v);
  if (out !== v) node.nodeValue = out;
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    const p = root.parentElement;
    if (p && !SKIP.has(p.tagName)) fixText(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (SKIP.has(el.tagName)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) {
      const out = toFullwidthPunct(v);
      if (out !== v) el.setAttribute(a, out);
    }
  }
  for (let c = el.firstChild; c; c = c.nextSibling) walk(c);
}

/**
 * 全站中文標點一律全形:畫面更新後,把緊鄰中文的半形標點轉成全形(規則見 toFullwidthPunct)。
 * 包含資料庫載入的文字(公司簡介、AI 分析)。數字、時間、網址、純英文不動。
 */
export function FullwidthPunct() {
  useEffect(() => {
    let timer = 0;
    const pending = new Set<Node>();
    const flush = () => {
      timer = 0;
      const items = [...pending];
      pending.clear();
      for (const n of items) if (n.isConnected) walk(n);
    };
    const queue = (n: Node) => {
      pending.add(n);
      if (!timer) timer = window.setTimeout(flush, 30);
    };
    // 等頁面完成載入與 React 接手後再開始,避免干擾第一次繪製
    const start = window.setTimeout(() => {
      walk(document.body);
      obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    }, 400);
    const obs = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(queue);
        else if (m.type === 'characterData') queue(m.target);
        else if (m.target.nodeType === Node.ELEMENT_NODE) queue(m.target);
      }
    });
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(timer);
      obs.disconnect();
    };
  }, []);
  return null;
}
