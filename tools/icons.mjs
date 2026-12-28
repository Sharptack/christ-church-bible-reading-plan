// Makes the home-screen icons in icons/ from the church crest in reading-plan.js.
// Run after changing the crest or the colors:   node tools/icons.mjs   (needs Google Chrome)
import p from 'puppeteer-core'; import fs from 'node:fs'; import {fileURLToPath} from 'node:url';
const root = new URL('../', import.meta.url), CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const crest = fs.readFileSync(new URL('reading-plan.js', root), 'utf8').match(/const CREST = '([^']+)'/)[1];
const BG = '#482f5e', FG = '#ffffff';
// size, file, how much of the square the crest fills. Android crops "maskable" icons to a circle, so that one is smaller.
const ICONS = [[180, 'apple-touch-icon.png', .74], [192, 'icon-192.png', .74], [512, 'icon-512.png', .74], [512, 'icon-maskable-512.png', .58]];
fs.mkdirSync(new URL('icons/', root), {recursive: true});
const b = await p.launch({executablePath: CHROME, headless: true});
try {
  const g = await b.newPage();
  for (const [size, file, fill] of ICONS) {
    const c = 244.68, pad = c * (1 / fill - 1) / 2;
    await g.setViewport({width: size, height: size});
    await g.setContent(`<style>html,body{margin:0;background:${BG}}svg{display:block}</style>
      <svg width="${size}" height="${size}" viewBox="${-pad} ${-pad} ${c + 2 * pad} ${c + 2 * pad}"><path fill="${FG}" d="${crest}"/></svg>`);
    await g.screenshot({path: fileURLToPath(new URL('icons/' + file, root)), omitBackground: false});
    console.log('icons/' + file);
  }
} finally { await b.close(); }
