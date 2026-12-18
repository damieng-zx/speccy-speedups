# VU-3D Turbo

A speed patch for **VU-3D** (Psion, 1982) for the 48K ZX Spectrum. The program
and figures are unchanged. Only the machine code that turns, projects, clips
and draws the figure has been replaced with faster code that gives **the same
result**: the same pixels and the same memory contents as the original after
every redraw.

Tapes: `dist/VU-3D Turbo - Side A.tzx` (the program) and
`dist/VU-3D Turbo - Side B.tzx` (the example figure). They load exactly like
the originals.

![VU-3D Turbo in DISPLAY mode with the example figure](screenshot.png)

## How much faster

T-states per redraw, original against turbo, measured in the zx84 emulator.

| Scene | Original | Turbo | Speed-up |
|---|---|---|---|
| DISPLAY, turning the example figure | 8.39M | 2.41M | **×3.5** |
| DISPLAY, mixed script (turn, magnify, near/far) | 9.08M avg | 3.28M avg | **×2.8** |
| DISPLAY, magnified so the figure is clipped at the screen edge | 9.74M avg | 3.96M avg | **×2.5** |
| DISPLAY, eye moved into the figure (eye-plane clipping) | 10.45M avg | 5.34M avg | **×2.0** |
| PICTURE, hidden line (time to finish the picture) | 79 s | 50 s | **×1.6** |
| PICTURE, shade with light above centre | 45 s | 30 s | **×1.5** |

A plain redraw goes from about 2.4 seconds to about 0.7 seconds on a real
Spectrum.

## What was changed

All patches are in `src/turbo.asm`, and `src/line.inc` comes from `tools/gen_line.py`.

| Original | What it did | Replacement |
|---|---|---|
| B5FF | rotate each point with 9 calls to the general 8×16 multiply | matrix copied into the code as immediates, unrolled multiply with the same rounding |
| B57A | perspective: 16×16 multiply then a 32/32 divide, ~400 T per bit | unsigned multiply and a 32/16 divide (the 32/32 divide is kept for the rare case it is needed) |
| CE90 | line drawing through a plot vector, one call per pixel | Bresenham loops with the plot mode (OR, XOR, erase) patched into the loop; other plot vectors still use the original |
| BA5D, B6ED | four clip passes, each walking every polygon | when every point is inside, one copy of the list instead of the passes |
| B70E | copy the polygon list one vertex at a time, clipping at the eye plane | when no vertex is behind the eye, one block copy |
| BAAF | delete clipped points by shifting the whole array for each one | one pass |
| B893 | point index by subtracting 6 in a loop | division by 6 |
| E202 | signed 16×16 multiply (used by hidden line and shade), 16 steps on a memory word | shift-add in registers, 8 steps when the multiplier is below 256 (nearly always) |
| DF5C | the matrix builder's 8×8 multiply | the same rounding through the rotation's multiply, freeing space for the divide |
| E251 | 32/32 divide with its remainder on the stack | remainder in the alternate registers |

Each replacement leaves memory, and the registers and flags that later code
reads, as the original leaves them, including odd cases:
- the multiply negates both operands when DE is negative, and leaves FFFE or 0 in E200;
- the divide keeps a step whose subtraction borrows but gives zero;
- the compaction leaves copies of the last point in the freed slots.

The new code lives in memory the program never uses: F8C4–FFFF (the
program's own UDGs are at 7B0D) and the parts of the original code that the
patches made dead.

## How it was checked

`tools/verify.ts` runs the original and the turbo code side by side in the
zx84 emulator on a script of key presses. After every redraw it compares the
screen and all RAM from 5B00 to F8C3, except the stack. Every script here gives
0 differences:
- turning, magnifying, reducing, near and far from the example figure;
- a magnified view clipped at the screen edge;
- moving the eye into the figure and out again.

`tools/unittest.ts` calls the new multiply (both its entries) and divide
directly with 20,000 random inputs each, edge values such as 8000 and FFFF
included. It compares every register, the flags, the E200 word and the stack
slot each leaves, and finds 0 differences. `tools/df5ctest.ts` runs the
matrix builder's multiply over all 65,536 inputs, with 0 differences in the
registers its caller reads.

`tools/seqcmp.ts` drives the PICTURE menu through BASIC and compares the
finished screen and memory. The run goes hidden line, shade, back to DISPLAY,
turning, then hidden line again. The screens match at every step. The only
memory difference is a few bytes at 7AE5–7AEC: dead stack below the stack
pointer, because the new divide saves two registers there.

## Building

You need [sjasmplus](https://github.com/z00m128/sjasmplus), Python 3 and the
original VU-3D tapes, which are not in this repository. Put
`Vu-3D - Side A.tzx` and `Vu-3D - Side B.tzx` in `orig/`, then:

```
python tools/tzx.py "orig/Vu-3D - Side A.tzx" orig/sideA
python tools/gen_line.py
cd src && sjasmplus --nologo --lst=../build/turbo.lst turbo.asm && cd ..
python tools/mktzx.py
```

`tools/tzx.py` pulls the tape's blocks out, and the patch is assembled over
the original code block (`orig/sideA/blk07.bin`). `tools/mktzx.py` writes the
two turbo tapes to `dist/`.

## Testing

The tests run in the [zx84](https://github.com/damieng-zx/zx84) emulator, so you
need a zx84 checkout with its packages installed, and Node. Set `ZX84` to that
checkout.

First make the test snapshot. This loads the original Side B tape until
DISPLAY shows the example figure:

```
ZX84=<zx84> node tools/zx.mjs tools/mkdisp.json
mv work/vu_disp_new.szx work/vu_disp.szx
```

Then run the tests from the zx84 checkout:

```
cd <zx84>
npx tsx <this folder>/tools/verify.ts --ram
npx tsx <this folder>/tools/verify.ts "n,n,n,n,n,n,n,n,n,n,6,n,7,n,8,n,5,f,f,f,f,6,7" --ram
npx tsx <this folder>/tools/unittest.ts 20000
npx tsx <this folder>/tools/df5ctest.ts
npx tsx <this folder>/tools/seqcmp.ts "p:200,h:4500,s:150,a:80,c:3000,h:6000,q:800,6:600,p:200,h:4500"
```

`verify.ts` takes keys separated by commas, and `seqcmp.ts` takes key:frames
steps. For the magnified test, make a snapshot after a few `m` presses with
`tools/mksnap.ts work/vu_zoom.szx m,m,m,m` and pass it as `SNAP`. Other
tools in `tools/` were used to find where the time goes: `prof1.ts`,
`profseq.ts` and `phaseprof.ts` profile, and `dis.ts` disassembles with hit
counts.
