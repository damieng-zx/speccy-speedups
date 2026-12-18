# Build the turbo tapes: the original TZX with the 'c' code block replaced by
# build/vu3d_c.bin (same start address, longer: it runs up to the top of RAM).
import struct, sys, os
code = open('build/vu3d_c.bin', 'rb').read()
START = 31501
os.makedirs('dist', exist_ok=True)
def blk10(pause, b):
    return bytes([0x10]) + struct.pack('<HH', pause, len(b)) + b
def chk(b):
    x = 0
    for c in b: x ^= c
    return bytes([x])
for side in ('A', 'B'):
    d = open(f'orig/Vu-3D - Side {side}.tzx', 'rb').read()
    out = bytearray(d[:10]); i = 10; patch_next = False
    while i < len(d):
        t = d[i]
        if t == 0x30:
            n = d[i + 1]
            txt = b'VU-3D Turbo: faster DISPLAY redraws, same output'
            out += bytes([0x30, len(txt)]) + txt; i += 2 + n
        elif t == 0x10:
            pause, n = struct.unpack_from('<HH', d, i + 1); b = d[i + 5:i + 5 + n]; i += 5 + n
            if b[0] == 0 and n == 19 and b[1] == 3 and b[2:12] == b'c         ':
                h = bytearray(b[:18]); struct.pack_into('<HH', h, 12, len(code), START)
                out += blk10(pause, bytes(h[:18]) + chk(h[:18])); patch_next = True
            elif patch_next:
                body = b'\xff' + code
                out += blk10(pause, body + chk(body)); patch_next = False
            else:
                out += d[i - 5 - n:i]
        else:
            raise SystemExit('unexpected block %x' % t)
    name = f'dist/VU-3D Turbo - Side {side}.tzx'
    open(name, 'wb').write(out); print(name, len(out), 'code', len(code))
