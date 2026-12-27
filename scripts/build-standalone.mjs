import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(root, file), 'utf8');

const logic = (await read('src/logic.js')).replace(/^export\s+/gm, '');
const content = (await read('src/content.js')).replace(/^export\s+/gm, '');
const game = (await read('game.js'))
  .replace(/^import\s*\{[^}]*\}\s*from '\.\/src\/(?:logic|content)\.js';\s*/gm, '')
  .replace(/^export\s+/gm, '');
const css = await read('styles.css');
let html = await read('index.html');

if (/^import\s/m.test(game)) throw new Error('Standalone build could not resolve the game imports');
const script = `${logic}\n${content}\n${game}`.replace(/<\/script/gi, '<\\/script');
const styleTag = `<style>\n${css}\n</style>`;
const scriptTag = `<script>\n${script}\n</script>`;
const stylesheet = '<link rel="stylesheet" href="styles.css" />';
const moduleScript = '<script type="module" src="game.js"></script>';

if (!html.includes(stylesheet) || !html.includes(moduleScript)) throw new Error('Standalone build could not find the HTML asset tags');
html = html.replace(stylesheet, () => styleTag);
html = html.replace(moduleScript, () => scriptTag);
await writeFile(path.join(root, 'standalone.html'), html);
console.log('Built standalone.html');
