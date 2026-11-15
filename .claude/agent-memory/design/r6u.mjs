import {createRequire} from 'node:module'; const R=createRequire('C:/Users/user/Desktop/證研社模擬交易/scratch/browser-test/x.js'); const puppeteer=R('puppeteer-core').default??R('puppeteer-core');
import fs from 'node:fs';
const OUT='C:/Users/user/Desktop/證研社模擬交易/.claude/agent-memory/design/shots6';
const exe=['C:/Program Files (x86)/Google/Chrome/Application/chrome.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>fs.existsSync(p));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
for (const [pre,W,H] of [['m',390,844],['d',1440,900]]) {
const b=await puppeteer.launch({executablePath:exe,headless:'new',defaultViewport:{width:W,height:H,deviceScaleFactor:2,isMobile:W<700,hasTouch:W<700}});
const p=await b.newPage(); await p.evaluateOnNewDocument(()=>{try{sessionStorage.setItem('zys-intro','1')}catch{}});
await p.goto('https://zhengyanshe-sim.vercel.app/login',{waitUntil:'networkidle2'}); await sleep(800);
if(pre==='d') await p.screenshot({path:`${OUT}/${pre}-login.png`});
await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('忘記密碼'))?.click()); await sleep(700);
await p.screenshot({path:`${OUT}/${pre}-forgot.png`});
await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='註冊')?.click()); await sleep(1500);
await p.screenshot({path:`${OUT}/${pre}-register.png`});
await p.goto('https://zhengyanshe-sim.vercel.app/login/reset',{waitUntil:'networkidle2'}); await sleep(3500);
await p.screenshot({path:`${OUT}/${pre}-reset-invalid.png`});
await b.close();}
