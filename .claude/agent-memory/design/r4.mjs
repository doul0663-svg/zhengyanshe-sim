// 設計升級驗收用截圖:node --env-file=../../.env ds-shots.mjs <輸出前綴> <寬x高,預設390x844> [頁面代號...]
// 頁面代號:home、taiex、fund(個股基本面)、quote(個股報價)、chips、cal、macro、help、feedback、login
import {createRequire} from 'node:module'; const puppeteer=createRequire('C:/Users/user/Desktop/證研社模擬交易/scratch/browser-test/x.js')('puppeteer-core').default??createRequire('C:/Users/user/Desktop/證研社模擬交易/scratch/browser-test/x.js')('puppeteer-core');
import fs from 'node:fs';
const [prefix = 'ds', size = '390x844', ...pages] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
const BASE = 'https://zhengyanshe-sim.vercel.app', SB = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const HH = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
const OUT = 'C:/Users/user/Desktop/證研社模擬交易/.claude/agent-memory/design/shots'; const FULL=process.env.FULL==='1';
fs.mkdirSync(OUT, { recursive: true });
const inv = (await (await fetch(`${SB}/rest/v1/app_settings?key=eq.invite_code&select=value`, { headers: HH })).json())[0].value;
const email = `ds${Date.now() % 100000}@example.com`, pw = 'Guide-12345-xyz';
const u = await (await fetch(`${SB}/auth/v1/admin/users`, { method: 'POST', headers: HH, body: JSON.stringify({ email, password: pw, email_confirm: true, user_metadata: { display_name: '測試', invite_code: inv } }) })).json();
const exe = ['C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => fs.existsSync(p));
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', defaultViewport: { width: W, height: H, deviceScaleFactor: 2, isMobile: W < 700, hasTouch: W < 700 } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tab = async (page, name) => { const G={'AI 分析':'AI'}[name]; if(G){await page.evaluate((x)=>[...document.querySelectorAll('nav button')].find((b)=>b.textContent.includes(x))?.click(),G);} };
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
  for (const p of pages) {
    if (p === 'usbond') { await page.goto(`${BASE}/macro`, { waitUntil: 'domcontentloaded' }); await sleep(3000); await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((b) => b.textContent.includes('美國'))?.click()); await sleep(3000); await page.evaluate(() => { document.querySelectorAll('section[id^="ty-"] > button[aria-expanded=false]').forEach((b) => b.click()); document.getElementById('ty-spread')?.scrollIntoView({block:'start'}); }); await sleep(7000); const info = await page.evaluate(() => [...document.querySelectorAll('section[id^="ty-"]')].map((s) => ({ id: s.id, h: Math.round(s.getBoundingClientRect().height), hasCanvas: !!s.querySelector('canvas,svg'), txt: s.innerText.length }))); console.log(JSON.stringify(info)); await page.evaluate(() => document.querySelector('section[id^="ty-"]')?.scrollIntoView({block:'start'})); await sleep(500); await shot('usbond'); }
    if (p === 'aifull') { await page.goto(`${BASE}/stock/2308`, { waitUntil: 'networkidle2' }); await page.waitForFunction(() => document.querySelectorAll('nav button').length >= 5, { timeout: 120000 }); await tab(page, 'AI 分析'); await sleep(4000); const m = await page.evaluate(() => ({ ph: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, p: [...document.querySelectorAll('main p')].map((x) => Math.round(x.getBoundingClientRect().width)).slice(0, 6) })); console.log(JSON.stringify(m)); await page.screenshot({ path: `${OUT}/${prefix}-aifull.png`, fullPage: true }); }
    if (p === 'home') { await page.goto(`${BASE}/`, { waitUntil: 'networkidle2' }); await sleep(5000); await shot('home'); }
    if (p === 'taiex') { await page.goto(`${BASE}/taiex`, { waitUntil: 'networkidle2' }); await sleep(5000); await shot('taiex'); }
    if (p === 'fund') { await stock('基本面'); await page.evaluate(() => [...document.querySelectorAll('h2')].find((h) => h.textContent.includes('模型目標價'))?.scrollIntoView({ block: 'start' })); await sleep(500); await shot('fund'); }
    if (p === 'quote') { await stock(null); await shot('quote'); }
    if (p === 'chips') { await stock('籌碼面'); await shot('chips'); }
    if (p === 'ai') { await page.goto(`${BASE}/stock/2308`, { waitUntil: 'networkidle2' }); await page.waitForFunction(() => document.querySelectorAll('nav button').length >= 5, { timeout: 120000 }); await tab(page, 'AI 分析'); await page.evaluate(() => document.querySelector('#ai-q')?.scrollIntoView({ block: 'start' })); await sleep(800); await shot('ai'); }
    if (p === 'div') { await stock('基本面'); await page.evaluate(() => { const d = [...document.querySelectorAll('details')].find((x) => x.textContent.includes('股利與除權息')); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } }); await sleep(2500); await shot('div'); }
    if (p === 'heat') { await page.goto(`${BASE}/macro`, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => document.querySelector('svg[aria-label="全市場熱力圖"]'), { timeout: 90000 }); await page.evaluate(() => document.querySelector('svg[aria-label="全市場熱力圖"]')?.scrollIntoView({ block: 'center' })); await sleep(1500); await shot('heat'); }
    if (p === 'profile') { await stock('公司概況'); await shot('profile'); }
    if (p === 'cal') { await page.goto(`${BASE}/calendar`, { waitUntil: 'networkidle2' }); await sleep(4000); await shot('cal'); }
    if (p === 'macro') { await page.goto(`${BASE}/macro`, { waitUntil: 'domcontentloaded' }); await sleep(9000); await shot('macro'); }
    if (p === 'help') { await page.goto(`${BASE}/help`, { waitUntil: 'networkidle2' }); await sleep(2000); await shot('help'); }
    if (p === 'feedback') { await page.goto(`${BASE}/feedback`, { waitUntil: 'networkidle2' }); await sleep(2500); await shot('feedback'); }
  }
} finally {
  await browser.close();
  await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: 'DELETE', headers: HH });
}
