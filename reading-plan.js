/*
  Christ Church reading plan: one file, one tag.

  Use it on any web page:
      <script src="reading-plan.js"></script>
      <church-reading-plan supabase-url="..." supabase-key="..."></church-reading-plan>

  Without the two supabase settings it runs as a DEMO: sample people, the real
  plan (from demo-data.js, which sits beside this file), and everything saved
  only in this browser.

  Every setting below can also be given on the tag, in dashes: bible-version="NIV".
*/
(() => {
const SETTINGS = {
  churchName: 'Christ Church',
  planTitle: 'One Story 2027',
  bibleVersion: 'ESV',          // default; each person can change their own
  siteUrl: '',                  // address to put in calendar reminders; empty = the current page
  supabaseUrl: '',              // https://xxxx.supabase.co
  supabaseKey: '',              // the "publishable" key (never the secret one)
  theme: 'light',               // light, dark, or auto (follow the page it sits in)
  logo: 'on',                   // off when the page around it already shows the church logo
  demoToday: '2027-03-26',      // demo only: the day the demo pretends it is
  downloads: 'on',              // off hides the calendar file button
};
const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm';
const FONTS = 'https://fonts.googleapis.com/css2?family=Libre+Baskerville:wght@400;700&family=Open+Sans:wght@400;600;700&display=swap';
const HERE = document.currentScript?.src || '';

/* shared:start  (tools/build.mjs copies this part into the weekly email function) */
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
/* shared:end */

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const keep = {   // browser storage that never throws
  get(k, area = 'localStorage') { try { return JSON.parse(window[area].getItem(k)); } catch { return null; } },
  set(k, v, area = 'localStorage') { try { window[area].setItem(k, JSON.stringify(v)); } catch {} },
  del(k, area = 'localStorage') { try { window[area].removeItem(k); } catch {} },
};

/* ---------- reading an uploaded plan ---------- */
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function parseDay(s, year) {
  s = s.trim();
  let m, y, mo, d;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, mo, d] = m.map(Number);
  else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/))) { [, mo, d, y] = m.map(Number); if (y < 100) y += 2000; }
  else if ((m = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i)) && MONTHS.includes(m[1].toLowerCase())) { mo = MONTHS.indexOf(m[1].toLowerCase()) + 1; d = +m[2]; y = +(m[3] || year); }
  else return null;
  const dt = new Date(y, mo - 1, d);
  return dt.getMonth() === mo - 1 && dt.getDate() === d ? iso(dt) : null;
}
function cells(text) {   // CSV, or tab-separated text pasted from Excel or Google Sheets
  const sep = text.includes('\t') ? '\t' : ',';
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  row.push(cell); rows.push(row);
  return rows.map(r => r.map(x => x.trim()));
}
// Columns: date, Old Testament, Psalms, New Testament, note. A heading row may put them in another order.
function parsePlan(text, year) {
  const rows = cells(text.replace(/^\uFEFF/, '').replace(/☐/g, '')), errors = [], days = new Map();
  const filled = rows.map((r, i) => [r, i + 1]).filter(([r]) => r.some(Boolean));
  let col = {day: 0, ot: 1, ps: 2, nt: 3, note: 4};
  const top = filled[0]?.[0] || [];
  if (top.some(c => /^date$/i.test(c))) {
    const at = re => top.findIndex(c => re.test(c));
    col = {day: at(/^date$/i), ot: at(/^(old|ot\b)/i), ps: at(/^psalm/i), nt: at(/^(new|nt\b)/i), note: at(/^note/i)};
    filled.shift();
    if (col.ot < 0 && col.ps < 0 && col.nt < 0) errors.push('Line 1: name the columns Date, Old Testament, Psalms, New Testament and Note.');
  }
  for (const [r, line] of filled) {
    const get = k => r[col[k]] || '', day = parseDay(get('day'), year);
    const row = {day, ot: get('ot'), ps: get('ps').replace(/^(\d+)$/, 'Psalm $1'), nt: get('nt'), note: get('note')};
    if (!day) errors.push(`Line ${line}: "${get('day')}" is not a date I can read. Use Jan 4, 1/4/${year} or ${year}-01-04.`);
    else if (!row.ot && !row.ps && !row.nt) errors.push(`Line ${line}: there is no reading for ${get('day')}.`);
    else if (days.has(day)) errors.push(`Line ${line}: ${get('day')} is in the list twice.`);
    else days.set(day, row);
  }
  return {errors, days: [...days.values()].sort((a, b) => a.day < b.day ? -1 : 1)};
}

/* ======================================================================
   DATA. Two stores with the same methods: Demo (this browser) and Live
   (Supabase). The screens below never know which one they are using, so a
   different backend later means writing one more class like these.
   ====================================================================== */
const KEY = 'one-story-demo-1';
const FIELDS = ['name', 'share', 'tracks', 'weekly'];
class DemoStore {
  constructor(cfg) { this.cfg = cfg; this.demo = true; this.db = keep.get(KEY) || {}; this.db.today ||= cfg.demoToday; this.files = {}; }
  save() { keep.set(KEY, this.db); }
  today() { return this.db.today; }
  setToday(d) { this.db.today = d; this.save(); }
  async start() {
    if (!window.READING_PLAN_DEMO) await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), {src: new URL('demo-data.js', HERE || location.href).href, onload: ok, onerror: () => no(new Error('The demo needs demo-data.js beside reading-plan.js.'))})));
    this.data = window.READING_PLAN_DEMO;
    return this.db.me ? 'in' : 'out';
  }
  async sendCode(email) { this.email = email; }
  async checkCode() { return 'join'; }
  async join(me) {
    const plan = this.data.plan, past = plan.filter(p => p.day < this.db.today), skipped = [past.length - 3, past.length - 8];   // join mid-year, a little behind
    const done = past.flatMap((p, i) => TRACKS.filter(t => p[t.id] && !(skipped.includes(i) && t.id === 'ot')).map(t => `${p.day}|${t.id}`));
    const week = mondayOf(this.db.today);
    this.db = {today: this.db.today, me: {id: 'me', leader: true, email: this.email || '', ...me}, plan, done, posts: this.samplePosts(plan), helps: SAMPLE_HELPS.map(h => ({...h, id: uid()})), intros: {},
      notes: {[week]: {message: 'Holy Week. This week’s chapters in Mark walk with Jesus to the cross. Read them slowly.', question: 'Which person in Mark 14 or 15 do you see yourself in, and why?', clip_url: ''}}};
    this.save();
  }
  samplePosts(plan) {
    const post = (name, kind, reading, time, body, amens, comments = []) => {
      const day = plan.find(p => TRACKS.some(t => p[t.id] === reading)).day;
      return {id: uid(), name, kind, day, at: `${day}T${time}:00`, body, amens, amened: false, comments: comments.map(([n, t, b]) => ({id: uid(), name: n, at: `${day}T${t}:00`, body: b}))};
    };
    return [
      post('Dana W.', 'question', 'Mark 15', '06:50', 'The curtain of the temple tears from top to bottom. How would you explain to a child why that matters?', 5,
        [['Marcus T.', '07:20', 'The way to God is open now, and God is the one who opened it.'], ['Ruth A.', '08:05', 'We tore an old bedsheet at breakfast. Nobody will forget it.']]),
      post('Marcus T.', 'reflection', 'Mark 14', '07:15', 'Peter was so sure he would never walk away. So am I, most mornings. I’m glad Jesus already knew, and loved him.', 7),
      post('Ruth A.', 'prayer', 'Mark 13', '21:10', 'Please pray for my sister. Her surgery is next Thursday morning.', 11, [['Dana W.', '21:40', 'Praying for her, and for you.']]),
      post('Caleb R.', 'reflection', 'Numbers 21-22', '19:30', 'I had read John 3 a hundred times and never gone back to the bronze serpent it talks about.', 9),
    ];
  }
  crowd() {   // invented people whose progress follows the demo date
    const past = this.db.plan.filter(p => p.day <= this.db.today), all = ['ot', 'ps', 'nt'];
    return [['Ruth A.', 1, all], ['Dana W.', 1, all], ['Marcus T.', .98, ['ps', 'nt']], ['Helen B.', 1, ['ps']], ['Caleb R.', .95, all], ['Grace L.', .97, ['nt']], ['Owen P.', .8, all], ['Naomi K.', .9, ['ps', 'nt']], ['Sam D.', .62, all], ['Beth F.', .85, ['nt']], ['Tom H.', .33, all], ['Priya S.', .6, ['ps']]]
      .map(([name, r, tracks], i) => ({id: 'p' + i, name, tracks, keys: past.slice(0, Math.round(past.length * r)).flatMap(p => tracks.filter(t => p[t]).map(t => `${p.day}|${t}`))}));
  }
  async load() {
    const {me, plan, done, posts, helps, today, notes} = this.db, mine = new Set(done), mineKeys = plan.flatMap(p => me.tracks.filter(t => p[t] && mine.has(`${p.day}|${t}`)).map(t => `${p.day}|${t}`));
    const all = [...this.crowd(), {id: 'me', name: me.name, tracks: me.tracks, keys: mineKeys, hide: !me.share}], perDay = {}, readers = {ot: 0, ps: 0, nt: 0};
    for (const p of all) { p.tracks.forEach(t => readers[t]++); for (const k of p.keys) { const [d, t] = k.split('|'); (perDay[d] ??= {})[t] = (perDay[d][t] || 0) + 1; } }
    const intros = Object.fromEntries(Object.entries(this.data.intros).map(([b, body]) => [b, {body, clip_url: '', reviewed: false, ...this.db.intros[b]}]));
    return {me, plan, done: mine, intros, notes, posts: posts.filter(p => p.at.slice(0, 10) <= today), helps: helps.map(h => ({...h, url: h.file ? this.files[h.id] : h.url})),
      church: {members: all.length, readers, perDay, people: all.filter(p => !p.hide).map(p => ({id: p.id, name: p.name, tracks: p.tracks, done: p.keys.length, last: p.keys.reduce((a, b) => a > b ? a : b, '').slice(0, 10)}))}};
  }
  async setDone(keys, on) { const s = new Set(this.db.done); keys.forEach(k => on ? s.add(k) : s.delete(k)); this.db.done = [...s]; this.save(); }
  async saveIntro(book, v) { this.db.intros[book] = {...this.db.intros[book], ...v}; this.save(); }
  async saveNote(week, v) { this.db.notes[week] = v; this.save(); }
  stamp() { const n = new Date(); return `${this.db.today}T${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())}`; }
  async addPost({kind, day, body}) { this.db.posts.unshift({id: uid(), name: this.db.me.name, mine: true, kind, day, body, at: this.stamp(), amens: 0, amened: false, comments: []}); this.save(); }
  async addComment(id, body) { this.db.posts.find(p => p.id === id).comments.push({id: uid(), name: this.db.me.name, mine: true, body, at: this.stamp()}); this.save(); }
  async amen(id, on) { const p = this.db.posts.find(x => x.id === id); p.amened = on; p.amens += on ? 1 : -1; this.save(); }
  async remove(what, id) {
    if (what === 'comment') for (const p of this.db.posts) p.comments = p.comments.filter(c => c.id !== id);
    else { const k = what + 's'; this.db[k] = this.db[k].filter(x => x.id !== id); }
    this.save();
  }
  async addHelp({title, note, url, file}) {
    const h = {id: uid(), title, note, url, file: file ? file.name : ''};
    if (file) this.files[h.id] = URL.createObjectURL(file);
    this.db.helps.unshift(h); this.save();
  }
  async savePlan(days) { this.db.plan = days; this.save(); }
  async saveMe(v) { for (const k of FIELDS) if (k in v) this.db.me[k] = v[k]; this.save(); }
  async signOut() { this.db = {today: this.db.today}; this.save(); }
}
const SAMPLE_HELPS = [
  {title: 'BibleProject videos', note: 'Short animated overviews. Watch the one for a book before you start it.', url: 'https://bibleproject.com/videos/'},
  {title: 'Listen instead of reading', note: 'Audio Bibles for the car, the dishes or a walk.', url: 'https://www.biblegateway.com/resources/audio/'},
  {title: 'Blue Letter Bible', note: 'Look up the original Greek and Hebrew words, plus free commentaries.', url: 'https://www.blueletterbible.org/'},
  {title: 'Four questions for any chapter', note: 'What does it say about God? What does it say about people? Is there something to do or to stop doing? Who could I tell?', url: ''},
];

