// Curriculum content tool. `node scripts/content.mjs` lists the commands. The code is in lib/curriculum/cli.ts.
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const outfile = resolve('.preview/content-cli.cjs');
buildSync({ entryPoints: ['lib/curriculum/cli.ts'], bundle: true, platform: 'node', format: 'cjs', outfile, logLevel: 'error' });
createRequire(import.meta.url)(outfile);
