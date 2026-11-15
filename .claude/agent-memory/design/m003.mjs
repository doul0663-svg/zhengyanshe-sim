import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const BASE = 'https://zhengyanshe-sim.vercel.app', SB = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const HH = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
const inv = (await (await fetch(`${SB}/rest/v1/app_settings?key=eq.invite_code&select=value`, { headers: HH })).json())[0].value;
const email = `sw${Date.now() % 100000}@example.com`, pw = 'Guide-12345-xyz';
const u = await (await fetch(`${SB}/auth/v1/admin/users`, { method: 'POST', headers: HH, body: JSON.stringify({ email, password: pw, email_confirm: true, user_metadata: { display_name: '測試', invite_code: inv } }) })).json();
const exe = ['C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => fs.existsSync(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = [['手機',390,844],['平板橫',1180,820],['平板直',820,1180],['電腦',1440,900]];
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new' });
try {
  for (const [sn,W,H] of SIZES) {
    const ctx = await browser.createBrowserContext(); const page = await ctx.newPage();
    await page.setViewport({ width:W, height:H, deviceScaleFactor:1, isMobile:W<700, hasTouch:W<700 });
    await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('zys-intro','1'); } catch {} });
    await page.goto(`${BASE}/login`, { waitUntil:'networkidle2' });
    await page.type('input[type=email]', email); await page.type('input[type=password]', pw);
    await page.click('form button:not([type=button])');
    await page.waitForFunction(() => location.pathname === '/', { timeout:120000 });
    await page.goto(`${BASE}/stock/2330?tab=%E6%8A%80%E8%A1%93%E9%9D%A2`, { waitUntil:'domcontentloaded' });
    await sleep(8000);
    const m = () => page.evaluate(() => { const g = document.querySelector('[role=group][aria-label="K 線圖與技術指標"]'); if(!g) return null; const r=g.getBoundingClientRect(); const cv=[...g.querySelectorAll('canvas')].map(c=>c.getBoundingClientRect()); const blocks=[...g.firstElementChild?.children||[]].map(b=>Math.round(b.getBoundingClientRect().height)); return { top:Math.round(r.top+scrollY), h:Math.round(r.height), blocks, hdr:Math.round(document.querySelector('header')?.getBoundingClientRect().height||0), vh:innerHeight }; });
    const a = await m(); console.log(sn, W+'x'+H, '普通', JSON.stringify(a));
    await page.evaluate(()=>document.querySelector('[aria-label="全螢幕觀看"]')?.click()); await sleep(2500);
    const b = await m(); console.log(sn, '全螢幕', JSON.stringify(b));
    await page.screenshot({ path:`../../design/m003-${sn}-full.png` });
    await ctx.close();
  }
} finally { await browser.close(); await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method:'DELETE', headers:HH }); }
