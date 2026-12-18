// Runs the original and the patched VU-3D on the same scripted input and
// compares the screen (and RAM) after every redraw. Also reports T-states.
//   npx tsx verify.ts [script] [--ram]
// script: comma-separated keys, one per redraw (e.g. "6,6,7,m,m,n").
import * as fs from 'node:fs';
import { ROOT } from './harness.ts';
import { boot, keyDown, keyUp, poke, dump, tStates, screen } from './harness.ts';
import { writePng } from './png.ts';
import { applyPatch, PATCH, ORIG, BASE } from './patch.ts';

const SNAP = process.env.SNAP ?? `${ROOT}/work/vu_disp.szx`;
const args = process.argv.slice(2);
const script = (args.find(a => !a.startsWith('--')) ?? '6,6,6,7,7,8,5,m,m,m,m,6,7,n,n,n,6,8,f,f,f,f,r,r,r,r,r,6,7')
  .split(',').map(k => /^\d$/.test(k) ? 'Digit' + k : 'Key' + k.toUpperCase());
const END = 0xB35D;          // a redraw has just been drawn (before key poll)


async function run(patched: boolean) {
  const { spec } = await boot(SNAP);
  if (patched) applyPatch(spec);
  const shots: Uint8Array[] = [], rams: Uint8Array[] = [], times: number[] = [];
  let k = 0, last = tStates();
  keyDown(script[0]);
  spec.onTrap = (pc: number) => {
    if (pc === END) {
      const t = tStates(); times.push(t - last); last = t;
      shots.push(screen(spec)); rams.push(dump(spec, 0x5b00, 0x10000 - 0x5b00));
      keyUp(script[k]); k++;
      if (k < script.length) keyDown(script[k]);
    }
    return false;
  };
  for (let f = 0; f < 60000 && k < script.length; f++) spec.runUntil(1);
  spec.onTrap = null;
  return { shots, rams, times };
}

const a = await run(false);
const b = await run(true);
let bad = 0;
const n = Math.min(a.shots.length, b.shots.length);
for (let i = 0; i < n; i++) {
  const sa = a.shots[i], sb = b.shots[i];
  let d = 0; for (let j = 0; j < 6912; j++) if (sa[j] !== sb[j]) d++;
  let rd: string[] = [];
  if (args.includes('--ram')) {
    const ra = a.rams[i], rb = b.rams[i];
    for (let j = 0; j < ra.length; j++) {
      const addr = 0x5b00 + j;
      if (addr >= 0xF8C4) continue;                         // turbo code and free top
      if (addr >= 0xE000 && addr < 0xE134) continue;      // stack (below SP=E133)
      if (j + 0x5b00 - BASE >= 0 && j + 0x5b00 - BASE < ORIG.length && PATCH[j + 0x5b00 - BASE] !== ORIG[j + 0x5b00 - BASE]) continue; // hook bytes
      if (ra[j] !== rb[j]) rd.push(addr.toString(16));
    }
  }
  const sp = (a.times[i] / b.times[i]).toFixed(2);
  console.log(`redraw ${String(i).padStart(2)} key=${script[i].padEnd(7)} orig=${String(a.times[i]).padStart(8)} turbo=${String(b.times[i]).padStart(8)} x${sp}  screen-diff=${d}${rd.length ? '  ram-diff=' + rd.length + ' [' + rd.slice(0, 12).join(' ') + ']' : ''}`);
  if (d || rd.length) {
    bad++;
    if (bad <= 3) {
      writePng(`${ROOT}/shots/diff${i}_orig.png`, sa);
      writePng(`${ROOT}/shots/diff${i}_turbo.png`, sb);
    }
  }
}
const ta = a.times.slice(1, n).reduce((x, y) => x + y, 0), tb = b.times.slice(1, n).reduce((x, y) => x + y, 0);
console.log(`\n${n} redraws compared (orig ${a.shots.length}, turbo ${b.shots.length}); mismatches: ${bad}`);
console.log(`average T-states per redraw (excluding first): orig ${Math.round(ta / (n - 1))}, turbo ${Math.round(tb / (n - 1))}, speed-up x${(ta / tb).toFixed(2)}`);
writePng(`${ROOT}/shots/last_turbo.png`, b.shots[n - 1]);
writePng(`${ROOT}/shots/last_orig.png`, a.shots[n - 1]);
