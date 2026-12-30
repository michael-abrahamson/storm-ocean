// node design/panel/build.mjs   Packs mockup.html into one file that downloads nothing else.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const { output } = await build({
  root, configFile: false, publicDir: false, logLevel: 'warn',
  build: { write: false, assetsInlineLimit: () => true, modulePreload: false, rolldownOptions: { input: path.join(root, 'mockup.html') } },
});
const css = output.filter((f) => f.fileName.endsWith('.css')).map((f) => f.source).join('\n');
const js = output.filter((f) => f.type === 'chunk').map((f) => f.code).join('\n').replaceAll('</script', '<\\/script');
const shell = String(output.find((f) => f.fileName.endsWith('.html')).source)
  .replace(/\s*<script type="module"[^>]*><\/script>/g, '')
  .replace(/\s*<link rel="stylesheet"[^>]*>/g, '');
const outside = `${shell}${css}`.match(/(?:src|href)="(?!data:)[^"]*"|url\((?!["']?data:)[^)]*\)|@import/g);
if (outside) throw new Error(`Still points outside: ${outside.join(', ')}`);
const page = shell
  .replace('</head>', () => `<style>${css}</style>\n</head>`)
  .replace('</body>', () => `<script type="module">${js}</script>\n</body>`);
fs.writeFileSync(path.join(here, 'mockup.html'), page);
console.log(`design/panel/mockup.html ${(Buffer.byteLength(page) / 1000).toFixed(0)} KB`);
