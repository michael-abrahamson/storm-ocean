import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';

/** Makes the models of the finished version smaller. The loading screen unpacks them. Nothing of them is lost. */
function packModels(): Plugin {
  let out = '';
  return {
    name: 'pack-models',
    apply: 'build',
    configResolved(config) { out = path.resolve(config.root, config.build.outDir); },
    closeBundle() {
      for (const folder of ['models', 'land', 'boat']) for (const name of fs.readdirSync(path.join(out, folder))) {
        const file = path.join(out, folder, name);
        // The grey cliff was only for the first phases.
        if (/^cliff\d\.glb$/.test(name)) fs.rmSync(file);
        else if (/\.(glb|bin)$/.test(name)) fs.writeFileSync(file, gzipSync(fs.readFileSync(file), { level: 9 }));
      }
    },
  };
}

/** Some recordings ask for their maker to be named, so the finished version has a page with all of them, made from credits.md. */
function creditsPage(): Plugin {
  const text = (line: string): string => line.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
    .replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  return {
    name: 'credits-page',
    apply: 'build',
    generateBundle() {
      const all = fs.readFileSync(path.resolve(import.meta.dirname, 'credits.md'), 'utf8');
      const parts = all.slice(all.indexOf('### Textures')).split('\n').filter(Boolean).map((line) => {
        if (line.startsWith('#')) return `<h2>${text(line.replace(/^#+ /, ''))}</h2>`;
        return `<p>${text(line.replace(/^- /, ''))}</p>`;
      });
      const source = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Storm ocean: credits</title>
<style>body{margin:0 auto;max-width:44em;padding:2em 1.25em 4em;background:#0b0f10;color:#dfe4e1;font:16px/1.5 system-ui,sans-serif}a{color:inherit}p{margin:.4em 0;overflow-wrap:anywhere}h2{margin:2em 0 .5em}</style>
<h1>Credits</h1><p>The boat, cliff, lighthouse and birds are our own models. These are the textures, sounds and programs. Sounds were cut, filtered and mixed by us. A few on the list were tried and are not in the scene.</p><p><a href="./">Back to the storm</a></p>${parts.join('\n')}</html>`;
      this.emitFile({ type: 'asset', fileName: 'credits.html', source });
    },
  };
}

export default defineConfig({
  // Relative links, so the finished build runs from any folder.
  base: './',
  plugins: [packModels(), creditsPage()],
  server: { port: 5178, strictPort: true, host: 'localhost' },
  build: { target: 'es2024', chunkSizeWarningLimit: 1500 },
});
