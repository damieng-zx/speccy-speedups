// Show what each key changes among the view variables (B000-B060) after one redraw.
import { boot, keyDown, keyUp, dump } from './harness.ts';
import { ROOT } from './harness.ts';
const keys = (process.argv[2] || 'f,r,n,m,b,d,z,x,c,v,q,a,o,p,i,u,9,0,1,2,3,4').split(',');
for (const k0 of keys) {
  const key = /^\d$/.test(k0) ? 'Digit' + k0 : 'Key' + k0.toUpperCase();
  const { spec } = await boot(process.env.SNAP || `${ROOT}/work/vu_disp.szx`);
  const before = dump(spec, 0xB000, 0x60);
  let done = false;
  keyDown(key);
  spec.onTrap = (pc: number) => { if (pc === 0xB35D) done = true; return false; };
  for (let f = 0; f < 400 && !done; f++) spec.runUntil(1);
  keyUp(key);
  const after = dump(spec, 0xB000, 0x60);
  const d: string[] = [];
  for (let i = 0; i < 0x60; i++) if (before[i] !== after[i]) d.push(`${(0xB000 + i).toString(16)}:${before[i].toString(16)}>${after[i].toString(16)}`);
  console.log(k0, done ? 'redraw' : 'no-redraw', d.filter(x => !/^b00[0-9a-f]|^b01|^b02[0-3]/.test(x)).join(' '));
}
