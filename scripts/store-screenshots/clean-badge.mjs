// Quita la campana con el globo rojo de notificaciones del encabezado de las capturas crudas (no toca la cuenta).
import fs from 'node:fs'; import path from 'node:path'; import { PNG } from 'pngjs';
const dir = process.argv[2]; const BG = [246, 248, 252];
for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.png'))) {
  const p = path.join(dir, f); const png = PNG.sync.read(fs.readFileSync(p));
  if (png.width > 1500) { // iPad: copy the header colour from the left of the bell, row by row
    for (let y = 60; y < 210; y++) {
      const src = (y * png.width + 1895) * 4;
      for (let x = 1905; x < 2045; x++) { const i = (y * png.width + x) * 4; png.data[i] = png.data[src]; png.data[i+1] = png.data[src+1]; png.data[i+2] = png.data[src+2]; }
    }
    for (let y = 2660; y < 2752; y++) { // the simulator's loading arc in the bottom-right corner
      const src = (y * png.width + 1985) * 4;
      for (let x = 1995; x < 2064; x++) { const i = (y * png.width + x) * 4; png.data[i] = png.data[src]; png.data[i+1] = png.data[src+1]; png.data[i+2] = png.data[src+2]; }
    }
    fs.writeFileSync(p, PNG.sync.write(png)); continue;
  }
  for (let y = 150; y < 268; y++) for (let x = 1105; x < 1275; x++) {
    const i = (y * png.width + x) * 4;
    png.data[i] = BG[0]; png.data[i+1] = BG[1]; png.data[i+2] = BG[2];
  }
  fs.writeFileSync(p, PNG.sync.write(png));
}
