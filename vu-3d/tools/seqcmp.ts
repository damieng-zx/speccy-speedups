// Run original and turbo through key steps with fixed waits; compare screen and
// RAM after each step and report when the screen last changed (render time).
//   npx tsx seqcmp.ts "p:300,h:3000,s:200,a:100,c:100,h:3000"   (key:waitFrames)
import { boot, keyDown, keyUp, dump, screen } from './harness.ts';
import { ROOT } from './harness.ts';
import { applyPatch, PATCH, ORIG, BASE } from './patch.ts';
import { writePng } from './png.ts';
const steps = process.argv[2].split(',').map(s => { const [k, w] = s.split(':'); return { key: /^\d$/.test(k) ? 'Digit' + k : 'Key' + k.toUpperCase(), wait: +w }; });
async function run(p: boolean) {
  const { spec } = await boot(process.env.SNAP || `${ROOT}/work/vu_disp.szx`);
  if (p) applyPatch(spec);
  const out: { scr: Uint8Array; ram: Uint8Array; settle: number }[] = [];
  for (const st of steps) {
    keyDown(st.key); spec.runUntil(4); keyUp(st.key);
    let prev = screen(spec), settle = 4;
    for (let f = 0; f < st.wait; f++) {
      spec.runUntil(1);
      const s = screen(spec);
      let same = true; for (let i = 0; i < 6144; i++) if (s[i] !== prev[i]) { same = false; break; }
      if (!same) { settle = f + 5; prev = s; }
    }
    out.push({ scr: screen(spec), ram: dump(spec, 0x5b00, 0x10000 - 0x5b00), settle });
  }
  return out;
}
const a = await run(false), b = await run(true);
let bad = 0;
steps.forEach((st, i) => {
  let d = 0; for (let j = 0; j < 6912; j++) if (a[i].scr[j] !== b[i].scr[j]) d++;
  const rd: string[] = [];
  for (let j = 0; j < a[i].ram.length; j++) {
    const ad = 0x5b00 + j;
    if (ad >= 0xF8C4 || (ad >= 0xE102 && ad < 0xE134)) continue;
    if (ad - BASE >= 0 && ad - BASE < ORIG.length && PATCH[ad - BASE] !== ORIG[ad - BASE]) continue;
    if (ad < 0x5CCB) continue;   // system variables (FRAMES etc.)
    if (a[i].ram[j] !== b[i].ram[j]) rd.push(ad.toString(16));
  }
  console.log(`step ${i} ${st.key.padEnd(7)} settle orig ${String(a[i].settle).padStart(5)} turbo ${String(b[i].settle).padStart(5)} frames  x${(a[i].settle / b[i].settle).toFixed(2)}  screen-diff=${d}${rd.length ? ' ram-diff=' + rd.length + ' [' + rd.slice(0, 10).join(' ') + ']' : ''}`);
  writePng(`${ROOT}/shots/seq${i}_orig.png`, a[i].scr);
  if (d) writePng(`${ROOT}/shots/seq${i}_turbo.png`, b[i].scr);
  if (d || rd.length) bad++;
});
console.log('mismatching steps', bad);
