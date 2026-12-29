import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MONSTER_SPRITE_PATHS } from '../src/ui/sprites.js';

const read = path => readFileSync(resolve('dist', path), 'utf8');
let html = read('index.html');
const entry = html.match(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/);
if (!entry) throw Error('Could not find the Vite entry module');
let js = read(entry[1]);
const paths = ['./study.png', './typewriter.png', './foes.png', './music.mp3', './words.txt', ...Object.values(MONSTER_SPRITE_PATHS)];
const resources = paths.map((path, i) => {
  const start = js;
  for (const quote of ['"', "'", '`']) {
    js = js.replaceAll(quote + path + quote, `inkFiles[${i}]`);
  }
  if (js === start) throw Error(`Missing bundled resource: ${path}`);
  const mime = path.endsWith('.txt') ? 'text/plain' : path.endsWith('.mp3') ? 'audio/mpeg' : 'image/png';
  return `data:${mime};base64,${readFileSync(resolve('dist', path)).toString('base64')}`;
});

html = html.replace(/<link rel="preload"[^>]*>/, '')
  .replace(/url\((?:\.\/)?study\.png\)/, 'var(--study)')
  .replace(entry[0], () => `<script type="module">
const inkFiles = ${JSON.stringify(resources)};
document.documentElement.style.setProperty('--study', 'url(' + inkFiles[0] + ')');
${js}
</script>`);

writeFileSync('Inkbound.html', html);
console.log('Built Inkbound.html');
