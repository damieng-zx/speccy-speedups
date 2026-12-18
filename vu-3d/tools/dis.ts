// Annotated disassembly: lists executed instructions with exec count and % of T-states.
import * as fs from 'node:fs';
import { ROOT } from './harness.ts';
import { zx } from './harness.ts';
const { disasmOne } = await import(zx('src/debug/z80/disasm.ts'));
import { applyPatch } from './patch.ts';
import { boot, dump } from './harness.ts';
const [from, to] = [parseInt(process.argv[2], 16), parseInt(process.argv[3], 16)];
const prof: [number, number, number][] = JSON.parse(fs.readFileSync((process.argv[4] && process.argv[4]!=='-' ? process.argv[4] : '') || `${ROOT}/work/prof.json`, 'utf8'));
const cyc = new Map(prof.map(r => [r[0], r])); let total = 0; prof.forEach(r => total += r[1]);
const { spec } = await boot((process.argv[5] && process.argv[5]!=='-' ? process.argv[5] : '') || `${ROOT}/work/vu_disp.szx`);
if (process.argv.includes('--turbo')) applyPatch(spec);
const mem = dump(spec, 0, 65536);
let a = from, gap = false;
while (a < to) {
  const r = cyc.get(a);
  const l: any = disasmOne(mem, a);
  const txt = String(l.text ?? l.mnemonic ?? '').replace(/<[^>]+>/g, '');
  if (r || process.argv.includes('--all')) {
    if (gap) console.log('        ...'); gap = false;
    const bytes = Array.from(mem.slice(a, a + l.length)).map(x => x.toString(16).padStart(2, '0')).join('');
    console.log(`${a.toString(16).padStart(4, '0')}  ${bytes.padEnd(10)} ${txt.padEnd(22)} ${r ? String(r[2]).padStart(8) + ' ' + (100 * r[1] / total).toFixed(2).padStart(6) + '%' : ''}`);
  } else gap = true;
  a += l.length || 1;
}
