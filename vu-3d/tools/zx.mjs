// Tiny stdio MCP client for the zx84 server. Usage:
//   node tools/zx.mjs script.json     where script.json = [["tool",{args}], ...]
//   node tools/zx.mjs - < script.json
//   ZX84 names the zx84 checkout; {ROOT} in the script becomes this project's folder.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ZX84 = process.env.ZX84;
if (!ZX84) throw new Error('set ZX84 to the zx84 checkout');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))).replace(/\\/g, '/');
const sdk = f => pathToFileURL(path.join(ZX84, 'node_modules/@modelcontextprotocol/sdk/dist/esm/client', f)).href;
const { Client } = await import(sdk('index.js'));
const { StdioClientTransport } = await import(sdk('stdio.js'));
const src = (process.argv[2] === '-' || !process.argv[2] ? fs.readFileSync(0, 'utf8') : fs.readFileSync(process.argv[2], 'utf8')).replaceAll('{ROOT}', ROOT);
const steps = JSON.parse(src);
const transport = new StdioClientTransport({ command: 'cmd', args: ['/c', 'npx', '--no-install', 'tsx', 'mcp/server.ts'], cwd: ZX84, stderr: 'ignore' });
const client = new Client({ name: 'vu3d-bench', version: '0.1' });
await client.connect(transport);
for (const [name, args] of steps) {
  if (name === '__copy') { fs.mkdirSync(path.dirname(args.to), { recursive: true }); fs.copyFileSync(path.resolve(ZX84, args.from), args.to); console.log('copied to', args.to); continue; }
  if (name === '__list') { const t = await client.listTools(); console.log(t.tools.map(x => x.name).join(' ')); continue; }
  const r = await client.callTool({ name, arguments: args || {} }, undefined, { timeout: 600000 });
  console.log(`=== ${name} ${JSON.stringify(args || {})}`);
  for (const c of r.content || []) console.log(c.type === 'text' ? c.text : `[${c.type}]`);
}
await client.close();
