// Turns a year's plan into SQL to paste into the Supabase SQL Editor. It replaces the whole plan in one step.
//   node tools/plan-sql.mjs content/one-story-2028.csv > plan.sql
// The file needs the same columns as content/one-story-2027.csv: Date (2028-01-01), Old Testament, Psalms and Proverbs, New Testament, Note.
import fs from 'node:fs';
const q = s => `'${(s || '').trim().replace(/'/g, "''")}'`;
const [, ...lines] = fs.readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/);
const rows = lines.filter(l => l.trim()).map(l => { const [day, ot, ps, nt, ...note] = l.split(','); if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Not a date like 2028-01-01: ' + day); return `(${q(day)}, ${q(ot)}, ${q(ps)}, ${q(nt)}, ${q(note.join(',').replace(/^"|"$/g, ''))})`; });
console.log(`begin;\ndelete from public.plan_days;\ninsert into public.plan_days (day, ot, ps, nt, note) values\n${rows.join(',\n')};\ncommit;`);
