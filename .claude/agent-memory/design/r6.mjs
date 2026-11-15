// 設計升級驗收用截圖:node --env-file=../../.env ds-shots.mjs <輸出前綴> <寬x高,預設390x844> [頁面代號...]
// 頁面代號:home、taiex、fund(個股基本面)、quote(個股報價)、chips、cal、macro、help、feedback、login
import {createRequire} from 'node:module'; const puppeteer=createRequire('C:/Users/user/Desktop/證研社模擬交易/scratch/browser-test/x.js')('puppeteer-core').default??createRequire('C:/Users/user/Desktop/證研社模擬交易/scratch/browser-test/x.js')('puppeteer-core');
import fs from 'node:fs';
const [prefix = 'ds', size = '390x844', ...pages] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
const BASE = 'https://zhengyanshe-sim.vercel.app', SB = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const HH = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
const OUT = 'C:/Users/user/Desktop/證研社模擬交易/.claude/agent-memory/design/shots6'; const FULL=process.env.FULL==='1';
fs.mkdirSync(OUT, { recursive: true });
const inv = (await (await fetch(`${SB}/rest/v1/app_settings?key=eq.invite_code&select=value`, { headers: HH })).json())[0].value;
const email = `r6${Date.now() % 100000}@example.com`, pw = 'Guide-12345-xyz';
const u = await (await fetch(`${SB}/auth/v1/admin/users`, { method: 'POST', headers: HH, body: JSON.stringify({ email, password: pw, email_confirm: true, user_metadata: { display_name: '測試', invite_code: inv } }) })).json();
const exe = ['C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => fs.existsSync(p));
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', defaultViewport: { width: W, height: H, deviceScaleFactor: 2, isMobile: W < 700, hasTouch: W < 700 } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const GROUP_OF = { 技術面: '圖表', 型態: '圖表', 價格形態: '圖表', 轉折與通道: '圖表', 籌碼面: '籌碼', 基本面: '籌碼', 公司概況: '公司', 新聞: '公司', 'AI 分析': 'AI' };
const tab = async (page, name) => { const g = GROUP_OF[name]; if (g) { await page.evaluate((x) => [...document.querySelectorAll('nav button')].find((b) => b.textContent.includes(x))?.click(), g); await sleep(500); } await page.evaluate((n) => [...document.querySelectorAll('nav button')].find((b) => b.textContent.trim() === n)?.click(), name); };
try {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument((th) => { try { sessionStorage.setItem('zys-intro', '1'); if(th) localStorage.setItem('zys-theme', th); } catch {} }, process.env.THEME ?? '');
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  if (pages.includes('login')) { await sleep(500); await page.screenshot({ path: `${OUT}/${prefix}-login.png` }); }
  await page.type('input[type=email]', email); await page.type('input[type=password]', pw);
  await page.click('form button:not([type=button])');
  await page.waitForFunction(() => location.pathname === '/', { timeout: 120000 });
  const stock = async (t) => { await page.goto(`${BASE}/stock/2330`, { waitUntil: 'networkidle2' }); await page.waitForFunction(() => document.querySelectorAll('nav button').length >= 5, { timeout: 120000 }); if (t) { await tab(page, t); await sleep(4500); } else await sleep(2500); };
  const shot = async (name, full = false) => { await page.screenshot({ path: `${OUT}/${prefix}-${name}.png`, fullPage: FULL }); console.log('shot', name); };
  const PUN=/[\u4e00-\u9fff][,:;()!?]|[,:;()!?][\u4e00-\u9fff]|\[object|undefined|NaN|null/g;
  const scan = async (n) => { const t = await page.evaluate(() => document.body.innerText); const m=[...t.matchAll(PUN)].map(x=>t.slice(Math.max(0,x.index-8),x.index+10).replace(/\n/g,'/')); if(m.length) console.log('PUN',n,JSON.stringify([...new Set(m)].slice(0,8))); const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (o>1) console.log('OVERFLOW',n,o); };
  const snap = async (n) => { await sleep(600); await page.screenshot({ path: `${OUT}/${prefix}-${n}.png`, fullPage: process.env.FULL==='1' }); await scan(n); console.log('shot',n); };
  const goto = async (u, ms=3500) => { await page.goto(BASE+u, { waitUntil: 'networkidle2' }); await sleep(ms); };
  for (const p of pages) {
    try {
    if (p==='forgot') { await page.goto(BASE+'/login',{waitUntil:'networkidle2'}); await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('忘記密碼'))?.click()); await sleep(600); await snap('forgot'); }
    else if (p==='reset') { await page.goto(BASE+'/login/reset',{waitUntil:'networkidle2'}); await sleep(2500); await snap('reset'); }
    else if (p==='wl0') { await goto('/watchlist',4000); await snap('wl0'); }
    else if (p==='wl1') { await goto('/watchlist',3000); await page.type('input[placeholder^=輸入股票]','2330'); await sleep(2500); await snap('wl1'); }
    else if (p==='wl2') { await goto('/watchlist',3000); await page.type('input[placeholder^=輸入股票]','2330 2317 2454 2603'); await sleep(1500); await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('全部加入'))?.click()); await sleep(5000); await snap('wl2'); await page.evaluate(()=>window.scrollTo(0,99999)); await sleep(500); await snap('wl2b'); }
    else if (p==='home2') { await goto('/',5000); await snap('home2'); }
    else if (p==='tabq') { await goto('/stock/2330?tab=%E7%B1%8C%E7%A2%BC%E9%9D%A2',6000); await snap('tabq'); }
    else if (p==='home') { await goto('/',5000); await snap('home'); }
    else if (p==='taiex') { await goto('/taiex',5000); await snap('taiex'); }
    else if (p==='cal') { await goto('/calendar',4000); await snap('cal'); }
    else if (p==='help') { await goto('/help',2000); await snap('help'); }
    else if (p==='feedback') { await goto('/feedback',2500); await snap('feedback'); }
    else if (p==='admin') { await goto('/admin/status',3000); await snap('admin'); }
    else if (p.startsWith('macro')) { await page.goto(BASE+'/macro',{waitUntil:'domcontentloaded'}); await sleep(7000); const k=p.split('-')[1]||'tw'; const lab={tw:'台股',us:'美國',oil:'原油'}[k]; await page.evaluate((l)=>[...document.querySelectorAll('[role=tab]')].find((b)=>b.textContent.includes(l))?.click(),lab); await sleep(5000); await snap(p); }
    else if (p.startsWith('s:')) { const t=p.slice(2); await page.goto(BASE+'/stock/2330',{waitUntil:'networkidle2'}); await page.waitForFunction(() => document.querySelectorAll('nav button').length >= 5, { timeout: 120000 }); if(t!=='報價'){ await tab(page,t); await sleep(5000);} else await sleep(2500); await snap('s-'+t.replace(/\s/g,'')); }
    } catch(e){ console.log('ERR',p,String(e).slice(0,100)); }
  }
} finally {
  await browser.close();
  await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: 'DELETE', headers: HH });
}
