// Draws the two sides of the video call (customer and mechanic) as 1320x2868 "screens", with illustrated people
// instead of real faces. Output: raw/duo/<lang>/customer.png and mechanic.png (used by the "duo" slide in compose.mjs).
// Usage: node scripts/store-screenshots/call-screens.mjs [en|es]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const langs = process.argv[2] ? [process.argv[2]] : ['en', 'es'];
const T = {
  en: { live: 'Live', addTime: 'Add time', timer: '28:41' },
  es: { live: 'En vivo', addTime: 'Agregar tiempo', timer: '28:41' },
};

// ---- the mechanic, as a flat illustration (viewBox 0 0 722 1207, the video area of the call) ----
const MECHANIC = `
<defs>
  <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9dfcd"/><stop offset="1" stop-color="#cdbfa6"/></linearGradient>
  <pattern id="holes" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="2.2" fill="#a89878"/></pattern>
</defs>
<rect width="722" height="1207" fill="url(#wall)"/>
<rect y="860" width="722" height="347" fill="#6c7280"/>
<rect y="852" width="722" height="14" fill="#555b68"/>
<rect x="30" y="110" width="320" height="380" rx="10" fill="#c3b293"/><rect x="30" y="110" width="320" height="380" rx="10" fill="url(#holes)"/>
<g fill="#7d8594" stroke="#5d6573" stroke-width="3">
  <rect x="62" y="150" width="14" height="150" rx="7"/><circle cx="69" cy="152" r="19"/><circle cx="69" cy="302" r="14"/>
  <rect x="120" y="150" width="14" height="130" rx="7"/><circle cx="127" cy="152" r="17"/><circle cx="127" cy="282" r="12"/>
  <rect x="180" y="160" width="12" height="170" rx="6"/><circle cx="186" cy="160" r="15"/>
  <rect x="240" y="150" width="30" height="46" rx="8"/><rect x="249" y="196" width="12" height="140" rx="6"/>
</g>
<g fill="#d94b3f"><rect x="62" y="380" width="54" height="26" rx="8"/><rect x="132" y="380" width="54" height="26" rx="8"/></g>
<rect x="470" y="470" width="220" height="12" fill="#8d7b5b"/>
<rect x="490" y="400" width="48" height="70" rx="7" fill="#e9b23d"/><rect x="548" y="410" width="48" height="60" rx="7" fill="#3c6fe0"/><rect x="606" y="396" width="52" height="74" rx="7" fill="#c9433a"/>
<rect x="470" y="640" width="220" height="12" fill="#8d7b5b"/>
<rect x="486" y="560" width="80" height="80" rx="6" fill="#b88a55"/><rect x="578" y="580" width="90" height="60" rx="6" fill="#9c744a"/>
<path d="M110 1207 C 110 1010 225 900 361 878 C 497 900 612 1010 612 1207 Z" fill="#1b365d"/>
<path d="M311 880 L361 962 L411 880 Z" fill="#e9edf3"/>
<path d="M300 1207 L300 1000" stroke="#2b4a7d" stroke-width="3"/>
<rect x="440" y="1030" width="100" height="78" rx="8" fill="#16305a" stroke="#2b4a7d" stroke-width="3"/>
<circle cx="490" cy="1068" r="24" fill="#fff"/><text x="490" y="1076" text-anchor="middle" font-family="Outfit,Inter,sans-serif" font-weight="800" font-size="22" fill="#1E4FD8">MA</text>
<rect x="198" y="1020" width="70" height="30" rx="6" fill="#e07a2f"/>
<path d="M556 1000 C 600 940 616 880 606 800" stroke="#1b365d" stroke-width="86" stroke-linecap="round" fill="none"/>
<g transform="rotate(9 640 600)">
  <rect x="628" y="470" width="26" height="320" rx="13" fill="#8a93a3" stroke="#626b7b" stroke-width="4"/>
  <path d="M608 470 a 46 46 0 1 1 78 0 l -16 0 a 28 28 0 1 0 -46 0 Z" fill="#8a93a3" stroke="#626b7b" stroke-width="4"/>
</g>
<ellipse cx="606" cy="790" rx="46" ry="42" fill="#e2a67c"/>
<path d="M566 780 q-10 -26 14 -34 M590 760 q-4 -26 20 -28" stroke="#c98a60" stroke-width="5" fill="none" stroke-linecap="round"/>
<rect x="321" y="780" width="80" height="120" fill="#d39467"/>
<ellipse cx="236" cy="652" rx="22" ry="40" fill="#d39467"/><ellipse cx="486" cy="652" rx="22" ry="40" fill="#d39467"/>
<ellipse cx="361" cy="650" rx="126" ry="152" fill="#e2a67c"/>
<path d="M232 612 Q233 560 262 520 L460 520 Q489 560 490 612 Q440 590 361 590 Q282 590 232 612 Z" fill="#33231c"/>
<path d="M218 612 C 218 470 290 424 361 424 C 432 424 504 470 504 612 Q 440 586 361 586 Q 282 586 218 612 Z" fill="#1E4FD8"/>
<path d="M208 612 Q361 560 514 612 Q508 644 361 638 Q214 644 208 612 Z" fill="#1743b5"/>
<circle cx="361" cy="512" r="30" fill="#fff"/><text x="361" y="522" text-anchor="middle" font-family="Outfit,Inter,sans-serif" font-weight="800" font-size="28" fill="#1E4FD8">MA</text>
<path d="M290 672 q28 -22 56 0" stroke="#33231c" stroke-width="12" stroke-linecap="round" fill="none" transform="translate(-10 -28)"/>
<path d="M376 644 q28 -22 56 0" stroke="#33231c" stroke-width="12" stroke-linecap="round" fill="none" transform="translate(8 -28)"/>
<ellipse cx="316" cy="672" rx="19" ry="14" fill="#fff"/><ellipse cx="406" cy="672" rx="19" ry="14" fill="#fff"/>
<circle cx="320" cy="673" r="9" fill="#3b2a1f"/><circle cx="410" cy="673" r="9" fill="#3b2a1f"/>
<circle cx="323" cy="670" r="3" fill="#fff"/><circle cx="413" cy="670" r="3" fill="#fff"/>
<path d="M361 676 q-14 40 6 46 q18 2 22 -8" stroke="#c98a60" stroke-width="7" stroke-linecap="round" fill="none"/>
<path d="M246 720 Q361 900 476 720 Q446 806 361 816 Q276 806 246 720 Z" fill="#33231c"/>
<path d="M300 760 Q361 744 422 760 Q392 774 361 770 Q330 774 300 760 Z" fill="#33231c"/>
<path d="M316 786 Q361 836 406 786 Q361 798 316 786 Z" fill="#fff"/>
<path d="M316 786 Q361 840 406 786" stroke="#7a3b2e" stroke-width="5" fill="none" stroke-linecap="round"/>
`;

