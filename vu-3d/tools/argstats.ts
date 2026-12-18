// During a key sequence on the original, count E202/E218 multiplier sizes and E251 divisor sizes.
import { boot, keyDown, keyUp } from './harness.ts';
import { ROOT } from './harness.ts';
const steps = (process.argv[2] || 'p:200,h:4000').split(',').map(s => { const [k, w] = s.split(':'); return { key: 'Key' + k.toUpperCase(), wait: +w }; });
const { spec } = await boot(`${ROOT}/work/vu_disp.szx`);
const cpu: any = spec.cpu;
let mul = 0, mulSmall = 0, mulU = 0, div = 0, div16 = 0, divHi0 = 0;
spec.onTrap = (pc: number) => {
  if (pc === 0xE202) { mul++; const de = cpu.d << 8 | cpu.e; const u = (cpu.d & 0x80) ? (0x10000 - de) & 0xFFFF : de; if (u < 256) mulSmall++; }
  else if (pc === 0xE218) { mulU++; }
  else if (pc === 0xE251) { div++; if ((cpu.b | cpu.c) === 0) div16++; if (cpu.ix === 0) divHi0++; }
  return false;
};
for (const st of steps) { keyDown(st.key); spec.runUntil(4); keyUp(st.key); spec.runUntil(st.wait); }
console.log({ mul, mulSmall, mulU, div, div16, divHi0 });