class LiveStore {
  constructor(cfg) { this.cfg = cfg; this.limit = 60; }
  today() { return iso(new Date()); }
  async start() {
    const {createClient} = await import(SUPABASE_JS);
    // The session is kept in this browser and renewed by itself until the person signs out.
    this.sb = createClient(this.cfg.supabaseUrl, this.cfg.supabaseKey, {auth: {persistSession: true, autoRefreshToken: true, storageKey: 'reading-plan-auth'}});
    const {data: {session}} = await this.sb.auth.getSession();
    return session ? this.enter(session.user) : 'out';
  }
  async ok(q) { const {data, error} = await q; if (error) throw error; return data; }
  async enter(user) {
    this.user = user;
    navigator.storage?.persist?.().catch(() => {});
    this.me = await this.ok(this.sb.from('members').select('id,name,share,role,tracks,weekly').eq('id', user.id).maybeSingle());
    return this.me ? 'in' : 'join';
  }
  async sendCode(email) { await this.ok(this.sb.auth.signInWithOtp({email})); this.email = email; }
  async checkCode(token) { const d = await this.ok(this.sb.auth.verifyOtp({email: this.email, token, type: 'email'})); return this.enter(d.user); }
  async join({name, share, tracks, weekly, code}) { await this.ok(this.sb.rpc('join_church', {p_name: name, p_share: share, p_tracks: tracks, p_weekly: weekly, p_code: code || ''})); await this.enter(this.user); }
  async becomeLeader(code) { const ok = await this.ok(this.sb.rpc('become_leader', {p_code: code})); if (!ok) throw new Error('That leader code is not right.'); await this.enter(this.user); }
  async load() {
    const sb = this.sb, [plan, names, posts, helps, church, intros, notes] = await Promise.all([
      this.ok(sb.from('plan_days').select('day,ot,ps,nt,note').order('day')),
      this.ok(sb.from('members').select('id,name')),
      this.ok(sb.from('posts').select('id,member_id,kind,day,body,created_at,comments(id,member_id,body,created_at),amens(member_id)').order('created_at', {ascending: false}).limit(this.limit)),
      this.ok(sb.from('helps').select('id,title,note,url,file_path').order('created_at', {ascending: false})),
      this.ok(sb.rpc('church_progress')),
      this.ok(sb.from('intros').select('book,body,clip_url,reviewed')),
      this.ok(sb.from('weekly_notes').select('week,message,question,clip_url')),
    ]);
    const from = plan[0]?.day || '1900-01-01';
    const done = await this.ok(sb.from('progress').select('day,track').eq('member_id', this.user.id).gte('day', from).limit(1000));
    const name = Object.fromEntries(names.map(m => [m.id, m.name])), who = id => ({name: name[id] || 'Former member', mine: id === this.user.id});
    const paths = helps.filter(h => h.file_path).map(h => h.file_path), signed = {};
    if (paths.length) for (const s of await this.ok(sb.storage.from('helps').createSignedUrls(paths, 86400))) signed[s.path] = s.signedUrl;
    return {me: {...this.me, leader: this.me.role === 'leader', email: this.user.email}, plan, church, done: new Set(done.map(d => `${d.day}|${d.track}`)),
      intros: Object.fromEntries(intros.map(({book, ...v}) => [book, v])), notes: Object.fromEntries(notes.map(({week, ...v}) => [week, v])),
      more: posts.length === this.limit,
      posts: posts.map(p => ({id: p.id, ...who(p.member_id), kind: p.kind, day: p.day, body: p.body, at: p.created_at, amens: p.amens.length, amened: p.amens.some(a => a.member_id === this.user.id),
        comments: p.comments.sort((a, b) => a.created_at < b.created_at ? -1 : 1).map(c => ({id: c.id, ...who(c.member_id), body: c.body, at: c.created_at}))})),
      helps: helps.map(h => ({id: h.id, title: h.title, note: h.note, url: h.file_path ? signed[h.file_path] : h.url, file: h.file_path?.split('/').pop()}))};
  }
  async setDone(keys, on) {
    const rows = keys.map(k => { const [day, track] = k.split('|'); return {member_id: this.user.id, day, track}; }), t = () => this.sb.from('progress');
    if (on) await this.ok(t().upsert(rows, {onConflict: 'member_id,day,track', ignoreDuplicates: true}));
    else await Promise.all(TRACKS.map(({id}) => rows.filter(r => r.track === id).map(r => r.day)).map((days, i) => days.length && this.ok(t().delete().eq('member_id', this.user.id).eq('track', TRACKS[i].id).in('day', days))));
  }
  async saveIntro(book, v) { await this.ok(this.sb.from('intros').update(v).eq('book', book)); }
  async saveNote(week, v) { await this.ok(this.sb.from('weekly_notes').upsert({week, ...v})); }
  async testEmail(week) {
    const {error} = await this.sb.functions.invoke('weekly-email', {body: {mode: 'test', week}});
    if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || error.message);
  }
  async unsubscribe(token) { const {createClient} = await import(SUPABASE_JS); await this.ok(createClient(this.cfg.supabaseUrl, this.cfg.supabaseKey, {auth: {persistSession: false, storageKey: 'reading-plan-unsubscribe'}}).rpc('unsubscribe', {p_token: token})); }
  async addPost({kind, day, body}) { await this.ok(this.sb.from('posts').insert({kind, day, body})); }
  async addComment(post_id, body) { await this.ok(this.sb.from('comments').insert({post_id, body})); }
  async amen(post_id, on) { const t = this.sb.from('amens'); await this.ok(on ? t.insert({post_id}) : t.delete().eq('post_id', post_id).eq('member_id', this.user.id)); }
  async remove(what, id) {
    const gone = await this.ok(this.sb.from(what + 's').delete().eq('id', id).select());
    if (what === 'help' && gone[0]?.file_path) await this.ok(this.sb.storage.from('helps').remove([gone[0].file_path]));
  }
  async addHelp({title, note, url, file}) {
    let file_path = null;
    if (file) { file_path = `${uid()}/${file.name.replace(/[^\w.-]+/g, '-')}`; await this.ok(this.sb.storage.from('helps').upload(file_path, file)); }
    await this.ok(this.sb.from('helps').insert({title, note, url: file ? null : url || null, file_path}));
  }
  async savePlan(days) { await this.ok(this.sb.rpc('replace_plan', {p_days: days})); }
  async saveMe(v) { const set = Object.fromEntries(FIELDS.filter(k => k in v).map(k => [k, v[k]])); await this.ok(this.sb.from('members').update(set).eq('id', this.user.id)); Object.assign(this.me, set); }
  async signOut() { await this.sb.auth.signOut({scope: 'local'}); }
}

