// Diff RAM across one call of routine at ENTRY (returning to RET addr), during a rotate redraw.
import { boot, keyDown, dump } from './harness.ts';
import { ROOT } from './harness.ts';
const entry = parseInt(process.argv[2], 16), ret = parseInt(process.argv[3], 16), nth = +(process.argv[4] || 1);
const { spec } = await boot(`${ROOT}/work/vu_disp.szx`);
let before: Uint8Array | null = null, seen = 0, done = false;
spec.onTrap = (pc: number) => {
  if (done) return false;
  if (pc === entry && !before) { seen++; if (seen === nth) before = dump(spec, 0, 65536); }
  else if (pc === ret && before) {
    const after = dump(spec, 0, 65536); done = true;
    let s = -1; const out: string[] = [];
    for (let a = 0x5b00; a <= 65536; a++) {
      const d = a < 65536 && before[a] !== after[a];
      if (d && s < 0) s = a;
      if (!d && s >= 0) { out.push(`${s.toString(16)}-${(a - 1).toString(16)}`); s = -1; }
    }
    console.log('changed:', out.join(' '));
    for (const r of out.slice(0, 40)) { const [x, y] = r.split('-').map(v => parseInt(v, 16)); if (y - x < 12) console.log(r, Array.from(before.slice(x, y + 1)).map(v=>v.toString(16)).join(' '), '->', Array.from(after.slice(x, y + 1)).map(v=>v.toString(16)).join(' ')); }
  }
  return false;
};
keyDown('Digit6');
for (let f = 0; f < 400 && !done; f++) spec.runUntil(1);
