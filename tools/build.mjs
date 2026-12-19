// Run after editing content/ or the shared part of reading-plan.js:   node tools/build.mjs
// Writes demo-data.js (the plan and intros for the demo) and the email function's copy of the shared code.
import fs from 'node:fs';
const root = new URL('../', import.meta.url), read = f => fs.readFileSync(new URL(f, root), 'utf8'), write = (f, s) => fs.writeFileSync(new URL(f, root), s);
export function content() {
  const [, ...lines] = read('content/one-story-2027.csv').trim().split('\n');
  const plan = lines.map(l => { const [day, ot, ps, nt, ...note] = l.split(','); return {day, ot, ps, nt, note: note.join(',').replace(/^"|"$/g, '')}; });
  const intros = {Welcome: read('content/welcome.md').trim()};
  for (const part of read('content/book-intros.md').split(/^## /m).slice(1)) { const i = part.indexOf('\n'); intros[part.slice(0, i).trim()] = part.slice(i).trim(); }
  return {plan, intros};
}
write('demo-data.js', '// Made by tools/build.mjs from the files in content/. Edit those instead.\nwindow.READING_PLAN_DEMO = ' + JSON.stringify(content(), null, 1) + ';\n');
const shared = read('reading-plan.js').match(/\/\* shared:start.*\n([\s\S]*?)\/\* shared:end \*\//)[1];
write('supabase/functions/weekly-email/compose.js', '// Made by tools/build.mjs from the shared part of reading-plan.js. Edit it there.\n' + shared + 'export {addDays, chapters, iso, mondayOf, TRACKS, weeklyEmail};\n');
console.log('Built demo-data.js and compose.js');
