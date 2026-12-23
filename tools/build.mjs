// Run after editing content/:   node tools/build.mjs
// Writes demo-data.js (the plan and welcome letter for the demo).
import fs from 'node:fs';
const root = new URL('../', import.meta.url), read = f => fs.readFileSync(new URL(f, root), 'utf8'), write = (f, s) => fs.writeFileSync(new URL(f, root), s);
export function content() {
  const [, ...lines] = read('content/one-story-2027.csv').trim().split('\n');
  const plan = lines.map(l => { const [day, ot, ps, nt, ...note] = l.split(','); return {day, ot, ps, nt, note: note.join(',').replace(/^"|"$/g, '')}; });
  return {plan, welcome: read('content/welcome.md').trim()};
}
write('demo-data.js', '// Made by tools/build.mjs from the files in content/. Edit those instead.\nwindow.READING_PLAN_DEMO = ' + JSON.stringify(content(), null, 1) + ';\n');
console.log('Built demo-data.js');
