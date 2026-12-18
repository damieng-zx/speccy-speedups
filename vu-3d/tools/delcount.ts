import { applyPatch } from './patch.ts';
import { boot, keyDown, keyUp } from './harness.ts';
const DEL = parseInt(process.argv[2], 16);
const { spec } = await boot(process.env.SNAP!);
applyPatch(spec);
const keys = (process.argv[3] || 'KeyM,KeyM,KeyF,KeyF,KeyF,KeyF').split(',');
let del = 0, k = 0, red = 0;
keyDown(keys[0]);
spec.onTrap = (pc: number) => {
  if (pc === DEL) del++;
  if (pc === 0xB35D) { console.log('redraw', red++, keys[k], 'hits', del, 'dist', (spec.memory.readByte(0xB027) | spec.memory.readByte(0xB028) << 8).toString(16)); del = 0; keyUp(keys[k]); k++; if (k < keys.length) keyDown(keys[k]); }
  return false;
};
for (let f = 0; f < 20000 && k < keys.length; f++) spec.runUntil(1);
