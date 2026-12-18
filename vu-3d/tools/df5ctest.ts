// DF5C (A * E, 8x8 signed with DF69's rounding) over all 65536 inputs, original vs turbo.
import { boot, poke } from './harness.ts';
import { ROOT } from './harness.ts';
import { applyPatch } from './patch.ts';
async function run(p: boolean) {
  const { spec } = await boot(`${ROOT}/work/vu_disp.szx`);
  if (p) applyPatch(spec);
  const cpu: any = spec.cpu; cpu.iff1 = cpu.iff2 = false;
  const out = new Array<string>(65536);
  for (let x = 0; x < 65536; x++) {
    cpu.a = x >> 8; cpu.e = x & 255; cpu.d = 0x11; cpu.b = 0x22; cpu.c = 0x33; cpu.h = 0x44; cpu.l = 0x55;
    cpu.sp = 0xE131; poke(spec, 0xE131, [0x00, 0x5B]); cpu.pc = 0xDF5C;
    let n = 0; while (cpu.pc !== 0x5B00 && n++ < 5000) cpu.step();
    out[x] = [cpu.a, cpu.h, cpu.l].map(v => v.toString(16)).join(' ') + ' | ' + [cpu.b, cpu.c, cpu.d, cpu.e, cpu.f, cpu.ix, cpu.iy].map(v => v.toString(16)).join(' ');
  }
  return out;
}
const a = await run(false), b = await run(true);
let bad = 0, other = 0;
for (let x = 0; x < 65536; x++) {
  const [ua, ra] = a[x].split(' | '), [ub, rb] = b[x].split(' | ');
  if (ua !== ub) { if (bad < 5) console.log('A,E', (x >> 8).toString(16), (x & 255).toString(16), 'orig', a[x], 'turbo', b[x]); bad++; }
  else if (ra !== rb) other++;
}
console.log('DF5C 65536 inputs: A/H/L mismatches', bad, '; other registers differ in', other);
