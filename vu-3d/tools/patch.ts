import * as fs from 'node:fs';
import { ROOT } from './harness.ts';
import { poke } from './harness.ts';
export const ORIG = fs.readFileSync(`${ROOT}/orig/sideA/blk07.bin`);
export const PATCH = fs.readFileSync(`${ROOT}/build/vu3d_c.bin`);
export const BASE = 31501;
/** Poke every byte where the turbo build differs from the original code block. */
export function applyPatch(spec: any) {
  for (let i = 0; i < PATCH.length; i++)
    if (i >= ORIG.length || PATCH[i] !== ORIG[i]) poke(spec, BASE + i, [PATCH[i]]);
}
