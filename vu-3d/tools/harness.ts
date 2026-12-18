// Headless zx84 harness for VU-3D profiling / benchmarking.
// Run from the zx84 checkout so its node_modules resolve (or set ZX84 to it):
//   cd <zx84> && npx tsx <vu-3d>/tools/verify.ts ...
import * as fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as path from 'node:path';
/** This project's folder (the parent of tools/). */
export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))).replace(/\\/g, '/');
const ZX84 = process.env.ZX84 || process.cwd();
/** URL of a file in the zx84 checkout, for import(). */
export const zx = (f: string) => pathToFileURL(path.join(ZX84, f)).href;
const { initMachine, state } = await import(zx('mcp/state.ts'));
const { loadFileInto } = await import(zx('mcp/spectrum-loader.ts'));
const { activeSpectrum } = await import(zx('mcp/concrete.ts'));
export { state };
const { saveSZX } = await import(zx('src/machines/spectrum/snapshots/szx.ts'));
import { writePng } from './png.ts';

export async function boot(snapshot: string) {
  await initMachine('zx48k' as any);
  const spec = activeSpectrum()!;
  const msg = await loadFileInto(spec, snapshot);
  const s = activeSpectrum()!;
  return { spec: s, msg };
}

export function keyEvent(code: string) {
  const key = code.startsWith('Key') ? code.slice(3).toLowerCase() : code.startsWith('Digit') ? code.slice(5) : code;
  return { code, key, shift: code.startsWith('Shift'), ctrl: false, alt: false } as any;
}
export function keyDown(code: string) { state.spec.services.input.keyDown(keyEvent(code)); }
export function keyUp(code: string) { state.spec.services.input.keyUp(keyEvent(code)); }

export function peek(spec: any, a: number) { return spec.memory.readByte(a & 0xffff); }
export function poke(spec: any, a: number, bytes: ArrayLike<number>) {
  for (let i = 0; i < bytes.length; i++) spec.memory.writeByte((a + i) & 0xffff, bytes[i]);
}
export function dump(spec: any, a: number, n: number) {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = peek(spec, a + i);
  return out;
}
export function tStates(): number { return state.spec.services.debug.tStates; }

/** Per-instruction profiler: T-states attributed to each PC. */
export function profile(spec: any) {
  const cyc = new Float64Array(65536);
  const cnt = new Float64Array(65536);
  let lastPc = -1, lastT = 0;
  const dbg = state.spec.services.debug;
  spec.onTrap = (pc: number) => {
    const t = dbg.tStates;
    if (lastPc >= 0) { const d = t - lastT; if (d > 0 && d < 100000) { cyc[lastPc] += d; cnt[lastPc]++; } }
    lastPc = pc; lastT = t;
    return false;
  };
  return { cyc, cnt, stop() { spec.onTrap = null; } };
}

/** Screen bitmap (6144 bytes) + attrs, used to compare renders between versions. */
export function screen(spec: any) { return dump(spec, 0x4000, 6912); }

export function savePng(spec: any, file: string) {
  writePng(file, screen(spec));
}

export async function saveSnap(spec: any, file: string) {
  const data = await saveSZX(spec.cpu, spec.memory, spec.ula.borderColor, spec.model, spec.contention.frameStartTStates, undefined, undefined);
  fs.writeFileSync(file, data);
}
