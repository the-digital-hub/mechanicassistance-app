// Removes the "We kept what you had entered" banner from a raw capture by moving the content under it up (iPad 2064x2752).
// Usage: node fix-draft-banner.mjs <file.png>
import fs from 'node:fs';
import { PNG } from 'pngjs';

const SHIFT = 173; // 80 pt * 2.168 (the banner plus its gap)
const FROM = 400;  // first row below the banner
const TO = 2190;   // where the floating footer's fade starts (it stays where it is)
const BLANK = 1950; // a row of plain page background

for (const p of process.argv.slice(2)) {
  const png = PNG.sync.read(fs.readFileSync(p));
  const w = png.width, rowBytes = w * 4;
  const buf = png.data;
  for (let y = FROM; y < TO; y++) {
    buf.copy(buf, (y - SHIFT) * rowBytes, y * rowBytes, (y + 1) * rowBytes);
  }
  for (let y = TO - SHIFT; y < TO; y++) {
    buf.copy(buf, y * rowBytes, BLANK * rowBytes, (BLANK + 1) * rowBytes);
  }
  fs.writeFileSync(p, PNG.sync.write(png));
  console.log('fixed', p);
}
