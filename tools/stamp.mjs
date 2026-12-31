// Deploy step: adds ?v=<version> to every game file address, so browsers never mix old and new files.
// Usage: node tools/stamp.mjs <version>   (edits files in place; only run on a throwaway copy or in CI)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const v = (process.argv[2] || '').replace(/[^\w.-]/g, '').slice(0, 12);
if (!v) throw new Error('version needed');
const edit = (p, fn) => writeFileSync(p, fn(readFileSync(p, 'utf8')));
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
for (const f of [...walk('src'), ...walk('rules')].filter((p) => p.endsWith('.js'))) {
  edit(f, (s) => s.replace(/(\bfrom\s+['"])(\.{1,2}\/[^'"?]+\.js)(['"])/g, `$1$2?v=${v}$3`));
}
edit('src/scenes/BootScene.js', (s) => s.replace(/((?:data|assets)\/[^'`"]+\.(?:json|png))(['`])/g, `$1?v=${v}$2`));
edit('index.html', (s) => s.replace('src/main.js"', `src/main.js?v=${v}"`));