// ---- what the customer shows the mechanic: the engine bay, with a pen annotation (the app's pen tool) ----
const ENGINE = `
<defs>
  <linearGradient id="hood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b4452"/><stop offset="1" stop-color="#1f252f"/></linearGradient>
  <linearGradient id="cover" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4b5565"/><stop offset="1" stop-color="#2d3440"/></linearGradient>
</defs>
<rect width="722" height="1207" fill="#12161d"/>
<path d="M0 0 H722 V230 Q361 300 0 230 Z" fill="url(#hood)"/>
<rect x="80" y="200" width="14" height="260" fill="#8d96a5" transform="rotate(-8 87 200)"/>
<path d="M0 260 L110 330 L110 1207 L0 1207 Z" fill="#202733"/><path d="M722 260 L612 330 L612 1207 L722 1207 Z" fill="#202733"/>
<rect x="150" y="350" width="330" height="300" rx="34" fill="url(#cover)"/>
<text x="315" y="520" text-anchor="middle" font-family="Outfit,Inter,sans-serif" font-weight="800" font-size="74" fill="#8995a8" opacity=".75">V6</text>
<g fill="#10141a"><rect x="190" y="372" width="34" height="34" rx="8"/><rect x="408" y="372" width="34" height="34" rx="8"/><rect x="190" y="590" width="34" height="34" rx="8"/><rect x="408" y="590" width="34" height="34" rx="8"/></g>
<path d="M150 470 C 60 470 40 560 70 640 S 120 740 150 760" stroke="#0a0c10" stroke-width="46" fill="none" stroke-linecap="round"/>
<rect x="150" y="700" width="330" height="46" rx="14" fill="#0b0e13"/>
<rect x="500" y="560" width="150" height="130" rx="10" fill="#223a63" stroke="#10213d" stroke-width="5"/>
<text x="575" y="636" text-anchor="middle" font-family="Outfit,Inter,sans-serif" font-weight="800" font-size="32" fill="#cfd9ec">12V</text>
<rect x="520" y="540" width="36" height="22" rx="4" fill="#d94b3f"/><rect x="596" y="540" width="36" height="22" rx="4" fill="#111"/>
<rect x="500" y="360" width="120" height="150" rx="16" fill="#69c4d8" opacity=".55" stroke="#9fe0ee" stroke-width="3"/><rect x="540" y="338" width="44" height="30" rx="8" fill="#e9b23d"/>
<circle cx="250" cy="790" r="34" fill="#e9b23d"/><rect x="200" y="860" width="200" height="120" rx="12" fill="#10141a"/>
<ellipse cx="575" cy="626" rx="112" ry="92" fill="none" stroke="#ff4d5a" stroke-width="10" stroke-linecap="round" stroke-dasharray="560 40" transform="rotate(-12 575 626)"/>
<path d="M610 1207 C 600 1060 590 950 575 860 q-6 -30 22 -34 q22 -2 26 24 l30 190 C 690 1090 700 1160 720 1207 Z" fill="#e2a67c"/>
<path d="M600 880 q18 -10 34 4" stroke="#c98a60" stroke-width="5" fill="none"/>
`;

