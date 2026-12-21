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
const font = (f) => pathToFileURL(path.join(here, 'fonts', f)).href; // Manrope (titles) and DM Sans (text): the website's type

const devices = process.argv[2] ? [process.argv[2]] : Object.keys(cfg.devices);
const langs = process.argv[3] ? [process.argv[3]] : ['en', 'es'];

const logo = (f) => pathToFileURL(path.join(root, 'assets/images', f)).href;

// Brand background (inspired by the big-headline, phone-bleeding-off-the-bottom store pages): deep blue, soft glows,
// the Mechanic Assistance ring as a watermark, radar circles and a dotted route with pins. `v` varies it slide to slide.
function background({ w, h, v, top = 0.285 }) {
  const pinY = top - 0.03;
  const flip = v % 2 === 1;
  const X = (f) => Math.round(w * f);
  const Y = (f) => Math.round(h * f);
  const ringW = Math.round(w * 0.78);
  const ringLeft = flip ? -Math.round(w * 0.22) : w - Math.round(w * 0.56);
  const glowA = ['#4FD1F5', '#7C8CFF', '#3DE0C0', '#6AA9FF'][v % 4];
  const r = (f) => Math.round(w * f);
  return `
<svg class="bg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <radialGradient id="g1" cx="${flip ? 0.12 : 0.88}" cy="0.02" r="0.62"><stop offset="0" stop-color="${glowA}" stop-opacity=".55"/><stop offset="1" stop-color="${glowA}" stop-opacity="0"/></radialGradient>
    <radialGradient id="g2" cx="${flip ? 0.9 : 0.1}" cy="0.78" r="0.6"><stop offset="0" stop-color="#2F6BFF" stop-opacity=".55"/><stop offset="1" stop-color="#2F6BFF" stop-opacity="0"/></radialGradient>
    <pattern id="dots" width="${r(0.045)}" height="${r(0.045)}" patternUnits="userSpaceOnUse"><circle cx="${r(0.0225)}" cy="${r(0.0225)}" r="${Math.max(2, r(0.0032))}" fill="#fff" fill-opacity=".10"/></pattern>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <mask id="m"><rect width="${w}" height="${Y(0.62)}" fill="url(#fade)"/></mask>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#g1)"/>
  <rect width="${w}" height="${h}" fill="url(#g2)"/>
  <rect width="${w}" height="${Y(0.62)}" fill="url(#dots)" mask="url(#m)"/>
  <g fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="${Math.max(2, r(0.0026))}">
    <circle cx="${X(0.92)}" cy="${Y(pinY + 0.02)}" r="${r(0.16)}"/><circle cx="${X(0.92)}" cy="${Y(pinY + 0.02)}" r="${r(0.30)}"/>
    <circle cx="${X(0.92)}" cy="${Y(pinY + 0.02)}" r="${r(0.46)}"/>
  </g>
  <path d="M ${X(0.80)} ${Y(pinY + 0.16)} C ${X(0.98)} ${Y(pinY + 0.12)}, ${X(1.0)} ${Y(pinY + 0.05)}, ${X(0.925)} ${Y(pinY)}"
        fill="none" stroke="${glowA}" stroke-opacity=".7" stroke-width="${r(0.007)}" stroke-linecap="round" stroke-dasharray="1 ${r(0.024)}"/>
  <g>
    <circle cx="${X(0.925)}" cy="${Y(pinY)}" r="${r(0.034)}" fill="${glowA}" fill-opacity=".22"/>
    <circle cx="${X(0.925)}" cy="${Y(pinY)}" r="${r(0.015)}" fill="#fff"/><circle cx="${X(0.925)}" cy="${Y(pinY)}" r="${r(0.006)}" fill="#1E4FD8"/>
  </g>
</svg>
`;
}

function html({ d, w, h, title, sub, pill = '', note = '', img, k = 1, duo = null, idx = 1 }) {
  k *= d.bleed.ts || 1;
  const single = duo && duo.images.length === 1;
  const tabletCall = single && d.raw[1] / d.raw[0] < 2; // iPad: the call is drawn as a tablet screen
  const isPhoneShot = d.raw[1] / d.raw[0] > 2; // tall phone screen vs. an iPad screen
  if (single) img = duo.images[0];
  const aspect = single && !tabletCall ? 2868 / 1320 : d.raw[1] / d.raw[0];
  const pw = Math.round(w * (single && !tabletCall ? d.bleed.duoPw || d.bleed.pw : d.bleed.pw));
  const ph = Math.round(pw * aspect);
  const bz = Math.max(8, Math.round(pw * 0.012));
  const rd = Math.round(pw * (isPhoneShot ? 0.13 : 0.047));
  const outer = pw + bz * 2;
  const left = Math.round((w - outer) / 2);
  const top = Math.round(h * d.bleed.top);
  const padX = Math.round(w * 0.075);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Manrope;font-weight:700;src:url("${font('Manrope-700.ttf')}")}
