// Phase timing of one DISPLAY redraw (rotate key held). Usage: bench.ts [snapshot] [patch.bin@addr ...]
import { applyPatch } from './patch.ts';
import { ROOT } from './harness.ts';
import { boot, keyDown, keyUp, tStates, savePng, screen, poke } from './harness.ts';
import * as fs from 'node:fs';
import { state } from './harness.ts';
const snap = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : `${ROOT}/work/vu_disp.szx`;
const { spec } = await boot(snap);
if (process.argv.includes('--turbo')) applyPatch(spec);
for (const p of process.argv.slice(3).filter(x => !x.startsWith('--'))) { const [f, a] = p.split('@'); poke(spec, parseInt(a, 16), fs.readFileSync(f)); }
const marks: Record<number, string> = { 0xb344: 'start', 0xb347: 'B5EF xform', 0xb34a: 'B70E', 0xb34d: 'B555 proj', 0xb350: 'BA5D clip', 0xb353: 'B360 lines', 0xb356: 'B4B7 cls', 0xb35a: 'DDE0', 0xb35d: 'B3D6 draw' };
const dbg = state.spec.services.debug;
let cur: string | null = null, t0 = 0, redraws = 0; const acc: Record<string, number> = {}; let start = 0; const totals: number[] = [];
let shots: Uint8Array[] = [];
spec.onTrap = (pc: number) => {
  const m = marks[pc];
  if (m) {
    const t = dbg.tStates;
    if (m === 'start') { start = t; }
    else if (cur) acc[m] = (acc[m] || 0) + (t - t0);
    cur = m; t0 = t;
    if (m === 'B3D6 draw') { redraws++; totals.push(t - start); shots.push(screen(spec)); cur = null; }
  }
  return false;
};
keyDown('Digit6');
let frames = 0;
while (redraws < 3 && frames < 2000) { spec.runUntil(1); frames++; }
keyUp('Digit6');
// measure: the 2nd and 3rd redraws (first may start mid-way)
console.log('redraws', redraws, 'per-redraw T:', totals.join(', '));
for (const [k, v] of Object.entries(acc)) console.log(k.padEnd(12), Math.round(v / redraws).toString().padStart(9));
fs.writeFileSync(`${ROOT}/work/bench_screens.bin`, Buffer.concat(shots.map(s => Buffer.from(s))));
savePng(spec, `${ROOT}/shots/bench.png`);
