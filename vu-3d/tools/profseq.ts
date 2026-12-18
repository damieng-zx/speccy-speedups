// Profile while running a key sequence: "p:200,h:4000" (key:frames). Prints SP at the end.
import * as fs from 'node:fs';
import { ROOT } from './harness.ts';
import { applyPatch } from './patch.ts';
import { boot, keyDown, keyUp, profile } from './harness.ts';
import { state } from './harness.ts';
const steps = process.argv[2].split(',').map(s => { const [k, w] = s.split(':'); return { key: /^\d$/.test(k) ? 'Digit' + k : 'Key' + k.toUpperCase(), wait: +w }; });
const { spec } = await boot(process.env.SNAP || `${ROOT}/work/vu_disp.szx`);
if (process.argv.includes('--turbo')) applyPatch(spec);
let p: any = null;
steps.forEach((st, i) => {
  if (i === steps.length - 1) p = profile(spec);
  keyDown(st.key); spec.runUntil(4); keyUp(st.key); spec.runUntil(st.wait);
});
p.stop();
const r = (state.spec as any).cpu ?? (spec as any).cpu;
console.log('SP', r?.sp?.toString(16), 'PC', r?.pc?.toString(16));
const rows: [number, number, number][] = []; let total = 0;
for (let a = 0; a < 65536; a++) if (p.cyc[a]) { rows.push([a, p.cyc[a], p.cnt[a]]); total += p.cyc[a]; }
fs.writeFileSync(`${ROOT}/work/prof_seq.json`, JSON.stringify(rows));
const b = new Map<number, number>();
for (const [a, c] of rows) b.set(a >> 6, (b.get(a >> 6) || 0) + c);
console.log('total T', total);
[...b].sort((x, y) => y[1] - x[1]).slice(0, 24).forEach(([k, c]) => console.log((k << 6).toString(16).padStart(4, '0'), (100 * c / total).toFixed(1) + '%'));
