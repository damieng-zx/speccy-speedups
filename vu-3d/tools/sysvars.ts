import { boot, peek } from './harness.ts';
import { ROOT } from './harness.ts';
const { spec } = await boot(process.argv[2] || `${ROOT}/work/vu_disp.szx`);
const w = (a: number) => (peek(spec, a) | peek(spec, a + 1) << 8).toString(16);
for (const [n, a] of [['PROG', 0x5c53], ['VARS', 0x5c4b], ['E_LINE', 0x5c59], ['WORKSP', 0x5c61], ['STKBOT', 0x5c63], ['STKEND', 0x5c65], ['RAMTOP', 0x5cb2], ['P_RAMT', 0x5cb4], ['UDG', 0x5c7b], ['ERR_SP', 0x5c3d]] as const) console.log(n, w(a));
