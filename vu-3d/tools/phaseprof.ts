// Profile only between two PCs (e.g. a phase of the redraw). Usage: phaseprof.ts START END [--turbo]
import * as fs from 'node:fs';
import { ROOT } from './harness.ts';
import { applyPatch } from './patch.ts';
import { boot, keyDown } from './harness.ts';
import { state } from './harness.ts';
const s0 = parseInt(process.argv[2], 16), s1 = parseInt(process.argv[3], 16);
const { spec } = await boot(process.env.SNAP || `${ROOT}/work/vu_disp.szx`);
if (process.argv.includes('--turbo')) applyPatch(spec);
const cyc = new Float64Array(65536), cnt = new Float64Array(65536);
const dbg = state.spec.services.debug;
let on = false, lastPc = -1, lastT = 0, phases = 0;
spec.onTrap = (pc: number) => {
  const t = dbg.tStates;
  if (on && lastPc >= 0) { cyc[lastPc] += t - lastT; cnt[lastPc]++; }
  if (pc === s0) on = true;
  if (pc === s1 && on) { on = false; phases++; }
  lastPc = on ? pc : -1; lastT = t;
  return false;
};
keyDown('Digit6');
for (let f = 0; f < 3000 && phases < 3; f++) spec.runUntil(1);
const rows: [number, number, number][] = []; let tot = 0;
for (let a = 0; a < 65536; a++) if (cnt[a]) { rows.push([a, cyc[a], cnt[a]]); tot += cyc[a]; }
fs.writeFileSync(`${ROOT}/work/phase.json`, JSON.stringify(rows));
console.log('phases', phases, 'avg T', Math.round(tot / phases));
const b = new Map<number, number>();
for (const [a, c] of rows) b.set(a >> 5, (b.get(a >> 5) || 0) + c);
[...b].sort((x, y) => y[1] - x[1]).slice(0, 25).forEach(([k, c]) => console.log((k << 5).toString(16).padStart(4, '0'), Math.round(c / phases).toString().padStart(8), (100 * c / tot).toFixed(1) + '%'));
