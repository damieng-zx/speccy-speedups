// Compare original vs turbo RAM at a PC (nth hit within redraw R).
//   npx tsx stagediff.ts script R PC1,PC2,...
import { boot, keyDown, keyUp, dump } from './harness.ts';
import { ROOT } from './harness.ts';
import { applyPatch, PATCH, ORIG, BASE } from './patch.ts';
const script = process.argv[2].split(',').map(k => /^\d$/.test(k) ? 'Digit' + k : 'Key' + k.toUpperCase());
const R = +process.argv[3];
const pcs = process.argv[4].split(',').map(x => parseInt(x, 16));
async function run(p: boolean) {
  const { spec } = await boot(process.env.SNAP || `${ROOT}/work/vu_disp.szx`);
  if (p) applyPatch(spec);
  let k = 0; const snaps: Record<number, Uint8Array> = {};
  keyDown(script[0]);
  spec.onTrap = (pc: number) => {
    if (k === R && pcs.includes(pc) && !snaps[pc]) snaps[pc] = dump(spec, 0x8000, 0x7800);
    if (pc === 0xB35D) { keyUp(script[k]); k++; if (k < script.length && k <= R) keyDown(script[k]); }
    return false;
  };
  for (let f = 0; f < 20000 && k <= R; f++) spec.runUntil(1);
  return snaps;
}
const a = await run(false), b = await run(true);
for (const pc of pcs) {
  const x = a[pc], y = b[pc];
  if (!x || !y) { console.log(pc.toString(16), 'not hit', !!x, !!y); continue; }
  const d: string[] = [];
  for (let i = 0; i < x.length; i++) { const ad = 0x8000 + i; if (ad >= 0xE000 && ad < 0xE134) continue; if (ad >= 0xF8C4) continue; if (ad - BASE < ORIG.length && PATCH[ad - BASE] !== ORIG[ad - BASE]) continue; if (x[i] !== y[i]) d.push(`${ad.toString(16)}:${x[i].toString(16)}/${y[i].toString(16)}`); }
  console.log(pc.toString(16), d.length, d.slice(0, 30).join(' '));
}
