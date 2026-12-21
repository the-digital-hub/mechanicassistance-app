// Frames raw simulator screenshots into App Store images: brand background, short title, device on top.
// Usage: node scripts/store-screenshots/compose.mjs [device] [lang]   (defaults: every device, en and es)
// Input:  scripts/store-screenshots/raw/<device>/<lang>/<slide.raw>
// Output: scripts/store-screenshots/out/<device>/<lang>/<n>.png  (the exact size App Store Connect asks for)
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const cfg = JSON.parse(fs.readFileSync(path.join(here, 'slides.json'), 'utf8'));
const font = (w) => pathToFileURL(path.join(root, `node_modules/@expo-google-fonts/outfit/${w}/Outfit_${w}.ttf`)).href;

const devices = process.argv[2] ? [process.argv[2]] : Object.keys(cfg.devices);
const langs = process.argv[3] ? [process.argv[3]] : ['en', 'es'];

function html({ d, w, h, title, sub, img }) {
  const phoneW = d.phoneWidth;
  const rawW = d.raw[0], rawH = d.raw[1];
  const phoneH = Math.round((phoneW * rawH) / rawW);
  const top = Math.round(h * 0.185);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Outfit;font-weight:700;src:url("${font('700Bold')}")}
@font-face{font-family:Outfit;font-weight:500;src:url("${font('500Medium')}")}
*{box-sizing:border-box;margin:0}
body{width:${w}px;height:${h}px;overflow:hidden;position:relative;font-family:Outfit,sans-serif;
  background:radial-gradient(120% 80% at 80% 0%,#3B6BFF 0%,#1E4FD8 38%,#0F2F8F 100%)}
.t{position:absolute;left:0;right:0;top:${Math.round(h * 0.05)}px;text-align:center;color:#fff;padding:0 ${Math.round(w * 0.07)}px}
.t h1{font-weight:700;font-size:${Math.round(w * 0.072)}px;line-height:1.08;letter-spacing:-0.02em;text-wrap:balance}
.t p{font-weight:500;font-size:${Math.round(w * 0.036)}px;margin-top:${Math.round(w * 0.022)}px;opacity:.85}
.p{position:absolute;left:50%;top:${top}px;width:${phoneW + d.bezel * 2}px;margin-left:-${(phoneW + d.bezel * 2) / 2}px;
  height:${phoneH + d.bezel * 2}px;background:#0B0B0F;border-radius:${d.radius + d.bezel}px;padding:${d.bezel}px;
  box-shadow:0 40px 90px rgba(5,15,60,.55),inset 0 0 0 3px #2A2A33}
.p img{width:${phoneW}px;height:${phoneH}px;border-radius:${d.radius}px;display:block}
</style></head><body>
<div class="t"><h1>${title}</h1><p>${sub}</p></div>
<div class="p"><img src="${pathToFileURL(img).href}"></div>
</body></html>`;
}

// The installed Google Chrome: no browser download needed.
const browser = await chromium.launch({ channel: 'chrome' });
let made = 0;
for (const dev of devices) {
  const d = cfg.devices[dev];
  if (!d) throw new Error(`unknown device ${dev}`);
  for (const lang of langs) {
    const outDir = path.join(here, 'out', dev, lang);
    fs.mkdirSync(outDir, { recursive: true });
    const page = await browser.newPage({ viewport: { width: d.canvas[0], height: d.canvas[1] } });
    for (const f of fs.readdirSync(outDir)) if (/^\d+\.png$/.test(f)) fs.rmSync(path.join(outDir, f));
    let n = 0;
    for (const s of cfg.slides) {
      const img = path.join(here, 'raw', dev, lang, s.raw);
      if (!fs.existsSync(img)) { console.log(`skip ${dev}/${lang}/${s.raw} (no raw capture)`); continue; }
      const file = path.join(outDir, `${String(++n).padStart(2, '0')}.png`);
      // A file:// page, not setContent: an about:blank page may not load local images or fonts.
      const tmp = path.join(outDir, '.slide.html');
      fs.writeFileSync(tmp, html({ d, w: d.canvas[0], h: d.canvas[1], title: s[lang].title, sub: s[lang].sub, img }));
      await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: file, clip: { x: 0, y: 0, width: d.canvas[0], height: d.canvas[1] } });
      made++;
      console.log('ok', path.relative(root, file));
    }
    await page.close();
    fs.rmSync(path.join(outDir, '.slide.html'), { force: true });
  }
}
await browser.close();
console.log(`${made} image(s)`);
