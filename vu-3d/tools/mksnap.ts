// Make a snapshot after N redraws of a key sequence (original code). Usage: mksnap.ts out.szx m,m,m,m
import { boot, keyDown, keyUp, saveSnap } from './harness.ts';
import { ROOT } from './harness.ts';
const out = process.argv[2];
const keys = process.argv[3].split(',').map(k => /^\d$/.test(k) ? 'Digit' + k : 'Key' + k.toUpperCase());
const { spec } = await boot(process.argv[4] || `${ROOT}/work/vu_disp.szx`);
let k = 0, stopAt = false;
keyDown(keys[0]);
spec.onTrap = (pc: number) => {
  if (pc === 0xB35D) { keyUp(keys[k]); k++; if (k < keys.length) keyDown(keys[k]); else { stopAt = true; } }
  return false;
};
for (let f = 0; f < 20000 && !stopAt; f++) spec.runUntil(1);
spec.onTrap = null;
spec.runUntil(5);
await saveSnap(spec, out);
console.log('saved', out, 'after', k, 'redraws');