/* ---------- the window: one pane of glass per day, opening from the church crest ---------- */
const CREST = 'M122.34 0C54.88 0 0 54.88 0 122.34s54.88 122.34 122.34 122.34 122.34-54.88 122.34-122.34S189.8 0 122.34 0m0 238.14c-63.85 0-115.8-51.95-115.8-115.8S58.49 6.54 122.34 6.54s115.8 51.95 115.8 115.8-51.95 115.8-115.8 115.8M122.34 13.76c-59.87 0-108.58 48.71-108.58 108.58s48.71 108.58 108.58 108.58 108.58-48.71 108.58-108.58S182.21 13.76 122.34 13.76m3.27 6.63c21.25.67 41.4 7.82 58.33 20.68l-28.39 28.39-5.32-5.32-15.01 15.01 5.32 5.32-9.65 9.65-5.28-5.28V64.86l11.61-11.61-11.61-11.61zm30.38 58.75-5.76 5.76-5.76-5.76 5.76-5.76zm5.63 42.38 14.76 14.76v6.42c-9.89-4.77-28.08-6.54-38.64-7.18l6.87-6.87-22.52-22.51-22.51 22.51 6.89 6.89c-10.52.65-28.62 2.45-38.46 7.23v-5.47l15.07-15.07-15.07-15.07V96.79l26.37 26.37 27.82-27.82 27.81 27.82 26.37-26.37v9.97zm14.76-4.84v9.68l-4.84-4.84zm-41.69 11.96-12.6 12.6-12.59-12.6 12.59-12.59zm-66.68-1.26v-10.3l5.15 5.15zm59.96-74.13-5.76 5.76-5.76-5.76 5.76-5.76zm-8.9-32.86v20.99L107.2 53.25l11.87 11.87v23.42l-5.29 5.29-9.14-9.14 5.56-5.56-15.01-15.01-5.56 5.56-28.74-28.74c16.89-12.79 37-19.89 58.18-20.56Zm-18.11 58.75L95.2 84.9l-5.76-5.76 5.76-5.76zM55.79 45.09l29.23 29.23-4.82 4.82 15.01 15.01 4.82-4.82 9.14 9.14-14.78 14.78-33.38-33.38v38.79H20.4c1.01-28.24 13.9-55.01 35.39-73.56Zm-35.42 80.09h40.62v22.34l-35.14 7.97c-3.35-9.73-5.19-19.92-5.48-30.3Zm7.83 36.48 33.6-7.61c1.29 2.29 4.1 4.31 8.38 6.02l-38.63 8.76c-1.24-2.42-2.37-4.82-3.35-7.17m6.65 13.12 48.92-11.09c6.5 1.18 14.5 2.07 23.28 2.59l-67.69 15.34c-1.62-2.26-3.13-4.56-4.51-6.84m84.22 49.52c-7.54-.24-15-1.3-22.21-3.16l22.21-5.03v8.2Zm0-14.9-33.99 7.7-.33.08c-4.2-1.67-8.33-3.64-12.28-5.87l46.61-10.56v8.65Zm0-15.36-54.5 12.35c-2.94-2.03-5.85-4.27-8.65-6.69l63.16-14.31v8.65Zm0-15.35-68.99 15.64c-2.18-2.19-4.31-4.54-6.34-6.99l75.33-17.07v8.43Zm3.17-18.92c-13.57 0-26.69-1.04-36.99-2.94l-.04-.18-.42.09-.46-.08c-.26-.04-.51-.09-.76-.14-11.84-2.36-14.85-4.93-15.49-5.65.88-1.2 4.81-3.09 11.93-4.79 6.12-1.46 16.84-3.31 33.14-3.86l8.93 8.93 8.94-8.94c12.23.41 23.65 1.68 32.18 3.58 9.76 2.18 12.47 4.37 13.15 5.12-.74.82-3.82 3.29-15.46 5.61-10.5 2.09-24.23 3.24-38.66 3.24Zm3.37 64.53v-8.33l22.49 5.1c-7.31 1.91-14.87 3-22.49 3.24Zm34.54-7.21-34.54-7.83v-8.65l46.78 10.6c-3.93 2.22-8.04 4.2-12.24 5.88m20.11-10.8-54.65-12.39v-8.65l63.28 14.34c-2.78 2.4-5.68 4.65-8.63 6.69Zm14.44-12.08-69.09-15.66v-8.43l75.42 17.1a104 104 0 0 1-6.33 6.99m10.7-12.71-67.33-15.26c8.8-.54 16.56-1.43 23.09-2.63l48.74 11.05c-1.37 2.28-2.88 4.58-4.5 6.85Zm7.79-12.8-38.6-8.75c4.21-1.72 6.95-3.76 8.17-6.07l33.77 7.65c-.99 2.36-2.11 4.77-3.34 7.17m5.68-13.34-35.48-8.04v-22.14h40.91a101.3 101.3 0 0 1-5.44 30.18Zm-35.48-36.72V79.85l-33.38 33.38-14.5-14.5 9.65-9.65 5.07 5.07 15.01-15.01-5.07-5.07 28.86-28.86c21.41 18.54 34.24 45.27 35.25 73.43z';
const WORD = ['m378.71 106.3-19.85-4.79-13.88 18.47 2.22-5.81.03-40.6-11.72-3.95-6.06 9.03 6.57 2.14v81.4h11.21v-36.68l10.32-13.58 9.95 2.43v45.25l11.85 3.95 6.07-9.03-6.71-2.15z', 'm404.95 118.68.96-3.25.02-10.26-11.72-3.95-6.07 9.03 6.58 2.15v49.79h11.21v-36.68l10.04-13.05 8.71 2.47 5.19-10.39-12.32-2.9z', 'm449.53 105.17-11.72-3.95-6.07 9.03 6.57 2.15v47.21l11.73 3.95 6.06-9.03-6.57-2.14z', 'm449.89 86.41.02-8.93-10.3-.97-1.14 3.43-.03 8.93 10.31.98z', 'm473.32 110.88 16.74 4.02 5.77-9.71-16.89-3.92-.15.08c-8.08 4.37-9.98 6.22-15.98 12.6l-.12.13v15.13l22.83 14.06v8.46l-2.51 2.28-18.8-5.06-5.77 9.71 19.74 4.83.16-.11c6.8-4.49 9.88-7.4 15.7-13.88l.11-.13V134.5l-22.45-13.8v-8.45l1.61-1.39Z', 'M519.18 109.55h12.72l.76-6.31h-13.48V89.18h-7.11l-3.74 14.06h-6.24l-.75 6.31h6.63v49.71l19.08 4.53 6.5-9.03-14.37-3.56z', 'm664.43 106.3-19.85-4.79-13.88 18.47 2.22-5.81.03-40.6-11.72-3.95-6.06 9.03 6.57 2.14v81.4h11.21v-36.68l10.31-13.58 9.96 2.43v45.25l11.85 3.95 6.07-9.03-6.71-2.15z', 'M720.67 102.6h-11.21v36.54l-10.31 13.58-9.96-2.42v-45.13l-11.85-3.95-6.06 9.03 6.7 2.15v45.95l19.85 4.8 14.2-19.06-2.54 6.92-.03 8.6 11.72 3.95 6.07-9.03-6.58-2.14z', 'm746.39 118.68.96-3.25.02-10.26-11.72-3.95-6.07 9.03 6.58 2.15v49.79h11.21v-36.68l10.04-13.05 8.71 2.47 5.19-10.39-12.31-2.9z', 'm802.21 116.08 6.03-10.24-21.51-4.84-14.1 17.76-.08.1v.13c-1.39 12-.87 28.28 1.28 40.51l.06.33 27.19 2.9 5.95-9.5-22.57-1.97c-2.32-13.44-2.03-29.77.71-40.06l17.05 4.87Z', 'M858.95 152.38V106.3l-19.85-4.79-13.87 18.47 2.22-5.81.03-40.6-11.72-3.95-6.07 9.03 6.57 2.14v81.4h11.22v-36.68l10.31-13.58 9.95 2.43v45.25l11.85 3.95 6.07-9.03z', 'm309.51 86.38 11.72 1.22 5.19-10.52-24.61-2.81-.13.08c-10.24 6.03-15.8 13.97-19.9 20.93l-.06.15c-1.61 9.66-2.33 16.73-2.33 22.91 0 15.11 2.33 28.54 7.12 41.05l.1.25 34.72 3.94 4.76-11.05-14.06-1.21v-.02c-6.19-15.98-8.38-34.95-8.38-46.34 0-7.31 2.04-13.86 5.73-18.45l.11-.14Zm-6.28 64-8.92-.96.96-4.66-.03-.11c-3.5-11.44-5.27-23.12-5.27-34.7 0-14.43 2.9-23.1 8.37-25.09l4.94.67c-1.76 2.14-2.91 3.94-4.54 7.09-1.94 5.57-2.88 11.47-2.88 18.02 0 11.53 3.23 28.97 7.36 39.73Z', 'm595.76 86.38 11.72 1.22 5.19-10.52-24.61-2.81-.13.08c-10.24 6.03-15.8 13.97-19.9 20.93l-.06.15c-1.61 9.66-2.33 16.73-2.33 22.91 0 15.11 2.33 28.54 7.13 41.05l.1.25 34.72 3.94 4.76-11.05-14.06-1.21v-.02c-6.19-15.98-8.38-34.95-8.38-46.34 0-7.31 2.04-13.86 5.73-18.45l.12-.14Zm-6.28 64-8.92-.96.96-4.66-.03-.11c-3.5-11.44-5.27-23.12-5.27-34.7 0-14.43 2.9-23.1 8.37-25.09l4.94.67c-1.76 2.14-2.91 3.94-4.54 7.09-1.93 5.57-2.88 11.47-2.88 18.02 0 11.53 3.23 28.97 7.36 39.73Z'];
const LOGO = `<svg class="logo" viewBox="0 0 865.66 244.68" role="img" aria-label="Christ Church"><g fill="currentColor">${[CREST, ...WORD].map(d => `<path d="${d}"/>`).join('')}</g></svg>`;
const GLASS = [['#f4c95d'], ['#d5bfdd', '#f4c95d'], ['#b07fd6', '#d5bfdd', '#b07fd6'], ['#ef8a6f', '#f4c95d'], ['#b07fd6', '#b07fd6', '#5fbdb6'], ['#d5bfdd', '#ef8a6f', '#d5bfdd'], ['#f4c95d', '#b07fd6', '#b07fd6'], ['#5fbdb6', '#d5bfdd'], ['#b07fd6', '#f4c95d']];
function glass(n, light, label) {
  if (!n) return '';
  const inner = 25, R = Math.max(1, Math.min(9, Math.round((92 - inner) / Math.sqrt(Math.PI * (92 * 92 - inner * inner) / n)))), step = (92 - inner) / R;
  const mid = Array.from({length: R}, (_, k) => inner + (k + .5) * step), all = mid.reduce((a, b) => a + b, 0), count = mid.map(m => Math.max(1, Math.floor(n * m / all)));
  let left = n - count.reduce((a, b) => a + b, 0);
  for (let k = R - 1; left; k = k ? k - 1 : R - 1) { count[k] += Math.sign(left); left -= Math.sign(left); }
  const pt = (r, a) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
  let i = 0, out = '';
  count.forEach((c, k) => {
    const r0 = inner + k * step, r1 = r0 + step, w = 2 * Math.PI / c;
    for (let j = 0; j < c; j++, i++) {
      const a = w * (j - .5 * (k % 2)), b = a + w * .9999, big = w > Math.PI ? 1 : 0, l = light(i), g = GLASS[k % GLASS.length];
      out += `<path d="M${pt(r0, a)}L${pt(r1, a)}A${r1} ${r1} 0 ${big} 1 ${pt(r1, b)}L${pt(r0, b)}A${r0} ${r0} 0 ${big} 0 ${pt(r0, a)}Z" fill="${l > 0 ? g[j % g.length] : '#fff'}" fill-opacity="${l > 0 ? (.22 + .78 * Math.min(1, l)).toFixed(2) : .1}"/>`;
    }
  });
  return `<svg class="glass" viewBox="-100 -100 200 200" role="img" aria-label="${esc(label)}"><circle r="99" fill="#d3ccba"/><circle r="95.5" fill="#a79f8b"/><circle r="94" fill="#24152f"/><g stroke="#24152f" stroke-width="1.2">${out}</g><circle r="24.4" fill="#fff"/><path d="${CREST}" fill="#482f5e" transform="scale(.186) translate(-122.34 -122.34)"/></svg>`;
}

