// Call E202 (multiply) and E251 (divide) directly with random inputs in the
// original and the patched code; compare every register, flags and E200.
import { boot, poke, peek } from './harness.ts';
import { ROOT } from './harness.ts';
import { applyPatch } from './patch.ts';
import * as fs from 'node:fs';
// The new multiply's E218-equivalent entry, from the listing.
const MUL_U = parseInt(/^\s*\d+\s+([0-9A-F]{4})\s+mul16_u:/m.exec(fs.readFileSync(`${ROOT}/build/turbo.lst`, 'utf8'))![1], 16);
const N = +(process.argv[2] || 20000);
let seed = 12345;
const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) >>> 8;
const pick16 = () => { const r = rnd() % 8; const v = rnd() & 0xFFFF; return r === 0 ? 0 : r === 1 ? 0x8000 : r === 2 ? 0xFFFF : r === 3 ? (v & 0xFF) : r === 4 ? (0x10000 - (v & 0xFF)) & 0xFFFF : v; };
const cases: number[][] = [];
for (let i = 0; i < N; i++) cases.push([pick16(), pick16(), pick16(), pick16(), rnd() & 0xFF, rnd() & 0xFFFF, rnd() & 0xFFFF]);
async function run(patched: boolean, entry: number) {
  if (patched && entry === 0xE218) entry = MUL_U;
  const { spec } = await boot(process.env.SNAP || `${ROOT}/work/vu_disp.szx`);
  if (patched) applyPatch(spec);
  const cpu: any = spec.cpu; cpu.iff1 = cpu.iff2 = false;
  const out: string[] = [];
  for (const [bc, de, ix, iy, f, bc_, hl_] of cases) {
    cpu.b = bc >> 8; cpu.c = bc & 255; cpu.d = de >> 8; cpu.e = de & 255; cpu.ix = ix; cpu.iy = iy; cpu.f = f; cpu.a = 0x5A; cpu.h = 0x12; cpu.l = 0x34;
    cpu.b_ = bc_ >> 8; cpu.c_ = bc_ & 255; cpu.h_ = hl_ >> 8; cpu.l_ = hl_ & 255; cpu.d_ = 0x77; cpu.e_ = 0x66;
    cpu.sp = 0xE131; poke(spec, 0xE131, [0x00, 0x5B]); cpu.pc = entry;
    let n = 0; while (cpu.pc !== 0x5B00 && n++ < 200000) cpu.step();
    const r = [cpu.a, cpu.f, cpu.b, cpu.c, cpu.d, cpu.e, cpu.h, cpu.l, cpu.ix, cpu.iy, cpu.sp, cpu.b_, cpu.c_, cpu.d_, cpu.e_, cpu.h_, cpu.l_, peek(spec, 0xE200), peek(spec, 0xE201), peek(spec, 0xE12F), peek(spec, 0xE130)];
    out.push(r.map(x => x.toString(16)).join(' '));
  }
  return out;
}
for (const [name, entry] of [['mul E202', 0xE202], ['mul E218', 0xE218], ['div E251', 0xE251]] as const) {
  const a = await run(false, entry), b = await run(true, entry);
  let bad = 0;
  for (let i = 0; i < N; i++) if (a[i] !== b[i]) { if (bad < 5) console.log(name, 'case', cases[i].map(x => x.toString(16)).join(' '), '\n  orig ', a[i], '\n  turbo', b[i]); bad++; }
  console.log(name, N, 'cases, mismatches', bad);
}