@font-face{font-family:Manrope;font-weight:600;src:url("${font('Manrope-600.ttf')}")}
@font-face{font-family:'DM Sans';font-weight:400;src:url("${font('DMSans-400.ttf')}")}
@font-face{font-family:'DM Sans';font-weight:500;src:url("${font('DMSans-500.ttf')}")}
*{box-sizing:border-box;margin:0}
body{width:${w}px;height:${h}px;overflow:hidden;position:relative;font-family:'DM Sans',sans-serif;
  background:linear-gradient(165deg,#28478F 0%,#1B3672 30%,#122550 62%,#091628 100%)}
.bg{position:absolute;left:0;top:0}
.ring{position:absolute;opacity:.10}
.brand{position:absolute;left:${padX - Math.round(w * 0.0165)}px;top:${Math.round(h * 0.036)}px;height:${Math.round(w * 0.027 * Math.max(d.bleed.ts || 1, 0.75))}px;opacity:.92}

.pill{position:absolute;left:${padX}px;top:${Math.round(h * 0.052)}px;padding:${Math.round(w * 0.0085)}px ${Math.round(w * 0.0125)}px;border-radius:99px;background:rgba(9,22,40,.79);border:1px solid rgba(255,255,255,.25);color:#F5F8FF;font-size:${Math.round(w * 0.0235 * Math.max(d.bleed.ts || 1, 0.8))}px;letter-spacing:.12em;text-transform:uppercase;white-space:nowrap;display:inline-flex;align-items:center;gap:.7em}
.pill:before{content:'';width:.55em;height:.55em;border-radius:50%;background:#86C1F9;box-shadow:0 0 0 .22em rgba(134,193,249,.25)}
.t{position:absolute;left:${padX}px;right:${padX}px;top:${Math.round(h * (d.bleed.ts ? 0.094 : 0.088))}px;color:#F5F8FF}
.t h1{font-family:Manrope,sans-serif;font-weight:700;font-size:${Math.round(w * 0.082 * k)}px;line-height:1.05;letter-spacing:-0.045em;text-wrap:balance;max-width:92%}
.t h1 em{font-style:normal;color:#86C1F9}
.t p{font-weight:400;font-size:${Math.round(w * 0.037 * k)}px;margin-top:${Math.round(w * 0.02 * k)}px;color:#AEBDD2;max-width:85%}
.note{margin-top:${Math.round(w * 0.022 * k)}px;font-size:${Math.round(w * 0.03 * k)}px;color:#F5F8FF;font-weight:500}.note b{color:#86C1F9;margin-right:.35em}.note i{font-style:normal;color:#86C1F9;margin:0 .6em;opacity:.8}
.p{position:absolute;left:${left}px;top:${top}px;width:${outer}px;height:${ph + bz}px;background:#0B0B0F;
  border-radius:${rd + bz}px ${rd + bz}px 0 0;padding:${bz}px ${bz}px 0 ${bz}px;
  box-shadow:0 -10px 90px rgba(120,185,255,.35),0 0 0 2px rgba(255,255,255,.10)}
.p img{width:${pw}px;height:${ph}px;display:block;border-radius:${rd}px ${rd}px 0 0}
</style></head><body>
${background({ w, h, v: idx - 1, top: d.bleed.top })}
${pill ? `<div class="pill">${pill}</div>` : ''}
<div class="t"><h1>${title.replace(/^(\S+)/, '<em>$1</em>')}</h1><p>${sub}</p>${note ? `<div class="note"><b>✓</b>${note.split('|').join('<i>/</i>')}</div>` : ''}</div>
<div class="p"><img src="${pathToFileURL(img).href}"></div>
</body></html>`;
}

// Two phones side by side (customer and mechanic), the second one lower, each with a short caption underneath.
function duoHtml({ d, w, h, duo }) {
  const c = d.duo;
  const single = duo.images.length === 1;
  const pw = Math.round(w * (single ? c.singlePw : c.pw));
  // The call screens are always phone-shaped (1320x2868), also on the iPad canvas.
  const ph = Math.round((pw * 2868) / 1320);
  const bz = Math.round(pw * 0.026);
  const rd = Math.round(pw * 0.13);
  const outer = pw + bz * 2;
  const xs = single ? [Math.round((w - outer) / 2)] : [Math.round(w * c.margin), w - Math.round(w * c.margin) - outer];
  const tops = single ? [Math.round(h * c.singleTop)] : [Math.round(h * c.topA), Math.round(h * c.topB)];
  const cap = Math.round(w * 0.034);
  return duo.images.map((img, i) => `
<div class="p2" style="left:${xs[i]}px;top:${tops[i]}px;width:${outer}px;height:${ph + bz * 2}px;border-radius:${rd + bz}px;padding:${bz}px">
  <img src="${pathToFileURL(img).href}" style="width:${pw}px;height:${ph}px;border-radius:${rd}px">
</div>
${duo.captions && duo.captions[i] ? `<div class="cap" style="left:${xs[i]}px;top:${tops[i] + ph + bz * 2 + Math.round(h * 0.02)}px;width:${outer}px;font-size:${cap}px">${duo.captions[i]}</div>` : ''}`).join('') + `<style>
.p2{position:absolute;display:block;background:#0B0B0F;box-shadow:0 40px 90px rgba(5,15,60,.55),inset 0 0 0 3px #2A2A33}
.p2 img{display:block}
.cap{position:absolute;text-align:center;color:#fff;font-weight:500;line-height:1.2;opacity:.92;text-wrap:balance}
</style>`;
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
      const img = path.join(here, 'raw', dev, lang, s.raw || 'duo');
      const duo = s.duo
        ? { images: s.duo.map((f) => path.join(here, 'raw', 'duo', lang, d.raw[1] / d.raw[0] < 2 ? f.replace('.png', '-tablet.png') : f)), captions: s[lang].captions || null }
        : null;
      if (duo ? duo.images.some((f) => !fs.existsSync(f)) : !fs.existsSync(img)) { console.log(`skip ${dev}/${lang}/${s.raw || 'duo'} (no raw capture)`); continue; }
      const file = path.join(outDir, `${String(++n).padStart(2, '0')}.png`);
      // A file:// page, not setContent: an about:blank page may not load local images or fonts.
      const tmp = path.join(outDir, '.slide.html');
      fs.writeFileSync(tmp, html({ d, w: d.canvas[0], h: d.canvas[1], title: s[lang].title, sub: s[lang].sub, pill: s[lang].pill, note: s[lang].note, img, k: (s.scale && s.scale[dev]) || 1, duo, idx: n }));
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