const CSS = `
:host{all:initial;display:block;color-scheme:light;--deep:#482f5e;--bg:light-dark(#fff,#1b1321);--ink:light-dark(#2f2e2e,#f1eaf4);--soft:light-dark(#646464,#b9adbf);--line:light-dark(#d3ccba,#4a3b55);--tint:light-dark(#f3edf6,#2a1e33);--go:var(--rp-accent,light-dark(#482f5e,#d5bfdd));--on-go:light-dark(#fff,#24152f);--serif:'Palatino Linotype',Palatino,'Libre Baskerville',Georgia,serif}
:host([theme=dark]){color-scheme:dark}:host([theme=auto]){color-scheme:inherit}
*{box-sizing:border-box;min-width:0}
.app{background:var(--bg);color:var(--ink);font:400 17px/1.55 'Open Sans',system-ui,sans-serif;text-align:left;min-height:100%;overflow-wrap:break-word}
h1,h2,h3,p,ul{margin:0;padding:0}h1,h2,h3{font-family:var(--serif);font-weight:400;line-height:1.15;text-wrap:balance}
h1{font-size:clamp(32px,5.4vw,48px)}h2{font-size:28px;color:var(--go)}h3{font-size:21px;color:var(--go)}
a{color:var(--go)}.soft{color:var(--soft)}.small{font-size:15px}b{font-weight:600}
button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer;background:none;border:0;padding:0}
:is(button,a,input,select,textarea,summary):focus-visible{outline:3px solid #3b8cff;outline-offset:2px}
.in{max-width:1100px;margin:auto}.head{background:var(--bg);padding:0 max(5vw,16px)}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 0 6px;color:var(--go)}.logo{height:54px;width:auto;display:block;max-width:62vw}
.top button{min-height:44px;font-weight:600;text-decoration:underline;text-underline-offset:4px}
nav{display:flex;gap:0 26px;flex-wrap:wrap}nav button{min-height:46px;border-bottom:3px solid transparent;font-weight:600;color:var(--soft)}nav button[aria-current]{color:var(--go);border-color:var(--go)}
.band{background:var(--deep);color:#fff;padding:0 max(5vw,16px)}.band p{color:#efe5f3}
.page{padding:36px max(5vw,16px) 56px}.page .in{display:grid;gap:40px}section{display:grid;gap:14px}
.hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,390px);gap:24px 52px;align-items:center;padding:38px 0 44px}
.hero .say{display:grid;gap:14px}.hero figure{margin:0;display:grid;gap:10px;justify-items:center;text-align:center}
.glass{width:100%;max-width:370px;display:block}.title{padding:30px 0 32px;display:grid;gap:6px}.title p{max-width:62ch}
.btn{min-height:46px;padding:9px 22px;border-radius:4px;background:var(--go);color:var(--on-go);font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;justify-self:start}
.btn.line{background:none;color:inherit;box-shadow:inset 0 0 0 1.5px currentColor}.btn:disabled{opacity:.5;cursor:default}
.band .btn{background:#fff;color:var(--deep)}.band .btn.line{background:none;color:#fff}
.reads{display:grid;gap:10px}.read{display:flex;align-items:stretch;background:#fff;color:#2f2e2e;border-radius:6px;--bg:#fff;--go:#482f5e;--soft:#646464;color-scheme:light}
.read .mark{flex:1;display:flex;gap:16px;align-items:center;text-align:left;padding:13px 16px;min-height:72px;border-radius:6px}.read .mark b{display:block;font:400 22px/1.2 var(--serif)}
.read a{display:flex;align-items:center;padding:0 18px;font-weight:600;border-left:1px solid #d3ccba}
.links{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center}.text{min-height:44px;font-weight:600;color:var(--go);text-decoration:underline;text-underline-offset:3px;display:inline-flex;align-items:center}.band .text{color:#fff}
.box{width:32px;height:32px;flex:none;border-radius:6px;border:2px solid var(--soft);display:grid;place-items:center;background:var(--bg)}
.on>.box{background:var(--go);border-color:var(--go)}.some>.box{background:linear-gradient(0deg,var(--go) 50%,var(--bg) 50%)}.box svg{display:none;width:19px}.on>.box svg{display:block}
.week{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px}.week button{display:grid;gap:8px;justify-items:center;padding:12px 2px;border-radius:6px;background:var(--tint);font-size:15px;line-height:1.25}.week button[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--go)}
.note{background:var(--tint);border-radius:6px;padding:20px 22px;display:grid;gap:10px}.note p{max-width:70ch}
.chips{display:flex;flex-wrap:wrap;gap:8px}.chip{min-height:40px;padding:6px 15px;border-radius:22px;background:var(--tint);font-size:15px;font-weight:600;display:inline-flex;align-items:center}button.chip{min-height:44px}.chip[aria-pressed=true]{background:var(--go);color:var(--on-go)}
.rows{list-style:none}.rows>li{border-bottom:1px solid var(--line)}
.day{display:grid;grid-template-columns:96px repeat(3,minmax(0,1fr));gap:0 14px;align-items:center;padding:5px 0}.day.now{background:var(--tint);box-shadow:-12px 0 var(--tint),12px 0 var(--tint)}.day p{grid-column:2/-1;padding-bottom:6px}
.day button{display:flex;gap:12px;align-items:center;text-align:left;min-height:48px;line-height:1.3}.day.heads{font-size:15px;font-weight:600;color:var(--soft)}
.row{display:flex;align-items:center;gap:4px 12px;justify-content:space-between;flex-wrap:wrap}
.person{display:grid;grid-template-columns:minmax(0,230px) minmax(0,1fr) 100px;gap:6px 18px;align-items:center;padding:12px 0}.person>span:last-child{text-align:right}.person span span{display:block}
.bar{height:12px;border-radius:6px;background:var(--tint);overflow:hidden}.bar i{display:block;height:100%;background:var(--go);border-radius:6px}
form,.form{display:grid;gap:14px;max-width:640px}label,.lab{display:grid;gap:5px;font-weight:600;font-size:15px}fieldset{border:0;margin:0;padding:0;display:grid;gap:2px}legend{font-weight:600;font-size:15px;padding:0}
input:not([type=checkbox]),select,textarea{width:100%;min-height:48px;padding:10px 12px;font-size:17px;font-weight:400;border:1.5px solid var(--soft);border-radius:4px;background:var(--bg);color:var(--ink)}
textarea{min-height:110px;resize:vertical;line-height:1.45}.tick{display:flex;gap:12px;align-items:center;font-weight:400;font-size:16px;min-height:44px}.tick input{width:24px;height:24px;flex:none;accent-color:#7d55a3}
.post{padding:20px 0;border-bottom:1px solid var(--line);display:grid;gap:8px;max-width:760px}.post:first-child{padding-top:0}.post>p,.reply p,.pre{white-space:pre-wrap}
.reply{background:var(--tint);border-radius:6px;padding:10px 14px}.acts{display:flex;gap:4px 20px;flex-wrap:wrap}.acts .text{font-size:15px}.amen[aria-pressed=true]{text-decoration-thickness:3px}
.helps{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:16px}.help{background:var(--tint);border-radius:6px;padding:20px;display:grid;gap:8px;align-content:start;justify-items:start}
details{border-bottom:1px solid var(--line)}summary{min-height:52px;display:flex;align-items:center;gap:12px;cursor:pointer;font:400 20px/1.2 var(--serif);color:var(--go);list-style:none}summary::-webkit-details-marker{display:none}summary::before{content:'+';font:400 26px/1 'Open Sans',sans-serif;width:18px}details[open]>summary::before{content:'–'}details>div{padding:0 0 18px 30px;display:grid;gap:10px;max-width:72ch}
.tag{font:600 13px/1 'Open Sans',sans-serif;padding:5px 9px;border-radius:12px;background:#f4c95d;color:#2f2e2e}
.nums{display:flex;flex-wrap:wrap;gap:16px 36px}.nums div{font-size:15px;color:#efe5f3}.nums b{display:block;font:400 42px/1 var(--serif);color:#fff}
.mail{border:1px solid var(--line);border-radius:6px;overflow:hidden;background:#fff;color-scheme:light;max-width:660px}.mail>p{padding:12px 20px;background:#f3edf6;color:#2f2e2e;font-size:15px}
.sign{min-height:min(720px,92vh)}.sign form{width:100%;max-width:430px}.sign input:not([type=checkbox]){background:#fff;color:#2f2e2e;border-color:#fff}
.bad{color:light-dark(#a3122c,#ff9aa8)}.band .bad{color:#ffd0d6}
.demo{background:#f4c95d;color:#2f2e2e;font-size:15px;padding:8px max(5vw,16px)}.demo .in{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center;justify-content:space-between}.demo label{display:flex;align-items:center;gap:8px}.demo input:not([type=checkbox]){width:auto;min-height:40px;padding:4px 10px;background:#fff;color:#2f2e2e;font-size:16px;color-scheme:light}
.toast{font:400 16px/1.4 'Open Sans',system-ui,sans-serif;position:fixed;left:50%;bottom:22px;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 32px);background:#24152f;color:#fff;padding:8px 20px;min-height:52px;border-radius:6px;display:flex;gap:18px;align-items:center;box-shadow:0 0 0 1px #ffffff40,0 8px 26px #0006;z-index:9}.toast button{min-height:44px;font-weight:700;color:#f4c95d}.toast:empty{display:none}
.wait{padding:90px 20px;text-align:center}
@media(max-width:720px){.hero{grid-template-columns:minmax(0,1fr);padding:26px 0 34px}.hero:not(.sign) .glass{max-width:290px}.sign figure{order:-1}.sign .glass{max-width:200px}.logo{height:44px}nav{justify-content:space-between;gap:0 8px}nav button{font-size:15px}
.person{grid-template-columns:minmax(0,1fr) auto}.person .bar{grid-column:1/-1;grid-row:2}.day{grid-template-columns:minmax(0,1fr);padding:12px 0}.day p{grid-column:1}.day.heads{display:none}.read a{padding:0 14px}}
@media(prefers-reduced-motion:no-preference){.glass.pop{animation:pop .5s}@keyframes pop{40%{transform:scale(1.03)}}}`;
const TICK = '<span class="box" aria-hidden="true"><svg viewBox="0 0 18 18"><path d="M3 9.5 7.2 14 15 4.5" fill="none" stroke="var(--bg)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
const KINDS = {reflection: 'Reflection', question: 'Question', prayer: 'Prayer request'};
const VERSIONS = ['ESV', 'NIV', 'NLT', 'CSB', 'NKJV', 'KJV', 'NASB'];
const CSS_escape = s => s.replace(/["\\]/g, '\\$&');
const paras = s => s.trim().split(/\n\s*\n/).map(x => `<p class="pre">${esc(x)}</p>`).join('');
const clip = u => /^https?:\/\//.test(u || '') ? `<a class="text" href="${esc(u)}" target="_blank" rel="noopener">Watch or listen</a>` : '';

/* ======================================================================
   SCREENS
   ====================================================================== */
class ReadingPlan extends HTMLElement {
  connectedCallback() {
    if (this.store) return;
    this.cfg = {...SETTINGS};
    for (const k in SETTINGS) { const v = this.getAttribute(k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())); if (v !== null) this.cfg[k] = v; }
    if (!this.hasAttribute('theme')) this.setAttribute('theme', this.cfg.theme);
    if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(Object.assign(document.createElement('link'), {rel: 'stylesheet', href: FONTS}));
    this.root = this.attachShadow({mode: 'open'});
    this.root.innerHTML = `<style>${CSS}</style><div class="app"></div><div class="toast" role="status"></div>`;
    this.app = this.root.querySelector('.app'); this.toastEl = this.root.querySelector('.toast');
    this.ui = {view: 'today', kind: 'all'};
    this.drafts = keep.get('reading-plan-drafts', 'sessionStorage') || {};     // half-typed text survives a reload
    this.version = keep.get('reading-plan-version') || this.cfg.bibleVersion;
    const q = new URLSearchParams(location.search);
    this.joinCode = q.get('join') || ''; this.stopToken = q.get('unsubscribe') || '';
    this.store = this.cfg.supabaseUrl && this.cfg.supabaseKey ? new LiveStore(this.cfg) : new DemoStore(this.cfg);
    this.root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) this.act(b.dataset.a, b.dataset.v, b); });
    this.root.addEventListener('submit', e => { e.preventDefault(); this.submit(e.target); });
    this.root.addEventListener('input', e => { const t = e.target; if (t.dataset.keep !== undefined) { this.drafts[t.id] = t.type === 'checkbox' ? t.checked : t.value; this.saveDrafts(); } });
    this.root.addEventListener('change', e => this.changed(e.target));
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.d && Date.now() - this.loaded > 300000) this.refresh().catch(() => {}); });
    if (this.stopToken) { this.app.innerHTML = '<div class="wait"><h2>Stop the weekly email?</h2><p>You will still be able to use the reading plan.</p><p style="margin-top:16px"><button class="btn" data-a="stop-email">Stop the emails</button></p></div>'; return; }
    this.app.innerHTML = '<p class="wait">Opening the reading plan…</p>';
    this.store.start().then(s => this.go(s)).catch(e => this.broken(e));
  }
  saveDrafts() { keep.set('reading-plan-drafts', this.drafts, 'sessionStorage'); }
  clear(...ids) { ids.forEach(i => delete this.drafts[i]); this.saveDrafts(); }
  broken(e) { console.error(e); this.app.innerHTML = `<div class="wait"><h2>The reading plan could not load</h2><p>${esc(e.message || 'Check your connection.')}</p><p style="margin-top:16px"><button class="btn" data-a="retry">Try again</button></p></div>`; }
  async go(state) { this.ui.step = state === 'in' ? null : state === 'join' ? 'join' : 'email'; if (state === 'in') await this.refresh(); else this.draw(); }
  async refresh() { this.d = await this.store.load(); this.starts = bookStarts(this.d.plan); this.loaded = Date.now(); this.draw(); }
  toast(text, undo) { clearTimeout(this.tt); this.undo = undo; this.toastEl.innerHTML = `<span>${esc(text)}</span>${undo ? '<button data-a="undo">Undo</button>' : ''}`; this.tt = setTimeout(() => this.toastEl.innerHTML = '', 6000); }

  /* facts the screens share. A check mark is "2027-01-01|ot": a day and a column. */
  get today() { return this.store.today(); }
  mine(p) { return TRACKS.filter(t => this.d.me.tracks.includes(t.id) && p[t.id]); }
  has(p, t) { return this.d.done.has(`${p.day}|${t.id}`); }
  share(p) { const m = this.mine(p); return m.length ? m.filter(t => this.has(p, t)).length / m.length : 0; }
  open(p) { return this.mine(p).filter(t => !this.has(p, t)).map(t => `${p.day}|${t.id}`); }
  days() { return this.d.plan.filter(p => this.mine(p).length); }
  behind() { return this.days().filter(p => p.day < this.today).flatMap(p => this.open(p)); }
  tally() { const a = this.days().flatMap(p => this.mine(p).map(t => this.has(p, t))); return [a.filter(Boolean).length, a.length]; }
  focusDay() {
    const days = this.days();
    return days.find(p => p.day === this.ui.day) || days.find(p => p.day === this.today) || days.find(p => p.day < this.today && p.day >= mondayOf(this.today) && this.share(p) < 1) || days.find(p => p.day > this.today) || days.at(-1);
  }
  books() {
    const m = new Map();
    for (const p of this.days()) for (const t of this.mine(p)) for (const s of passages(p[t.id])) { const b = bookOf(s); m.set(b, (m.get(b) ?? true) && this.has(p, t)); }
    return [...m].filter(([, all]) => all).map(([b]) => b);
  }
  intro(b) { const i = this.d.intros[b]; return i?.body && (i.reviewed || this.d.me.leader) ? i : null; }   // readers only see intros a leader has approved

  draw() {
    const was = this.root.activeElement, mark = was && (was.id ? '#' + was.id : was.dataset.a ? `[data-a="${was.dataset.a}"][data-v="${CSS_escape(was.dataset.v || '')}"]` : '');
    const sel = was && 'selectionStart' in was ? was.selectionStart : null, opened = [...this.root.querySelectorAll('details[open]')].map(x => x.id);
    this.app.innerHTML = this.ui.step ? this.signIn() : this.shell();
    for (const el of this.root.querySelectorAll('[data-keep]')) if (el.id in this.drafts) el.type === 'checkbox' ? el.checked = this.drafts[el.id] : el.value = this.drafts[el.id];
    for (const id of opened) if (id) { const x = this.root.getElementById(id); if (x) x.open = true; }
    const back = mark && this.root.querySelector(mark);
    if (back) { back.focus({preventScroll: true}); if (sel !== null) try { back.setSelectionRange(sel, sel); } catch {} }
    if (this.root.getElementById('plan-text')) this.previewPlan();
    if (this.root.getElementById('mail')) this.previewMail();
  }
  demoBar() { return this.store.demo ? `<div class="demo"><div class="in"><span>Demo: the people and posts are samples.</span><label>Pretend today is <input type="date" id="demo-day" value="${this.today}"></label></div></div>` : ''; }
  brand() { return this.cfg.logo === 'off' ? `<b>${esc(this.cfg.planTitle)}</b>` : LOGO; }
  trackBoxes(id, on) { return `<fieldset><legend>What would you like to read?</legend>${TRACKS.map(t => `<label class="tick"><input type="checkbox" id="${id}-${t.id}" ${on.includes(t.id) ? 'checked' : ''}>${t.name}</label>`).join('')}</fieldset>`; }
  pickedTracks(id) { const t = TRACKS.filter(x => this.root.getElementById(`${id}-${x.id}`).checked).map(x => x.id); if (!t.length) throw new Error('Choose at least one thing to read.'); return t; }
  signIn() {
    const {step, error} = this.ui, demo = this.store.demo, err = error ? `<p class="bad" role="alert">${esc(error)}</p>` : '';
    const part = {
      email: `<h1>${esc(this.cfg.planTitle)}</h1><p>Read the Bible with ${esc(this.cfg.churchName)} this year. Each day you read lights a pane of your window.</p>
        <form data-f="email"><label>Your email<input id="email" type="email" autocomplete="email" inputmode="email" required data-keep></label>${err}<button class="btn">Continue</button></form>
        <p class="small">No password. You stay signed in on this device.</p>${demo ? '<button class="text" style="justify-self:start" data-a="skip">Skip sign-in and look around</button>' : ''}`,
      code: `<h1>Check your email</h1><p>We sent a code to ${esc(this.store.email)}.${demo ? ' (Not really. This is the demo, so any digits work.)' : ' It can take a minute, and may land in spam.'}</p>
        <form data-f="code"><label>Code<input id="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,12}" required ${demo ? 'value="123456"' : ''}></label>${err}<button class="btn">Sign in</button></form>
        <button class="text" style="justify-self:start" data-a="other-email">Use a different email or send a new code</button>`,
      join: `<h1>Welcome</h1><p>You only do this once, and you can change it later.</p>
        <form data-f="join"><label>Your name, as others will see it<input id="name" autocomplete="name" maxlength="60" required data-keep></label>
        ${demo || this.joinCode ? '' : '<label>Church code<input id="join" autocomplete="off" data-keep></label>'}
        ${this.trackBoxes('join', ['ot', 'ps', 'nt'])}
        <fieldset><label class="tick"><input type="checkbox" id="share" checked data-keep>Let others in the church see my progress</label><label class="tick"><input type="checkbox" id="weekly" checked data-keep>Email me the readings once a week</label></fieldset>${err}<button class="btn">Start reading</button></form>`,
    }[step];
    return `<div class="head"><div class="in"><div class="top" style="padding-bottom:14px">${this.brand()}</div></div></div><div class="band"><div class="in hero sign"><div class="say">${part}</div><figure>${glass(261, i => i < 170 ? 1 : 0, 'A round stained-glass window around the church crest, partly lit')}</figure></div></div>${this.demoBar()}`;
  }
  shell() {
    const {view} = this.ui, tabs = [['today', 'Today'], ['plan', 'Plan'], ['together', 'Together'], ['talk', 'Talk'], ['helps', 'Helps'], ...(this.d.me.leader ? [['manage', 'Manage']] : [])];
    const [hero, body] = view === 'today' ? this.todayView() : this[view]();
    return `<div class="head"><div class="in"><div class="top">${this.brand()}<button data-a="view" data-v="me">${esc(this.d.me.name)}</button></div>
      <nav aria-label="Reading plan">${tabs.map(([k, t]) => `<button data-a="view" data-v="${k}"${k === view ? ' aria-current="page"' : ''}>${t}</button>`).join('')}</nav></div></div>
      <div class="band"><div class="in">${hero}</div></div><div class="page"><div class="in">${body}</div></div>${this.demoBar()}`;
  }
  head(h, p = '') { return `<div class="title"><h1>${h}</h1>${p ? `<p>${p}</p>` : ''}</div>`; }
  empty() { return [this.head('No plan yet'), `<p>${this.d.me.leader ? 'Add your church’s readings on the Manage tab.' : 'The readings have not been added yet. Check back soon.'}</p>`]; }

  todayView() {
    const {plan, church: c, notes, me} = this.d; if (!plan.length) return this.empty();
    const p = this.focusDay(), items = this.mine(p), open = this.open(p), due = this.behind(), books = this.books(), [got, all] = this.tally(), days = this.days();
    const monday = mondayOf(p.day), week = days.filter(x => x.day >= monday && x.day < addDays(monday, 7)), thisWeek = monday === mondayOf(this.today), note = notes[monday];
    const today = [...new Set(items.flatMap(t => passages(p[t.id])).map(bookOf))], fresh = today.filter(b => this.starts[b] === p.day && this.intro(b)), known = today.filter(b => !fresh.includes(b) && this.intro(b));
    const posts = this.d.posts.filter(x => x.day === p.day), others = Math.max(0, ...TRACKS.map(t => c.perDay[p.day]?.[t.id] || 0));
    const missed = due.length && days.find(x => x.day < this.today && this.open(x).length);
    return [`<div class="hero"><div class="say"><p>${p.day === this.today ? 'Today' : p.day > this.today ? 'Coming up' : 'Earlier reading'}</p><h1>${longDay(p.day)}</h1>${p.note ? `<p>${esc(p.note)}</p>` : ''}
        <div class="reads">${items.map(t => `<div class="read"><button class="mark${this.has(p, t) ? ' on' : ''}" role="checkbox" aria-checked="${this.has(p, t)}" data-a="mark" data-v="${p.day}|${t.id}">${TICK}<span><span class="small soft">${t.name}</span><b>${esc(p[t.id])}</b></span></button><a target="_blank" rel="noopener" aria-label="Read ${esc(p[t.id])} in the ${esc(this.version)}" href="https://www.biblegateway.com/passage/?${esc(new URLSearchParams({search: p[t.id], version: this.version}))}">Read</a></div>`).join('')}</div>
        ${open.length > 1 ? `<button class="btn line" data-a="mark-day" data-v="${p.day}">Check off all ${open.length}</button>` : !open.length ? '<p><b>All done for this day.</b></p>' : ''}
        ${others ? `<p class="small">${plural(others, 'person has', 'people have')} read along on this day.</p>` : ''}</div>
        <figure>${glass(days.length, i => this.share(days[i]), `Your window: ${got} of ${all} readings done`)}<figcaption>${got} of ${all} readings done</figcaption></figure></div>`,
      `<section><h2>${thisWeek ? 'This week' : 'Week of ' + shortDay(monday)}</h2><div class="week">${week.map(x => { const s = this.share(x); return `<button data-a="day" data-v="${x.day}" class="${s === 1 ? 'on' : s ? 'some' : ''}" aria-pressed="${x.day === p.day}" aria-label="${esc(`${longDay(x.day)}, ${s === 1 ? 'done' : s ? 'partly done' : 'not done'}`)}"><b>${fmt(x.day, {weekday: 'short'})}</b>${TICK}<span>${shortDay(x.day)}</span></button>`; }).join('')}</div></section>
      ${note && (note.message || note.question || note.clip_url) ? `<div class="note"><h3>A note for ${thisWeek ? 'this week' : 'that week'}</h3>${note.message ? paras(note.message) : ''}${note.question ? `<p><b>To talk about:</b> ${esc(note.question)}</p>` : ''}${clip(note.clip_url)}</div>` : ''}
      ${fresh.map(b => `<div class="note"><h3>Starting ${esc(b)}</h3>${paras(this.intro(b).body)}${clip(this.intro(b).clip_url)}</div>`).join('')}
      ${known.length ? `<section>${known.map(b => `<details id="about-${esc(b.replace(/\W/g, ''))}"><summary>About ${esc(b)}</summary><div>${paras(this.intro(b).body)}${clip(this.intro(b).clip_url)}</div></details>`).join('')}</section>` : ''}
      ${missed ? `<div class="note"><p><b>${plural(due.length, 'earlier reading')} still open.</b> You don’t have to catch up before you go on. Today’s reading counts just the same.</p><div class="links"><button class="text" data-a="day" data-v="${missed.day}">Go to ${shortDay(missed.day)}</button><button class="text" data-a="caught-up">Check them all off</button></div></div>` : ''}
      <section><h2>Talk about these readings</h2><div>${posts.map(x => this.post(x)).join('')}</div>${this.composer('today', p.day)}</section>
      ${books.length ? `<section><h2>Books you’ve finished</h2><div class="chips">${books.map(b => `<span class="chip">${esc(b)}</span>`).join('')}</div></section>` : ''}
      <p class="soft small">You are reading: ${tracksName(me.tracks)}. <button class="text" data-a="view" data-v="me">Change what I read</button></p>`];
  }

  plan() {
    const days = this.days(), due = this.behind(), [got, all] = this.tally(); if (!days.length) return this.empty();
    const months = [...new Set(days.map(p => p.day.slice(0, 7)))], cur = months.includes(this.ui.month) ? this.ui.month : months.filter(m => m <= this.today.slice(0, 7)).at(-1) || months[0];
    const rows = days.filter(p => p.day.startsWith(cur)), cols = TRACKS.filter(t => this.d.me.tracks.includes(t.id));
    const letter = this.d.intros.Welcome?.body;
    return [this.head(esc(this.cfg.planTitle), `${got} of ${plural(all, 'reading')} done`),
      `${letter ? `<details id="letter"><summary>Welcome to the plan</summary><div>${paras(letter)}</div></details>` : ''}
      <div class="chips" role="group" aria-label="Month">${months.map(m => `<button class="chip" data-a="month" data-v="${m}" aria-pressed="${m === cur}">${fmt(m + '-01', {month: 'short'})}</button>`).join('')}</div>
      <section><h2>${fmt(cur + '-01', {month: 'long', year: 'numeric'})}</h2><ul class="rows"><li class="day heads"><span>Date</span>${cols.map(t => `<span>${t.name}</span>`).join('')}</li>
      ${rows.map(p => `<li class="day${p.day === this.today ? ' now' : ''}"><b>${fmt(p.day, {weekday: 'short'})} ${+p.day.slice(8)}${p.day === this.today ? ' (today)' : ''}</b>${cols.map(t => p[t.id] ? `<button class="${this.has(p, t) ? 'on' : ''}" role="checkbox" aria-checked="${this.has(p, t)}" data-a="mark" data-v="${p.day}|${t.id}">${TICK}<span>${esc(p[t.id])}</span></button>` : '<span></span>').join('')}${p.note ? `<p class="soft small">${esc(p.note)}</p>` : ''}</li>`).join('')}</ul></section>
      ${due.length ? `<div class="note"><p>Already read these on paper or somewhere else? Check off all ${plural(due.length, 'earlier reading')} at once.</p><button class="btn line" data-a="caught-up">Check off everything before today</button></div>` : ''}`];
  }

  total() { const {plan, church: c} = this.d; return plan.reduce((n, p) => n + TRACKS.reduce((m, t) => m + (c.perDay[p.day]?.[t.id] || 0) * (p[t.id] ? chapters(p[t.id]) : 0), 0), 0); }
  together() {
    const {plan, church: c, me} = this.d, now = Math.max(0, ...TRACKS.map(t => c.perDay[this.today]?.[t.id] || 0)), size = t => plan.filter(p => p[t]).length;
    const light = p => { const t = TRACKS.filter(t => p[t.id]), of = t.reduce((n, t) => n + c.readers[t.id], 0); return of ? t.reduce((n, t) => n + (c.perDay[p.day]?.[t.id] || 0), 0) / of : 0; };
    const people = [...c.people].sort((a, b) => (b.last || '').localeCompare(a.last || '') || a.name.localeCompare(b.name));
    return [`<div class="hero"><div class="say"><h1>Our window</h1><p>Each pane is one day of the plan. It glows brighter as more of us finish it.</p>
        <div class="nums"><div><b>${this.total().toLocaleString('en-US')}</b>chapters read together</div><div><b>${c.members.toLocaleString('en-US')}</b>${c.members === 1 ? 'person' : 'people'} taking part</div>${now ? `<div><b>${now.toLocaleString('en-US')}</b>reading today</div>` : ''}</div></div>
        <figure>${glass(plan.length, i => light(plan[i]), `Church window: ${this.total()} chapters read together`)}</figure></div>`,
      `<section><div><h2>Who is reading</h2><p class="soft">Most recent readers first. This isn’t a race, so nobody is ranked.</p></div>
        <ul class="rows">${people.map(p => { const of = p.tracks.reduce((n, t) => n + size(t), 0); return `<li class="person"><span><b>${esc(p.name)}${p.id === me.id ? ' (you)' : ''}</b><span class="soft small">${tracksName(p.tracks)}</span></span><span class="bar"><i style="width:${of ? Math.min(100, 100 * p.done / of) : 0}%"></i></span><span class="soft small">${p.done} of ${of}</span></li>`; }).join('')}</ul></section>
      <p class="soft small">${me.share ? 'Others can see your progress.' : 'Your progress is hidden from others.'} <button class="text" data-a="view" data-v="me">Change that</button></p>`];
  }

  talk() {
    const {kind} = this.ui, posts = this.d.posts.filter(p => kind === 'all' || p.kind === kind);
    return [this.head('Talk about it', 'Share what stood out, ask a question, or ask for prayer. Everyone who has joined can read this.'),
      `${this.composer('talk')}
      <section><div class="chips" role="group" aria-label="Show">${[['all', 'Everything'], ['reflection', 'Reflections'], ['question', 'Questions'], ['prayer', 'Prayer']].map(([k, t]) => `<button class="chip" data-a="kind" data-v="${k}" aria-pressed="${k === kind}">${t}</button>`).join('')}</div>
      <div>${posts.map(p => this.post(p)).join('') || '<p class="soft">Nothing here yet. Yours could be the first.</p>'}</div>
      ${this.d.more ? '<button class="btn line" data-a="older">Show older posts</button>' : ''}</section>`];
  }
  composer(where, day = '') {
    return `<form data-f="post" data-day="${day}" data-where="${where}"><label>${day ? 'What stood out to you?' : 'New post'}<textarea id="post-${where}" maxlength="4000" required data-keep></textarea></label>
      <div class="links"><label style="flex:1 1 190px">This is a<select id="kind-${where}" data-keep>${Object.entries(KINDS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label><button class="btn" style="align-self:end">Post</button></div></form>`;
  }
  del(what, x) {
    if (!x.mine && !this.d.me.leader) return '';
    const key = what + ':' + x.id, sure = this.ui.sure === key;
    return `<button class="text" data-a="${sure ? 'delete' : 'sure'}" data-v="${esc(key)}">${sure ? 'Yes, delete it' : 'Delete'}</button>`;
  }
  when(at) { return shortDay(iso(new Date(at))); }
  post(p) {
    const r = p.day && this.d.plan.find(x => x.day === p.day);
    return `<article class="post"><div class="small"><b>${esc(p.name)}</b> <span class="soft">· ${KINDS[p.kind]}${p.kind === 'prayer' ? '' : this.ui.view === 'today' ? '' : r ? `, reading for ${shortDay(p.day)}` : ''} · ${this.when(p.at)}</span></div><p>${esc(p.body)}</p>
      ${p.comments.map(c => `<div class="reply"><div class="row small"><span><b>${esc(c.name)}</b> <span class="soft">· ${this.when(c.at)}</span></span>${this.del('comment', c)}</div><p>${esc(c.body)}</p></div>`).join('')}
      <div class="acts"><button class="text amen" data-a="amen" data-v="${esc(p.id)}" aria-pressed="${p.amened}">${p.kind === 'prayer' ? (p.amened ? 'You’re praying' : 'I’m praying') : 'Amen'}${p.amens ? ` (${p.amens})` : ''}</button><button class="text" data-a="reply" data-v="${esc(p.id)}">Reply</button>${this.del('post', p)}</div>
      ${this.ui.reply === p.id ? `<form data-f="comment" data-id="${esc(p.id)}"><label>Your reply<textarea id="reply-${esc(p.id)}" maxlength="2000" required data-keep></textarea></label><button class="btn">Reply</button></form>` : ''}</article>`;
  }

  helps() {
    const {me, intros} = this.d, books = Object.keys(this.starts).sort((a, b) => this.starts[a] < this.starts[b] ? -1 : this.starts[a] > this.starts[b] ? 1 : 0), all = [...(me.leader ? ['Welcome'] : []), ...books].filter(b => this.intro(b)), drafts = all.filter(b => !intros[b].reviewed).length;
    const open = h => h.url && /^(https?|blob):/.test(h.url) ? `<a class="text" href="${esc(h.url)}" target="_blank" rel="noopener">${h.file ? 'Open ' + esc(h.file) : 'Open'}</a>` : h.file ? `<span class="soft small">${esc(h.file)} (the demo forgets files when you reload)</span>` : '';
    const edit = b => { const i = intros[b], k = b.replace(/\W/g, ''); return this.ui.edit === b ? `<form data-f="intro" data-book="${esc(b)}"><label>Introduction<textarea id="intro-${k}" rows="8" maxlength="4000" required>${esc(i.body)}</textarea></label><label>Link to a short clip (optional)<input id="clip-${k}" type="url" placeholder="https://" value="${esc(i.clip_url)}"></label><div class="links"><button class="btn">Save and approve</button><button type="button" class="text" data-a="edit" data-v="">Cancel</button></div></form>`
      : `${paras(i.body)}<div class="acts">${clip(i.clip_url)}${me.leader ? `<button class="text" data-a="edit" data-v="${esc(b)}">Edit</button>${i.reviewed ? '' : `<button class="text" data-a="approve" data-v="${esc(b)}">Approve</button>`}` : ''}</div>`; };
    return [this.head('Helps', 'Introductions to each book, plus videos, guides and handouts.'),
      `<div class="helps">${this.d.helps.map(h => `<article class="help"><h3>${esc(h.title)}</h3>${h.note ? `<p>${esc(h.note)}</p>` : ''}<div class="acts">${open(h)}${me.leader ? this.del('help', h) : ''}</div></article>`).join('') || '<p>Nothing has been added yet.</p>'}</div>
      ${all.length ? `<section><h2>About each book</h2>${me.leader && drafts ? `<div class="note"><p><b>${plural(drafts, 'introduction')} waiting for review.</b> Readers won’t see an introduction, here or in the weekly email, until a leader approves it.</p></div>` : '<p class="soft">In the order we read them.</p>'}
        <div>${all.map(b => `<details id="book-${esc(b.replace(/\W/g, ''))}"><summary><span>${b === 'Welcome' ? 'Welcome letter' : esc(b)}</span>${intros[b].reviewed ? '' : '<span class="tag">Draft</span>'}<span class="soft small" style="margin-left:auto;font-family:'Open Sans',sans-serif">${this.starts[b] ? shortDay(this.starts[b]) : ''}</span></summary><div>${edit(b)}</div></details>`).join('')}</div></section>` : ''}
      ${me.leader ? `<section><h2>Add a help</h2><p class="soft">Only leaders see this form.</p><form data-f="help"><label>Title<input id="help-title" maxlength="120" required data-keep></label><label>A line about it<textarea id="help-note" maxlength="1000" data-keep></textarea></label>
        <label>Web link<input id="help-url" type="url" placeholder="https://" data-keep></label><label>Or upload a file (PDF, picture or audio)<input id="help-file" type="file"></label><button class="btn">Add it</button></form></section>` : ''}`];
  }

  weeks() { const a = [...new Set(this.d.plan.map(p => mondayOf(p.day)))], i = a.findIndex(w => w >= mondayOf(this.today)); return i < 0 ? a.slice(-1) : a.slice(i, i + 10); }
  manage() {
    const weeks = this.weeks(), w = weeks.includes(this.ui.week) ? this.ui.week : weeks[1] || weeks[0], n = this.d.notes[w] || {}, year = (this.d.plan.at(-1)?.day || this.today).slice(0, 4);
    this.ui.week = w;
    return [this.head('Manage', 'Only leaders see this tab.'),
      `${w ? `<section><h2>Weekly email</h2><p class="soft" style="max-width:66ch">The readings, book introductions and chapter count fill themselves in. A note, a question or a clip is optional, and also shows on everyone’s Today page that week.</p>
        <form data-f="week"><label>Week of<select id="week">${weeks.map(x => `<option value="${x}"${x === w ? ' selected' : ''}>${fmt(x, {month: 'long', day: 'numeric'})}${this.d.notes[x]?.message ? ' (has a note)' : ''}</option>`).join('')}</select></label>
        <label>A note from Pastor Jon<textarea id="week-message" maxlength="4000">${esc(n.message)}</textarea></label><label>A question to talk about<input id="week-question" maxlength="400" value="${esc(n.question)}"></label><label>Link to a short clip<input id="week-clip" type="url" placeholder="https://" value="${esc(n.clip_url)}"></label>
        <div class="links"><button class="btn">Save</button>${this.store.demo ? '' : '<button type="button" class="btn line" data-a="test-email">Send me a test</button>'}</div></form><h3>Preview</h3><div id="mail" class="mail"></div></section>` : ''}
      <section><h2>Reading plan</h2><p class="soft" style="max-width:66ch">To replace the plan, choose a CSV file, or copy the cells from Excel or Google Sheets and paste them. The columns are date, Old Testament, Psalms, New Testament, and an optional note.</p>
      <div class="form"><label>CSV file<input id="plan-file" type="file" accept=".csv,.tsv,.txt,text/csv"></label>
        <label>Or paste it here<textarea id="plan-text" rows="8" data-keep placeholder="Jan 1, Genesis 1-3, Psalm 1, Matthew 1"></textarea></label>
        <label>Year, for dates like “Jan 1”<input id="plan-year" type="number" min="2026" max="2100" value="${year}" data-keep></label><div id="plan-preview" aria-live="polite"></div></div></section>`];
  }
  previewMail() {
    const val = id => this.root.getElementById(id).value, {me, plan, intros} = this.d;
    const m = weeklyEmail({monday: this.ui.week, plan, intros: Object.fromEntries(Object.entries(intros).filter(([, i]) => i.reviewed || this.store.demo)), note: {message: val('week-message'), question: val('week-question'), clip_url: val('week-clip')}, tracks: me.tracks, churchName: this.cfg.churchName, planTitle: this.cfg.planTitle, url: this.cfg.siteUrl || location.origin + location.pathname, total: this.total()});
    this.root.getElementById('mail').innerHTML = `<p><b>Subject:</b> ${esc(m.subject)}</p>${m.html}`;
  }
  previewPlan() {
    const val = id => this.root.getElementById(id).value, box = this.root.getElementById('plan-preview'), text = val('plan-text'), line = p => TRACKS.map(t => p[t.id]).filter(Boolean).map(esc).join(' · ');
    if (!text.trim()) { this.ready = null; box.innerHTML = `<p class="soft">The current plan has ${plural(this.d.plan.length, 'day')}.</p>`; return; }
    const {errors, days} = parsePlan(text, +val('plan-year') || +this.today.slice(0, 4));
    this.ready = errors.length || !days.length ? null : days;
    box.innerHTML = errors.length ? `<p class="bad"><b>Fix ${plural(errors.length, 'line')} first</b></p><ul class="rows">${errors.slice(0, 8).map(e => `<li>${esc(e)}</li>`).join('')}</ul>`
      : days.length ? `<p><b>${plural(days.length, 'day')}</b>, ${longDay(days[0].day)} to ${longDay(days.at(-1).day)}, ${days.at(-1).day.slice(0, 4)}.</p><ul class="rows">${days.slice(0, 4).map(p => `<li>${shortDay(p.day)}: ${line(p)}${p.note ? ` <span class="soft">(${esc(p.note)})</span>` : ''}</li>`).join('')}</ul>
      <p style="margin:14px 0" class="soft">This replaces the current plan. Check marks are kept by date and column.</p><button class="btn" data-a="save-plan">Use this plan</button>` : '';
  }

  me() {
    const {me, plan} = this.d, t = this.drafts['remind-at'] || '07:00';
    return [this.head(esc(me.name), esc(me.email)),
      `<section><h2>Your settings</h2><form data-f="me"><label>Name others see<input id="me-name" value="${esc(me.name)}" maxlength="60" required></label>${this.trackBoxes('me', me.tracks)}
        <fieldset><label class="tick"><input type="checkbox" id="me-share" ${me.share ? 'checked' : ''}>Let others see my progress</label><label class="tick"><input type="checkbox" id="me-weekly" ${me.weekly ? 'checked' : ''}>Email me the readings once a week</label></fieldset>
        <label>Bible translation for the reading links<select id="me-version">${[...new Set([this.cfg.bibleVersion, ...VERSIONS])].map(v => `<option${v === this.version ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label><button class="btn">Save</button></form></section>
      ${plan.length ? `<section><h2>Daily reminder</h2><p class="soft">Puts the reading on your own calendar, so your phone reminds you.</p><div class="form"><label>Remind me at<input type="time" id="remind-at" value="${esc(t)}" data-keep></label><div class="links"><a class="btn" id="gcal" target="_blank" rel="noopener" href="${esc(this.calendar(t).google)}">Add to Google Calendar</a>${this.cfg.downloads === 'off' ? '' : '<button class="btn line" data-a="ics">iPhone or Outlook</button>'}</div></div></section>` : ''}
      <section><h2>Keep it one tap away</h2><p style="max-width:66ch">On iPhone, open this page in Safari, tap Share, then Add to Home Screen. On Android, open the Chrome menu and choose Add to Home screen.</p></section>
      ${me.leader || this.store.demo ? '' : '<section><h2>Are you a leader?</h2><form data-f="leader"><label>Leader code<input id="leader-code" autocomplete="off" required></label><button class="btn line">Unlock the leader tools</button></form></section>'}
      <p><button class="text" data-a="sign-out">Sign out${this.store.demo ? ' and reset the demo' : ''}</button></p>`];
  }
  calendar(time) {
    const plan = this.days(), left = plan.filter(p => p.day >= this.today), use = left.length ? left : plan, c = s => s.replace(/-/g, '');
    const [h, m] = time.split(':'), start = use[0].day, from = `${c(start)}T${h}${m}00`;
    const endAt = new Date(toDate(start).setHours(+h, +m + 15)), to = `${c(iso(endAt))}T${pad(endAt.getHours())}${pad(endAt.getMinutes())}00`;
    const days = [...new Set(use.map(p => toDate(p.day).getDay()))].sort().map(d => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][d]).join(',');
    const rule = `RRULE:FREQ=WEEKLY;BYDAY=${days};UNTIL=${c(use.at(-1).day)}T235959`, url = this.cfg.siteUrl || location.origin + location.pathname;
    const name = `${this.cfg.planTitle}, ${this.cfg.churchName}`, text = s => s.replace(/([\\;,])/g, '\\$1');
    return {google: 'https://calendar.google.com/calendar/render?' + new URLSearchParams({action: 'TEMPLATE', text: name, details: url, dates: `${from}/${to}`, recur: rule}),
      ics: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Church Reading Plan//EN', 'BEGIN:VEVENT', `UID:reading-plan-${start}@reading-plan`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${from}`, `DTEND:${to}`, rule, `SUMMARY:${text(name)}`, `DESCRIPTION:${text(url)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Time to read', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')};
  }

  /* ---------- what happens on a tap ---------- */
  async mark(keys, on) {
    const before = new Set(this.books()), {done, church: c, me} = this.d, row = c.people.find(p => p.id === me.id), change = keys.filter(k => done.has(k) !== on);
    const apply = v => {
      for (const k of change) { const [d, t] = k.split('|'); v ? done.add(k) : done.delete(k); const x = c.perDay[d] ??= {}; x[t] = Math.max(0, (x[t] || 0) + (v ? 1 : -1)); }
      if (row) { row.done = this.tally()[0]; row.last = this.days().filter(p => this.share(p)).at(-1)?.day || ''; }
      this.draw();
    };
    apply(on);   // show it at once, then save
    if (on) this.root.querySelector('.glass')?.classList.add('pop');
    try { await this.store.setDone(change, on); } catch (e) { console.warn(e); apply(!on); return this.toast('That did not save. Check your connection and try again.'); }
    const book = on && this.books().find(b => !before.has(b));
    this.toast(book ? `That finishes ${book}. Well done.` : on ? (change.length > 1 ? `${change.length} readings checked off` : 'Checked off') : 'Unchecked', () => this.mark(change, !on));
  }
  async act(a, v, el) {
    const ui = this.ui;
    try {
      if (a === 'retry') location.reload();
      else if (a === 'view') { Object.assign(ui, {view: v, day: null, sure: null, reply: null, edit: null}); this.draw(); if (this.getBoundingClientRect().top < 0) this.scrollIntoView(); }
      else if (a === 'mark') await this.mark([v], !this.d.done.has(v));
      else if (a === 'mark-day') await this.mark(this.open(this.d.plan.find(p => p.day === v)), true);
      else if (a === 'caught-up') await this.mark(this.behind(), true);
      else if (a === 'undo') { const f = this.undo; this.toastEl.innerHTML = ''; await f?.(); }
      else if (['day', 'month', 'kind', 'edit'].includes(a)) { ui[a] = v; this.draw(); if (a === 'day' && this.getBoundingClientRect().top < 0) this.scrollIntoView(); }
      else if (a === 'reply') { ui.reply = ui.reply === v ? null : v; this.draw(); this.root.getElementById('reply-' + v)?.focus(); }
      else if (a === 'sure') { ui.sure = v; this.draw(); this.root.querySelector('[data-a=delete]')?.focus(); }
      else if (a === 'delete') { const [what, id] = v.split(':'); await this.store.remove(what, id); ui.sure = null; await this.refresh(); }
      else if (a === 'amen') { const p = this.d.posts.find(x => x.id === v); await this.store.amen(v, !p.amened); await this.refresh(); }
      else if (a === 'approve') { await this.store.saveIntro(v, {reviewed: true}); await this.refresh(); this.toast(`${v} is approved`); }
      else if (a === 'older') { this.store.limit += 60; await this.refresh(); }
      else if (a === 'test-email') { el.disabled = true; await this.store.testEmail(ui.week); el.disabled = false; this.toast('Sent. Check your inbox.'); }
      else if (a === 'stop-email') { el.disabled = true; await this.store.unsubscribe(this.stopToken); this.app.innerHTML = '<div class="wait"><h2>Done</h2><p>You won’t get the weekly email any more. You can turn it back on in your settings.</p></div>'; }
      else if (a === 'save-plan' && this.ready) { el.disabled = true; await this.store.savePlan(this.ready); this.clear('plan-text'); Object.assign(ui, {view: 'plan', month: null}); await this.refresh(); this.toast('The new plan is live'); }
      else if (a === 'ics') { const l = Object.assign(document.createElement('a'), {href: URL.createObjectURL(new Blob([this.calendar(this.root.getElementById('remind-at').value || '07:00').ics], {type: 'text/calendar'})), download: 'reading-plan.ics'}); l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 10000); }
      else if (a === 'skip') { await this.store.join({name: 'Alex', share: true, weekly: true, tracks: ['ot', 'ps', 'nt']}); await this.go('in'); }
      else if (a === 'other-email') { Object.assign(ui, {step: 'email', error: ''}); this.draw(); }
      else if (a === 'sign-out') { await this.store.signOut(); this.d = null; this.drafts = {}; this.saveDrafts(); this.ui = {view: 'today', kind: 'all'}; await this.go('out'); }
    } catch (e) { console.warn(e); if (el) el.disabled = false; this.toast(e.message || 'Something went wrong. Please try again.'); }
  }
  async submit(form) {
    const f = form.dataset.f, val = id => this.root.getElementById(id)?.value.trim() ?? '', on = id => this.root.getElementById(id).checked, btn = form.querySelector('.btn');
    const link = id => { const u = val(id); if (u && !/^https?:\/\//i.test(u)) throw new Error('The link should start with https://'); return u; };
    btn.disabled = true; this.ui.error = '';
    try {
      if (f === 'email') { await this.store.sendCode(val('email')); this.ui.step = 'code'; this.draw(); this.root.getElementById('code').focus(); }
      else if (f === 'code') await this.go(await this.store.checkCode(val('code').replace(/\s/g, '')));
      else if (f === 'join') { await this.store.join({name: val('name'), share: on('share'), weekly: on('weekly'), tracks: this.pickedTracks('join'), code: this.joinCode || val('join')}); this.clear('email', 'name', 'join', 'share', 'weekly'); await this.go('in'); }
      else if (f === 'post') { const w = form.dataset.where; if (!val('post-' + w)) return; await this.store.addPost({kind: val('kind-' + w), day: form.dataset.day || null, body: val('post-' + w)}); this.clear('post-' + w, 'kind-' + w); await this.refresh(); this.toast('Posted'); }
      else if (f === 'comment') { const id = form.dataset.id; if (!val('reply-' + id)) return; await this.store.addComment(id, val('reply-' + id)); this.clear('reply-' + id); this.ui.reply = null; await this.refresh(); }
      else if (f === 'help') { const url = link('help-url'); await this.store.addHelp({title: val('help-title'), note: val('help-note'), url, file: this.root.getElementById('help-file').files[0]}); this.clear('help-title', 'help-note', 'help-url'); await this.refresh(); this.toast('Added'); }
      else if (f === 'intro') { const b = form.dataset.book, k = b.replace(/\W/g, ''); await this.store.saveIntro(b, {body: val('intro-' + k), clip_url: link('clip-' + k), reviewed: true}); this.ui.edit = null; await this.refresh(); this.toast(`${b} is saved and approved`); }
      else if (f === 'week') { await this.store.saveNote(this.ui.week, {message: val('week-message'), question: val('week-question'), clip_url: link('week-clip')}); await this.refresh(); this.toast('Saved'); }
      else if (f === 'leader') { await this.store.becomeLeader(val('leader-code')); this.ui.view = 'manage'; await this.refresh(); this.toast('You now have the leader tools'); }
      else if (f === 'me') { const tracks = this.pickedTracks('me'); this.version = val('me-version'); keep.set('reading-plan-version', this.version); await this.store.saveMe({name: val('me-name'), share: on('me-share'), weekly: on('me-weekly'), tracks}); await this.refresh(); this.toast('Saved'); }
    } catch (e) { console.warn(e); const m = e.message || 'Something went wrong. Please try again.'; if (this.ui.step) { this.ui.error = m; const t = TRACKS.map(x => this.root.getElementById('join-' + x.id)?.checked); this.draw(); if (f === 'join') TRACKS.forEach((x, i) => this.root.getElementById('join-' + x.id).checked = t[i]); } else this.toast(m); }
    finally { btn.disabled = false; }
  }
  async changed(t) {
    if (t.id === 'demo-day' && t.value) { this.store.setToday(t.value); Object.assign(this.ui, {day: null, month: null, week: null}); if (this.d) await this.refresh(); }
    else if (t.id === 'week') { this.ui.week = t.value; this.draw(); }
    else if (t.id.startsWith('week-')) this.previewMail();
    else if (t.id === 'plan-file' && t.files[0]) { const box = this.root.getElementById('plan-text'); box.value = this.drafts['plan-text'] = await t.files[0].text(); this.previewPlan(); }
    else if (['plan-text', 'plan-year'].includes(t.id)) this.previewPlan();
    else if (t.id === 'remind-at' && t.value) this.root.getElementById('gcal').href = this.calendar(t.value).google;
  }
}
if (!customElements.get('church-reading-plan')) customElements.define('church-reading-plan', ReadingPlan);
})();