const icon = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  gauge: '<path d="M4 17a9 9 0 1 1 16 0"/><path d="M12 14l4-4"/><circle cx="12" cy="14" r="1.2"/>',
  screen: '<rect x="3" y="6" width="18" height="12" rx="3"/>',
  chat: '<path d="M4 6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H10l-5 4v-4a3 3 0 0 1-1-3z"/><circle cx="9" cy="10" r=".9"/><circle cx="12.5" cy="10" r=".9"/><circle cx="16" cy="10" r=".9"/>',
  pen: '<path d="M5 19l1-4L16 5l3 3L9 18z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  video: '<rect x="3" y="7" width="12" height="10" rx="2.5"/><path d="M15 11l6-3v8l-6-3z"/>',
  flip: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3"/><path d="M9.5 3.5l-2 2 2 2"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
};
const svgIcon = (n, size, stroke = '#fff', w = 2, fill = 'none') =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${icon[n]}</svg>`;

function screenHtml({ lang, main, mini, miniBox, tablet = false }) {
  const t = T[lang];
  const W = tablet ? 1032 : 722, H = tablet ? 1376 : 1568, SC = tablet ? 2 : 1.8283, VH = tablet ? 1015 : 1207, TOP = tablet ? 160 : 180, BT = tablet ? 1175 : 1387, CX = (c) => (tablet ? c + 156 : c);
  const btn = (cy, name) =>
    `<div class="rb" style="top:${cy - 35}px">${svgIcon(name, 30)}</div>`;
  const cb = (cx, name, red) =>
    `<div class="cb${red ? ' red' : ''}" style="left:${CX(cx) - 46}px">${name === 'end'
      ? '<svg width="46" height="46" viewBox="0 0 24 24" fill="#fff"><path d="M3 14.5c5-4.4 13-4.4 18 0 .6.6.6 1.5 0 2.1l-1.6 1.5a1.5 1.5 0 0 1-1.9.1l-2.2-1.6a1.5 1.5 0 0 1-.6-1.6l.2-.8a10 10 0 0 0-4 0l.2.8c.2.7-.1 1.3-.6 1.6l-2.2 1.6a1.5 1.5 0 0 1-1.9-.1L3 16.6c-.6-.6-.6-1.5 0-2.1z"/></svg>'
      : svgIcon(name, 42)}</div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Outfit;font-weight:700;src:url("${pathToFileURL(path.resolve(here, '../../node_modules/@expo-google-fonts/outfit/700Bold/Outfit_700Bold.ttf')).href}")}
