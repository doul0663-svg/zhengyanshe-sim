import { createRequire } from 'module'; const p = createRequire('C:/Users/user/Desktop/證研社模擬交易/scratch/browser-test/x.js')('puppeteer-core');
import { fileURLToPath, pathToFileURL } from 'url';
import path from 'path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const b = await p.launch({ executablePath: 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', headless: true });
for (const [n, w, h, m] of [['desktop', 1440, 900, 0], ['tablet', 1180, 820, 0], ['mobile', 390, 844, 1]]) {
  const pg = await b.newPage();
  await pg.setViewport({ width: w, height: h, deviceScaleFactor: m ? 2 : 1, isMobile: !!m });
  await pg.goto(pathToFileURL(path.join(dir, 'index.html')).href, { waitUntil: 'networkidle0', timeout: 20000 }).catch(() => {});
  await pg.screenshot({ path: path.join(dir, `home-${n}.png`) });
}
await b.close();
