import { boot, keyDown, dump } from './harness.ts';
import { ROOT } from './harness.ts';
import { applyPatch } from './patch.ts';
const { spec } = await boot(`${ROOT}/work/vu_disp.szx`);
if (process.argv.includes('--turbo')) applyPatch(spec);
let done = false;
spec.onTrap = (pc: number) => {
  if (!done && pc === 0xBA5D) {
    done = true;
    const m = dump(spec, 0, 65536);
    const last = m[0x874A] | (m[0x874B] << 8);
    const s16 = (a: number) => { const v = m[a] | (m[a + 1] << 8); return v >= 0x8000 ? v - 0x10000 : v; };
    const pts: string[] = [];
    let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
    for (let o = 0; o <= last; o += 6) { const x = s16(0x874C + o), y = s16(0x874E + o), z = s16(0x8750 + o); mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mny = Math.min(mny, y); mxy = Math.max(mxy, y); if (o < 60) pts.push(`(${x},${y},${z})`); }
    console.log('last', last, 'poly', m[0x9884] | (m[0x9885] << 8), 'x', mnx, mxx, 'y', mny, mxy); console.log(pts.join(' '));
  }
  return false;
};
keyDown('Digit6');
for (let f = 0; f < 300 && !done; f++) spec.runUntil(1);
