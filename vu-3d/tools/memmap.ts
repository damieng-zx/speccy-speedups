// Track which RAM bytes are written/read during N frames of rotation, and report untouched runs.
import { boot, keyDown, keyUp, dump } from './harness.ts';
import { ROOT } from './harness.ts';
const { spec } = await boot(`${ROOT}/work/vu_disp.szx`);
const touched = new Uint8Array(65536);
const mem = spec.memory as any;
const rb = mem.readByte.bind(mem), wb = mem.writeByte.bind(mem);
const before = dump(spec, 0, 65536);
// sample memory before/after rotation frames instead of hooking (hooks may be bypassed by fast paths)
keyDown('Digit6'); spec.runUntil(400); keyUp('Digit6');
const after = dump(spec, 0, 65536);
for (let a = 0x5b00; a < 65536; a++) if (before[a] !== after[a]) touched[a] = 1;
// runs of untouched constant bytes (zero or same)
let s = -1;
const runs: string[] = [];
for (let a = 0x7a00; a <= 65536; a++) {
  const z = a < 65536 && !touched[a] && after[a] === 0;
  if (z && s < 0) s = a;
  if (!z && s >= 0) { if (a - s >= 64) runs.push(`${s.toString(16)}-${(a - 1).toString(16)} (${a - s})`); s = -1; }
}
console.log('zero runs >=64 untouched:', runs.join('  '));
// written ranges
let ws = -1; const wr: string[] = [];
for (let a = 0x5b00; a <= 65536; a++) { const t = a < 65536 && touched[a]; if (t && ws < 0) ws = a; if (!t && ws >= 0) { if (a - ws > 8) wr.push(`${ws.toString(16)}-${(a - 1).toString(16)}`); ws = -1; } }
console.log('changed ranges:', wr.join(' '));