*{box-sizing:border-box;margin:0}
body{width:${tablet ? 2064 : 1320}px;height:${tablet ? 2752 : 2868}px;overflow:hidden;background:#0f1628}
#s{width:${W}px;height:${H}px;position:relative;transform:scale(${SC});transform-origin:0 0;font-family:-apple-system,"SF Pro Text",Inter,system-ui,sans-serif;color:#fff;background:#0f1628;overflow:hidden}
.v{position:absolute;left:0;top:${TOP}px;width:${W}px;height:${VH}px}
.top{position:absolute;left:0;top:0;width:${W}px;height:${TOP}px;background:#0f1628}
.time{position:absolute;left:104px;top:36px;font-size:30px;font-weight:600}
.sig{position:absolute;right:70px;top:46px;display:flex;gap:10px;align-items:center}
.hd{position:absolute;top:${TOP - 68}px;left:0;width:${W}px;height:52px}
.dot{position:absolute;left:30px;top:20px;width:15px;height:15px;border-radius:50%;background:#22c55e}
.live{position:absolute;left:56px;top:9px;font-size:24px;font-weight:700}
.logo{position:absolute;left:${CX(202)}px;top:2px;width:46px;height:46px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;font:800 17px Outfit,Inter,sans-serif;color:#1E4FD8}
.brand{position:absolute;left:${CX(260)}px;top:12px;font:700 21px Outfit,Inter,sans-serif;letter-spacing:.04em}
.brand b{color:#5fd0ee;font-weight:700}
.tm{position:absolute;right:30px;top:6px;font-size:28px;font-weight:700}
.chip{position:absolute;left:23px;display:flex;align-items:center;gap:12px;border-radius:30px;font-weight:700;font-size:21px}
.add{top:${TOP + 23}px;height:54px;padding:0 20px;background:#1f4fd6}
.obd{top:${TOP + 96}px;height:56px;padding:0 22px;background:rgba(22,30,48,.78);border:2px solid rgba(80,180,210,.75)}
.self{position:absolute;left:${W - 194}px;top:${TOP + 23}px;width:170px;height:234px;border-radius:24px;overflow:hidden;border:3px solid #596071;background:#121214}
.self svg.sc{width:170px;height:234px;display:block}
.exp{position:absolute;left:10px;top:10px;width:34px;height:34px;border-radius:50%;background:rgba(15,22,40,.7);display:flex;align-items:center;justify-content:center}
.rb{position:absolute;left:${W - 94}px;width:70px;height:70px;border-radius:50%;background:rgba(22,30,48,.86);border:1.5px solid rgba(255,255,255,.14);display:flex;align-items:center;justify-content:center}
.bot{position:absolute;left:0;top:${BT}px;width:${W}px;height:181px;background:#0f1628}
.cb{position:absolute;top:24px;width:92px;height:92px;border-radius:50%;background:#2b3241;display:flex;align-items:center;justify-content:center}
.cb.red{background:#d9696a;box-shadow:0 0 36px rgba(217,105,106,.55)}
</style></head><body><div id="s">
<svg class="v" viewBox="0 0 722 1207" preserveAspectRatio="${tablet ? 'xMidYMin slice' : 'xMidYMid slice'}">${main}</svg>
<div class="top"><div class="time">9:41</div>
  <div class="sig"><svg width="40" height="26" viewBox="0 0 40 26" fill="#fff"><rect x="0" y="16" width="7" height="10" rx="2"/><rect x="11" y="11" width="7" height="15" rx="2"/><rect x="22" y="6" width="7" height="20" rx="2"/><rect x="33" y="0" width="7" height="26" rx="2"/></svg>
  <svg width="38" height="28" viewBox="0 0 24 18" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><path d="M2 6.5a14 14 0 0 1 20 0M5.5 10.5a9 9 0 0 1 13 0M9 14.4a4 4 0 0 1 6 0"/></svg>
  <svg width="56" height="28" viewBox="0 0 56 28"><rect x="1" y="2" width="46" height="24" rx="7" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"/><rect x="4" y="5" width="34" height="18" rx="4.5" fill="#34c759"/><rect x="49" y="10" width="5" height="9" rx="2" fill="#fff" fill-opacity=".5"/></svg></div>
  <div class="hd"><div class="dot"></div><div class="live">${t.live}</div><div class="logo">MA</div><div class="brand">MECHANIC <b>ASSISTANCE</b></div><div class="tm">${t.timer}</div></div>
</div>
<div class="chip add">${svgIcon('clock', 26)}<span>${t.addTime}</span></div>
<div class="chip obd">${svgIcon('gauge', 28)}<span>OBD</span></div>
<div class="self"><svg class="sc" viewBox="${miniBox}" preserveAspectRatio="xMidYMid slice">${mini}</svg><div class="exp">${svgIcon('expand', 18, '#fff', 2.2)}</div></div>
${btn(495 - 180 + TOP, 'screen')}${btn(583 - 180 + TOP, 'chat')}${btn(673 - 180 + TOP, 'screen').replace(svgIcon('screen', 30), '<b style="font:700 28px Inter,system-ui,sans-serif">Aa</b>')}${btn(761 - 180 + TOP, 'pen')}
<div class="bot">${cb(183, 'mic')}${cb(301, 'video')}${cb(420, 'flip')}${cb(538, 'end', true)}</div>
</div></body></html>`;
}

// Real photos (raw/photos/mechanic.png and customer.png, git-ignored: licensed stock) replace the illustrations when present.
const photo = (f) =>
  `<image href="${pathToFileURL(path.join(here, 'raw', 'photos', f)).href}" x="0" y="0" width="722" height="1207" preserveAspectRatio="xMidYMid slice"/>`;
const havePhotos = ['mechanic.png', 'customer.png'].every((f) => fs.existsSync(path.join(here, 'raw', 'photos', f)));
const SCREENS = havePhotos
  ? {
      // The customer sees the mechanic; their small view is themselves.
      customer: { main: photo('mechanic.png'), mini: photo('customer.png'), miniBox: '0 0 722 1207' },
      // The mechanic sees the customer; their small view is themselves.
      mechanic: { main: photo('customer.png'), mini: photo('mechanic.png'), miniBox: '0 0 722 1207' },
    }
  : {
      customer: { main: MECHANIC, mini: ENGINE, miniBox: '0 0 722 1207' },
      mechanic: { main: ENGINE, mini: MECHANIC, miniBox: '150 380 420 560' },
    };

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1320, height: 2868 } });
const pageT = await browser.newPage({ viewport: { width: 2064, height: 2752 } });
for (const lang of langs) {
  const outDir = path.join(here, 'raw', 'duo', lang);
  fs.mkdirSync(outDir, { recursive: true });
  for (const [name, s] of Object.entries(SCREENS)) {
    const tmp = path.join(outDir, '.screen.html');
    fs.writeFileSync(tmp, screenHtml({ lang, ...s }));
    await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(outDir, `${name}.png`) });
    fs.rmSync(tmp);
    console.log('ok', path.relative(here, path.join(outDir, `${name}.png`)));
    // The iPad version: the same call, drawn as a landscape-free tablet screen (2064x2752), not a phone.
    fs.writeFileSync(tmp, screenHtml({ lang, ...s, tablet: true }));
    await pageT.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
    await pageT.evaluate(() => document.fonts.ready);
    await pageT.screenshot({ path: path.join(outDir, `${name}-tablet.png`) });
    fs.rmSync(tmp);
    console.log('ok', path.relative(here, path.join(outDir, `${name}-tablet.png`)));
  }
}
await browser.close();
