// paperboat: print an ASCII map of the sea world around the start. node scripts/sea-map.mjs [seed] [radiusCells]
import { createSeaGen, registerSeaModel } from '../src/world/seagen.js';
registerSeaModel(null);
const seed = +(process.argv[2] ?? 7); const R = +(process.argv[3] ?? 24);
const g = createSeaGen({ seed });
let land = 0; let coast = 0; let n = 0;
const rows = [];
for (let z = -R; z <= R; z++) {
  let row = '';
  for (let x = -R; x <= R; x++) {
    const c = g.get(x, z); n++;
    const f = g.field(x * 2, z * 2);
    if (x === 0 && z === 0) row += '@';
    else if (c.model !== 'sea') { land++; row += c.model.includes('house') || c.model === 'church' || c.model === 'manor' ? 'H' : c.model === 'windmill' ? 'W' : c.model.startsWith('desert') ? 'd' : c.model.startsWith('snow') ? 's' : c.model.includes('forest') || c.model.includes('pines') || c.model === 'grove' ? 'T' : '#'; }
    else if (f > 0) { coast++; row += ':'; }
    else row += f > -1.5 ? '~' : ' ';
  }
  rows.push(row);
}
console.log(rows.join('\n'));
console.log(`seed ${seed}: island tiles ${(100 * land / n).toFixed(1)}%  beach-only cells ${(100 * coast / n).toFixed(1)}%  start field ${g.field(0, 0).toFixed(2)}  isSea(0,0) ${g.isSea(0, 0)}`);
