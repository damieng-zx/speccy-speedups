// Record every read/write in a memory range while the original runs a key script.
//   SNAP=... npx tsx watch.ts START END "6,7,m,..." [--turbo]
import { applyPatch } from './patch.ts';
import { ROOT } from './harness.ts';
import { boot, keyDown, keyUp } from './harness.ts';
const s0 = parseInt(process.argv[2], 16), s1 = parseInt(process.argv[3], 16);
const keys = (process.argv[4] || '6,7,8,5,m,n,f,r').split(',').map(k => /^\d$/.test(k) ? 'Digit' + k : 'Key' + k.toUpperCase());
const { spec } = await boot(process.env.SNAP || `${ROOT}/work/vu_disp.szx`);
if (process.argv.includes('--turbo')) applyPatch(spec);
const hits = new Map<string, number>();
spec.memWatchpoints.push({ start: s0, end: s1, mode: 'rw' });
spec.recordMemWatch = (addr: number, _v: number, dir: string) => {
  if (addr < s0 || addr > s1) return;
  const k = `${dir} ${addr.toString(16)} pc=${spec.insnPc.toString(16)}`;
  hits.set(k, (hits.get(k) || 0) + 1);
};
let k = 0;
keyDown(keys[0]);
spec.onTrap = (pc: number) => {
  if (pc === 0xB35D) { keyUp(keys[k]); k++; if (k < keys.length) keyDown(keys[k]); }
  return false;
};
for (let f = 0; f < 20000 && k < keys.length; f++) spec.runUntil(1);
console.log('redraws', k, 'distinct accesses', hits.size);
[...hits].slice(0, 60).forEach(([a, n]) => console.log(a, n));
