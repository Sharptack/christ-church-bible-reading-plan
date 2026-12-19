// Made by tools/build.mjs from the shared part of reading-plan.js. Edit it there.
const TRACKS = [{id: 'ot', name: 'Old Testament'}, {id: 'ps', name: 'Psalms'}, {id: 'nt', name: 'New Testament'}];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
const mondayOf = s => addDays(s, -((toDate(s).getDay() + 6) % 7));
const fmt = (s, o) => toDate(s).toLocaleDateString('en-US', o);
const longDay = s => fmt(s, {weekday: 'long', month: 'long', day: 'numeric'});
const shortDay = s => fmt(s, {month: 'short', day: 'numeric'});
const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const passages = reading => reading.split(';').map(s => s.trim()).filter(Boolean);
const bookOf = p => { const b = (p.match(/^((?:[1-3]\s*)?[A-Za-z][A-Za-z ]*?)(?=\s*\d|$)/) || [, p])[1].trim(); return b === 'Psalm' ? 'Psalms' : b; };
const chapters = reading => passages(reading).reduce((n, p) => { const m = p.match(/(\d+)\s*[-–]\s*(\d+)$/); return n + (m ? m[2] - m[1] + 1 : 1); }, 0);
const tracksName = t => t.length === TRACKS.length ? 'Whole Bible' : list(TRACKS.filter(x => t.includes(x.id)).map(x => x.name));
// Which books begin on which day: {Genesis: '2027-01-01', ...}
function bookStarts(plan) {
  const m = {};
  for (const p of plan) for (const t of TRACKS) for (const s of passages(p[t.id])) m[bookOf(s)] ??= p.day;
  return m;
}
// The weekly email for one person. Used for the preview here and by the function that sends it.
function weeklyEmail({monday, plan, intros, note, tracks, churchName, planTitle, url, total, unsubscribe}) {
  const week = plan.filter(p => p.day >= monday && p.day < addDays(monday, 7)).map(p => ({day: p.day, note: p.note, items: TRACKS.filter(t => tracks.includes(t.id) && p[t.id]).map(t => p[t.id])})).filter(p => p.items.length);
  const starts = bookStarts(plan), here = [...new Set(week.flatMap(p => p.items.flatMap(passages)).map(bookOf))];
  const fresh = here.filter(b => b !== 'Psalms' || starts.Psalms >= monday).filter(b => starts[b] >= monday && starts[b] < addDays(monday, 7));
  const h = 'font-family:Palatino,\'Palatino Linotype\',Georgia,serif;font-weight:400;color:#482f5e;line-height:1.25;margin:28px 0 8px;font-size:22px', para = 'margin:0 0 12px';
  const paras = s => s.trim().split(/\n\s*\n/).map(x => `<p style="${para}">${esc(x).replace(/\n/g, '<br>')}</p>`).join(''), clip = u => /^https?:\/\//.test(u || '') ? `<p style="${para}"><a href="${esc(u)}" style="color:#482f5e">Watch or listen</a></p>` : '';
  const names = here.filter(b => b !== 'Psalms'), about = names.length ? names : here;
  const html = `<div style="max-width:600px;margin:0 auto;padding:24px 20px;background:#ffffff;color:#2f2e2e;font:16px/1.55 'Open Sans',Arial,sans-serif">
<p style="${para};color:#482f5e;font-weight:bold">${esc(churchName)}</p><h1 style="${h};font-size:30px;margin-top:0">This week: ${esc(list(about.slice(0, 3)))}</h1>
${note?.message ? paras(note.message) : ''}${clip(note?.clip_url)}
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:16px">${week.map(p => `<tr><td style="padding:10px 14px 10px 0;border-top:1px solid #d3ccba;vertical-align:top;white-space:nowrap"><b>${fmt(p.day, {weekday: 'short'})}</b> ${shortDay(p.day)}</td><td style="padding:10px 0;border-top:1px solid #d3ccba;vertical-align:top">${p.items.map(esc).join('<br>')}${p.note ? `<br><i>${esc(p.note)}</i>` : ''}</td></tr>`).join('')}</table>
<p style="margin:22px 0"><a href="${esc(url)}" style="display:inline-block;background:#482f5e;color:#ffffff;padding:13px 26px;text-decoration:none;font-weight:bold">Open my reading plan</a></p>
${fresh.filter(b => intros[b]?.body).map(b => `<h2 style="${h}">Starting ${esc(b)}</h2>${paras(intros[b].body)}${clip(intros[b].clip_url)}`).join('')}
${note?.question ? `<h2 style="${h}">Something to talk about</h2>${paras(note.question)}` : ''}
${total ? `<p style="${para};background:#eee6f2;padding:14px 16px">So far we have read <b>${total.toLocaleString('en-US')} chapters</b> together.</p>` : ''}
<p style="${para};color:#646464;font-size:14px">If you are behind, start with today. Every reading counts.</p>
<p style="margin:24px 0 0;color:#646464;font-size:13px">You get this because you joined ${esc(planTitle)} at ${esc(churchName)}. ${unsubscribe ? `<a href="${esc(unsubscribe)}" style="color:#646464">Stop these emails</a>` : 'Each copy ends with a link to stop these emails.'}</p></div>`;
  return {subject: `This week in ${planTitle}: ${list(about.slice(0, 3))}`, html, readings: week.length};
}
export {addDays, chapters, iso, mondayOf, TRACKS, weeklyEmail};
