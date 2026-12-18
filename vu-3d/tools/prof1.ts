import * as fs from 'node:fs';
import { ROOT } from './harness.ts';
import { applyPatch } from './patch.ts';
import { boot, keyDown, keyUp, profile, tStates, savePng } from './harness.ts';
const key = process.argv[2] || 'Digit6', frames = +(process.argv[3] || 300);
const { spec, msg } = await boot(`${ROOT}/work/vu_disp.szx`);
console.log(msg);
if (process.argv.includes('--turbo')) applyPatch(spec);
const p = profile(spec);
keyDown(key);
const t0 = tStates();
spec.runUntil(frames);
keyUp(key);
console.log('T', tStates() - t0);
p.stop();
savePng(spec, `${ROOT}/shots/prof.png`);
const rows: [number, number, number][] = [];
let total = 0;
for (let a = 0; a < 65536; a++) if (p.cyc[a]) { rows.push([a, p.cyc[a], p.cnt[a]]); total += p.cyc[a]; }
fs.writeFileSync((process.argv.includes('--turbo') ? `${ROOT}/work/prof_t.json` : `${ROOT}/work/prof.json`), JSON.stringify(rows));
// coarse buckets of 64 bytes
const b = new Map<number, number>();
for (const [a, c] of rows) b.set(a >> 6, (b.get(a >> 6) || 0) + c);
[...b].sort((x, y) => y[1] - x[1]).slice(0, 30).forEach(([k, c]) => console.log((k << 6).toString(16).padStart(4, '0'), (100 * c / total).toFixed(1) + '%'));
