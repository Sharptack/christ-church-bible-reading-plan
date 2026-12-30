/*
  Christ Church reading plan: one file, one tag.

  Use it on any web page:
      <script src="reading-plan.js"></script>
      <church-reading-plan supabase-url="..." supabase-key="..."></church-reading-plan>

  Without the two supabase settings it runs as a DEMO: sample readers, the real
  plan (from demo-data.js, which sits beside this file), and everything saved
  only in this browser.

  Every setting below can also be given on the tag, in dashes: bible-version="NIV".
*/
(() => {
const SETTINGS = {
  churchName: 'Christ Church',
  planTitle: 'One Story 2027',
  bibleVersion: 'ESV',          // default; each person can change their own
  churchCenterUrl: '',          // where people talk about the readings; empty hides the link
  siteUrl: '',                  // address to put in calendar reminders; empty = the current page
  supabaseUrl: '',              // https://xxxx.supabase.co
  supabaseKey: '',              // the "publishable" key (never the secret one)
  theme: 'light',               // light, dark, or auto (follow the page it sits in)
  logo: 'on',                   // off when the page around it already shows the church logo
  demoToday: '2027-03-26',      // demo only: the day the demo pretends it is
  downloads: 'on',              // off hides the calendar file button
};
// The Helps tab. Keep it short.
const HELPS = [
  {title: 'BibleProject', note: 'Short animated overviews. Watch the one for a book before you start it.', url: 'https://bibleproject.com/videos/'},
  {title: 'Listen instead of reading', note: 'Audio Bibles for the car, the dishes or a walk.', url: 'https://www.biblegateway.com/resources/audio/'},
  {title: 'Blue Letter Bible', note: 'Look up the original Hebrew and Greek words, plus free commentaries.', url: 'https://www.blueletterbible.org/'},
];
const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm';
const FONTS = 'https://fonts.googleapis.com/css2?family=Libre+Baskerville:wght@400;700&family=Open+Sans:wght@400;600;700&display=swap';
const HERE = document.currentScript?.src || '';

// The three columns of the printed plan. The middle one is a psalm on Monday, Wednesday and Friday, and Proverbs on Tuesday and Thursday.
const TRACKS = [
  {id: 'ot', name: 'Old Testament', about: 'About three chapters each weekday.'},
  {id: 'ps', name: 'Psalms and Proverbs', about: 'A psalm on Monday, Wednesday and Friday, and a few verses of Proverbs on Tuesday and Thursday.'},
  {id: 'nt', name: 'New Testament', about: 'One chapter each weekday.'},
];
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
const passages = reading => reading.split(';').map(s => s.trim()).filter(Boolean);
const bookOf = p => { const b = (p.match(/^((?:[1-3]\s*)?[A-Za-z][A-Za-z ]*?)(?=\s*\d|$)/) || [, p])[1].trim(); return b === 'Psalm' ? 'Psalms' : b; };
// "Genesis 4-7" is 4 chapters. "Proverbs 1:1-7" is verses of one chapter, so it counts as 1.
const chapters = reading => passages(reading).reduce((n, p) => { const m = !p.includes(':') && p.match(/(\d+)\s*[-–]\s*(\d+)$/); return n + (m ? m[2] - m[1] + 1 : 1); }, 0);
// Someone following a plan of their own has one reading a day, checked off as one.
const OWN = {id: 'own', name: 'Your plan'};
const BOOKS = ('Genesis 50,Exodus 40,Leviticus 27,Numbers 36,Deuteronomy 34,Joshua 24,Judges 21,Ruth 4,1 Samuel 31,2 Samuel 24,1 Kings 22,2 Kings 25,1 Chronicles 29,2 Chronicles 36,Ezra 10,Nehemiah 13,Esther 10,Job 42,Psalms 150,Proverbs 31,Ecclesiastes 12,Song of Solomon 8,Isaiah 66,Jeremiah 52,Lamentations 5,Ezekiel 48,Daniel 12,Hosea 14,Joel 3,Amos 9,Obadiah 1,Jonah 4,Micah 7,Nahum 3,Habakkuk 3,Zephaniah 3,Haggai 2,Zechariah 14,Malachi 4,' +
  'Matthew 28,Mark 16,Luke 24,John 21,Acts 28,Romans 16,1 Corinthians 16,2 Corinthians 13,Galatians 6,Ephesians 6,Philippians 4,Colossians 4,1 Thessalonians 5,2 Thessalonians 3,1 Timothy 6,2 Timothy 4,Titus 3,Philemon 1,Hebrews 13,James 5,1 Peter 5,2 Peter 3,1 John 5,2 John 1,3 John 1,Jude 1,Revelation 22').split(',').map(x => { const m = x.match(/^(.+) (\d+)$/); return [m[1], +m[2]]; });
const ONE_CHAPTER = new Set(BOOKS.filter(b => b[1] === 1).map(b => b[0].toLowerCase()));
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Which pane of the church's window a day lights: that day of the church's plan, or the one before it (a Saturday lights Friday's).
const paneOf = (plan, day) => { let p = null; for (const x of plan) { if (x.day > day) break; p = x.day; } return p && addDays(p, 7) > day ? p : null; };
// Chapters from one book to another, so many each day: "Ruth 4; 1 Samuel 1-2".
function bookPlan(from, to, per) {
  const all = BOOKS.slice(from, to + 1).flatMap(([b, n]) => Array.from({length: n}, (_, i) => [b, i + 1])), out = [];
  for (let i = 0; i < all.length; i += per) {
    const runs = [];
    for (const [b, c] of all.slice(i, i + per)) { const r = runs.at(-1); if (r?.[0] === b) r[2] = c; else runs.push([b, c, c]); }
    out.push(runs.map(([b, a, z]) => ONE_CHAPTER.has(b.toLowerCase()) ? b : `${b === 'Psalms' && a === z ? 'Psalm' : b} ${a === z ? a : `${a}-${z}`}`).join('; '));
  }
  return out.join('\n');
}
// A plan someone pasted or opened, one day on each line. A line may start with a date (2027-01-04, 1/4, Jan 4, Monday, January 4, 2027)
// or a number (Day 12:). Lines without a date go on the next day the person reads, from the start date. A date on a line by itself
// takes the lines under it. Columns from a spreadsheet are joined; ones that aren't readings, like a note or a heading, are left out.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], FULL_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const monthNo = w => { w = w.toLowerCase(); const i = FULL_MONTHS.indexOf(w); return i >= 0 ? i + 1 : w === 'sept' ? 9 : MONTHS.indexOf(w) + 1; };
const WEEKDAY = '(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\\.?,?\\s+)?', SEP = '[\\s:,\\-–—|\\t]';
const DATE_AT = new RegExp(`^${WEEKDAY}(?:(\\d{4})-(\\d{1,2})-(\\d{1,2})|(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?|([a-z]{3,9})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?)(?=$|${SEP})${SEP}*`, 'i');
const isReading = x => x.length <= 100 && /[a-z]/i.test(x) && !/\.\s|^(day|week)\s*\d/i.test(x) && (ONE_CHAPTER.has(x.toLowerCase()) || /^(?:[1-3]\s?)?[a-z]+\.?(?:\s+[a-z]+){0,2}\s*\d/i.test(x));
function readPlan(text, start, weekdays) {
  const days = new Map(), errors = [], next = d => { for (let i = 0; i < 7; i++, d = addDays(d, 1)) if (weekdays.includes(toDate(d).getDay())) return d; };
  if (!weekdays.length) return {days: [], errors: ['Choose at least one day of the week.']};
  let last = null, open = null;
  text.split(/\r?\n/).forEach((line, n) => {
    let rest = line.trim().replace(/^\uFEFF/, ''), day = null;
    if (!rest) return;
    const m = rest.match(DATE_AT), say = `Line ${n + 1}: “${rest.length > 40 ? rest.slice(0, 40) + '…' : rest}”`;
    if (m && !(m[7] && !monthNo(m[7]))) {
      const [y, mo, d] = m[1] ? [+m[1], +m[2], +m[3]] : m[4] ? [m[6] ? +m[6] % 100 + (m[6].length === 2 ? 2000 : Math.floor(+m[6] / 100) * 100) : null, +m[4], +m[5]] : [m[9] ? +m[9] : null, monthNo(m[7]), +m[8]];
      const pick = yr => { const t = new Date(yr, mo - 1, d); return t.getMonth() === mo - 1 && t.getDate() === d ? iso(t) : null; };
      if (y) day = pick(y);
      else { const ref = last || start, yr = +ref.slice(0, 4), gap = x => Math.abs(toDate(x) - toDate(ref)); day = [yr - 1, yr, yr + 1].map(pick).filter(Boolean).sort((a, b) => gap(a) - gap(b))[0] || null; }   // no year: the one nearest the line before
      if (!day) return errors.push(`${say} has a date that doesn’t exist.`);
      rest = rest.slice(m[0].length);
    } else rest = rest.replace(/^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?[\s:,\-–]+)?(?:day\s*\d{1,3}\b|\d{1,3}[.):])[\s:.,\-–)]*/i, '').replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?[\s:,\-–]+/i, '');
    const reads = rest.split(/\t|;|\s\|\s|,(?=\s*(?:[1-3]\s?)?[a-z]|\s*$|\s*,)/i).map(x => x.trim().replace(/^"|"$/g, '').trim()).filter(isReading);
    if (day && !reads.length) { open = day; last = day; days.set(day, days.get(day) || []); return; }
    if (!reads.length) return;
    if (day) open = null; else day = open || next(last ? addDays(last, 1) : start);
    if (day < '2000-01-01' || day > '2100-12-31') return errors.push(`${say} is too far from today.`);
    days.set(day, [...(days.get(day) || []), ...reads]); last = day > (last || '') ? day : last;
  });
  const out = [...days].filter(([, r]) => r.length).sort(([a], [b]) => a < b ? -1 : 1).map(([day, r]) => ({day, reading: r.join('; '), chapters: Math.min(150, Math.max(1, chapters(r.join('; '))))}));
  for (const d of out) if (d.reading.length > 300) errors.push(`${shortDay(d.day)} has more reading than fits in one day. Split it over two lines.`);
  if (out.length > 400) errors.push(`That is ${out.length} days. A plan can have up to 400.`);
  return {days: out, errors};
}
// The other way: a plan as lines someone can change. The year is shown on the first line and whenever it changes.
const planText = days => days.map((p, i) => `${fmt(p.day, {weekday: 'short', month: 'short', day: 'numeric'})}${!i || p.day.slice(0, 4) !== days[i - 1].day.slice(0, 4) ? ', ' + p.day.slice(0, 4) : ''}: ${p.reading}`).join('\n');
const tracksName = t => t.length === TRACKS.length ? 'The Whole Bible' : TRACKS.filter(x => t.includes(x.id)).map(x => x.name).join(' plus ');

const keep = {   // browser storage that never throws
  get(k, area = 'localStorage') { try { return JSON.parse(window[area].getItem(k)); } catch { return null; } },
  set(k, v, area = 'localStorage') { try { window[area].setItem(k, JSON.stringify(v)); } catch {} },
  del(k, area = 'localStorage') { try { window[area].removeItem(k); } catch {} },
};

/* ======================================================================
   DATA. Two stores with the same methods: Demo (this browser) and Live
   (Supabase). The screens below never know which one they are using, so a
   different backend later means writing one more class like these.
   ====================================================================== */
const KEY = 'one-story-demo-2';
const FIELDS = ['name', 'tracks', 'plan'];
class DemoStore {
  constructor(cfg) { this.cfg = cfg; this.demo = true; this.db = keep.get(KEY) || {}; this.db.today ||= cfg.demoToday; }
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
    this.db = {today: this.db.today, me: {id: 'me', email: this.email || '', name: me.name, tracks: me.tracks, plan: 'church'}, done, own: []};
    this.save();
  }
  crowd() {   // invented readers whose progress follows the demo date
    const past = this.data.plan.filter(p => p.day <= this.db.today), all = ['ot', 'ps', 'nt'];
    return [[1, all], [1, all], [.98, ['ps', 'nt']], [1, ['ps']], [.95, all], [.97, ['nt']], [.8, all], [.9, ['ps', 'nt']], [.62, all], [.85, ['nt']], [.33, all], [.6, ['ps']]]
      .map(([r, tracks]) => ({tracks, keys: past.slice(0, Math.round(past.length * r)).flatMap(p => tracks.filter(t => p[t]).map(t => `${p.day}|${t}`))}));
  }
  async load() {
    const {me, done} = this.db, {plan, welcome} = this.data, mine = new Set(done), own = this.db.own || [], onOwn = me.plan === 'own';
    const mineKeys = plan.flatMap(p => me.tracks.filter(t => p[t] && mine.has(`${p.day}|${t}`)).map(t => `${p.day}|${t}`));
    const crowd = this.crowd(), all = onOwn ? crowd : [...crowd, {tracks: me.tracks, keys: mineKeys}], perDay = {}, readers = {ot: 0, ps: 0, nt: 0}, ownTotals = {chapters: 0, perDay: {}};
    for (const p of all) { p.tracks.forEach(t => readers[t]++); for (const k of p.keys) { const [d, t] = k.split('|'); (perDay[d] ??= {})[t] = (perDay[d][t] || 0) + 1; } }
    if (onOwn) for (const o of own) { const pane = paneOf(plan, o.day); if (!pane) continue; const x = ownTotals.perDay[pane] ??= [0, 0]; x[1]++; if (mine.has(`${o.day}|own`)) { x[0]++; ownTotals.chapters += o.chapters; } }
    return {me, plan, welcome, done: mine, own: own.map(o => ({day: o.day, own: o.reading, note: ''})), church: {members: crowd.length + 1, readers, perDay, own: ownTotals}};
  }
  async saveOwn(days) { this.db.own = days; this.db.me.plan = 'own'; this.save(); }
  async setDone(keys, on) { const s = new Set(this.db.done); keys.forEach(k => on ? s.add(k) : s.delete(k)); this.db.done = [...s]; this.save(); }
  async saveMe(v) { for (const k of FIELDS) if (k in v) this.db.me[k] = v[k]; this.save(); }
  async signOut() { this.db = {today: this.db.today}; this.save(); }
}

class LiveStore {
  constructor(cfg) { this.cfg = cfg; }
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
    this.me = await this.ok(this.sb.from('members').select('id,name,tracks,plan').eq('id', user.id).maybeSingle());
    return this.me ? 'in' : 'join';
  }
  async sendCode(email) { await this.ok(this.sb.auth.signInWithOtp({email})); this.email = email; }
  async checkCode(token) { const d = await this.ok(this.sb.auth.verifyOtp({email: this.email, token, type: 'email'})); return this.enter(d.user); }
  async join({name, tracks}) { await this.ok(this.sb.rpc('join_church', {p_name: name, p_tracks: tracks})); await this.enter(this.user); }
  async load() {
    const sb = this.sb, id = this.user.id, [plan, church, welcome, own] = await Promise.all([
      this.ok(sb.from('plan_days').select('day,ot,ps,nt,note').order('day')),
      this.ok(sb.rpc('church_progress')),
      this.ok(sb.from('intros').select('body').eq('book', 'Welcome').maybeSingle()),
      this.ok(sb.from('own_days').select('day,reading').eq('member_id', id).order('day').limit(400)),
    ]);
    // Only the marks for the plan the person follows: never more than a year of them.
    const q = sb.from('progress').select('day,track').eq('member_id', id), done = await this.ok(this.me.plan === 'own' ? q.eq('track', 'own').limit(1000) : q.neq('track', 'own').gte('day', plan[0]?.day || '1900-01-01').limit(1000));
    return {me: {...this.me, email: this.user.email}, plan, church, welcome: welcome?.body || '', done: new Set(done.map(d => `${d.day}|${d.track}`)), own: own.map(o => ({day: o.day, own: o.reading, note: ''}))};
  }
  async setDone(keys, on) {
    const rows = keys.map(k => { const [day, track] = k.split('|'); return {member_id: this.user.id, day, track}; }), t = () => this.sb.from('progress');
    if (on) await this.ok(t().upsert(rows, {onConflict: 'member_id,day,track', ignoreDuplicates: true}));
    else await Promise.all([...new Set(rows.map(r => r.track))].map(tr => this.ok(t().delete().eq('member_id', this.user.id).eq('track', tr).in('day', rows.filter(r => r.track === tr).map(r => r.day)))));
  }
  async saveOwn(days) { await this.ok(this.sb.rpc('save_own_plan', {p_days: days})); this.me.plan = 'own'; }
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
h1,h2,h3,p,ul,ol{margin:0;padding:0}.share{width:1.1em;height:1.1em;vertical-align:-.2em}
.how{background:var(--tint);color:var(--ink);border-radius:8px;padding:20px 22px;display:grid;gap:12px;max-width:640px}.how h2{font-size:22px;color:var(--go)}.how p{color:inherit}.how .small{display:block;margin-top:6px;color:var(--soft)}.how .step{color:var(--soft);font-weight:600}
.band .how{background:#fff;color:#2f2e2e;--go:#482f5e;--soft:#646464}.band .how p{color:#2f2e2e}.band .how .step{color:#646464}.band .how .btn{background:#482f5e;color:#fff}.band .how .text{color:#482f5e}
.mock{background:#f2f2f7;color:#1c1c1e;border-radius:14px;padding:12px;font:15px/1.3 system-ui,sans-serif;display:grid;gap:8px;max-width:330px;width:100%;box-shadow:0 0 0 1px #d8d8de}
.mock .hi{box-shadow:0 0 0 3px #f4c95d,0 0 0 6px #482f5e;border-radius:8px;background:#fff;font-weight:700}
.mock.top{display:flex;align-items:center;gap:8px}.mock.top>span{padding:6px 10px;display:inline-flex}.mock .url{flex:1;background:#e3e3e8;border-radius:10px;color:#6b6b70}
.mock.sheet>span{background:#fff;padding:11px 12px;border-radius:8px}.mock .apps{display:flex;gap:12px}.mock .apps i,.mock.home i{width:44px;height:44px;border-radius:11px;background:#d4d4da;display:block}.mock em{font-style:normal;text-align:center;color:#6b6b70;font-size:13px}
.mock .bar{display:flex;justify-content:space-between;align-items:center;gap:6px}.mock .bar>span:first-child{color:#0a64d6}.mock .bar b{font-size:14px}.mock .bar .hi{color:#0a64d6;padding:5px 10px}.mock .row{display:flex;align-items:center;gap:12px;background:#fff;border-radius:8px;padding:8px}
.mock .ico{width:44px;height:44px;border-radius:11px;background:#482f5e;display:grid;place-items:center;flex:none}.mock .ico svg{width:34px;height:34px}
.mock.home{grid-template-columns:repeat(4,44px);justify-content:space-between;background:linear-gradient(#8fa6c9,#c9b3d6);padding:16px}.mock.home .app{display:grid;justify-items:center;gap:2px;background:none;box-shadow:0 0 0 3px #f4c95d;padding:0 0 2px}.mock.home small{font-size:10px;color:#fff;font-weight:600;white-space:nowrap}
@media(prefers-reduced-motion:no-preference){.mock .hi{animation:tap 1.6s ease-in-out infinite}@keyframes tap{50%{box-shadow:0 0 0 5px #f4c95d,0 0 0 9px #482f5e}}}h1,h2,h3{font-family:var(--serif);font-weight:400;line-height:1.15;text-wrap:balance}
h1{font-size:clamp(32px,5.4vw,48px)}h2{font-size:28px;color:var(--go)}h3{font-size:21px;color:var(--go)}
a{color:var(--go)}.soft{color:var(--soft)}.small{font-size:15px}b{font-weight:600}
button,input,select{font:inherit;color:inherit}button{cursor:pointer;background:none;border:0;padding:0}
:is(button,a,input,select,summary):focus-visible{outline:3px solid #3b8cff;outline-offset:2px}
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
.day{display:grid;grid-template-columns:96px repeat(var(--n,3),minmax(0,1fr));gap:0 14px;align-items:center;padding:5px 0}.day.now{background:var(--tint);box-shadow:-12px 0 var(--tint),12px 0 var(--tint)}.day p{grid-column:2/-1;padding-bottom:6px}
.day button{display:flex;gap:12px;align-items:center;text-align:left;min-height:48px;line-height:1.3}.day.heads{font-size:15px;font-weight:600;color:var(--soft)}
form,.form{display:grid;gap:14px;max-width:640px}label{display:grid;gap:5px;font-weight:600;font-size:15px}fieldset{border:0;margin:0;padding:0;display:grid;gap:2px}legend{font-weight:600;font-size:15px;padding:0}
input:not([type=checkbox]),select,textarea{width:100%;min-height:48px;padding:10px 12px;font-size:17px;font-weight:400;border:1.5px solid var(--soft);border-radius:4px;background:var(--bg);color:var(--ink)}
.tick{display:flex;gap:12px;align-items:flex-start;font-weight:400;font-size:16px;min-height:44px;padding:6px 0}.tick input{width:24px;height:24px;flex:none;margin:1px 0 0;accent-color:#7d55a3}.tick .about{display:block;line-height:1.4}
textarea{resize:vertical;line-height:1.5;font-family:inherit;font-size:16px}.wds{display:flex;flex-wrap:wrap;gap:0 18px}.wds .tick{min-height:40px}
.file{position:relative;overflow:hidden}.file input{position:absolute;inset:0;opacity:0;cursor:pointer}.peek{list-style:none;display:grid;gap:2px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.pre{white-space:pre-wrap}details>div h3{margin-top:14px}blockquote{margin:0;padding-left:18px;border-left:3px solid var(--line);font-style:italic}
.helps{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:16px}.help{background:var(--tint);border-radius:6px;padding:20px;display:grid;gap:8px;align-content:start;justify-items:start}
details{border-bottom:1px solid var(--line)}summary{min-height:52px;display:flex;align-items:center;gap:12px;cursor:pointer;font:400 20px/1.2 var(--serif);color:var(--go);list-style:none}summary::-webkit-details-marker{display:none}summary::before{content:'+';font:400 26px/1 'Open Sans',sans-serif;width:18px}details[open]>summary::before{content:'–'}details>div{padding:0 0 18px 30px;display:grid;gap:10px;max-width:72ch}
.nums{display:flex;flex-wrap:wrap;gap:16px 36px}.nums div{font-size:15px;color:#efe5f3}.nums b{display:block;font:400 42px/1 var(--serif);color:#fff}
.sign{min-height:min(720px,92vh)}.sign form{width:100%;max-width:430px}.sign input:not([type=checkbox]){background:#fff;color:#2f2e2e;border-color:#fff}.sign label .small{font-weight:400}
.bad{color:light-dark(#a3122c,#ff9aa8)}.band .bad{color:#ffd0d6}
.demo{background:#f4c95d;color:#2f2e2e;font-size:15px;padding:8px max(5vw,16px)}.demo .in{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center;justify-content:space-between}.demo label{display:flex;align-items:center;gap:8px}.demo input:not([type=checkbox]){width:auto;min-height:40px;padding:4px 10px;background:#fff;color:#2f2e2e;font-size:16px;color-scheme:light}
.toast{font:400 16px/1.4 'Open Sans',system-ui,sans-serif;position:fixed;left:50%;bottom:22px;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 32px);background:#24152f;color:#fff;padding:8px 20px;min-height:52px;border-radius:6px;display:flex;gap:18px;align-items:center;box-shadow:0 0 0 1px #ffffff40,0 8px 26px #0006;z-index:9}.toast button{min-height:44px;font-weight:700;color:#f4c95d}.toast:empty{display:none}
.wait{padding:90px 20px;text-align:center}
@media(max-width:720px){.hero{grid-template-columns:minmax(0,1fr);padding:26px 0 34px}.hero:not(.sign) .glass{max-width:290px}.sign figure{order:-1}.sign .glass{max-width:200px}.logo{height:44px}nav{justify-content:space-between;gap:0 8px}nav button{font-size:15px}
.day{grid-template-columns:minmax(0,1fr);padding:12px 0}.day p{grid-column:1}.day.heads{display:none}.read a{padding:0 14px}}
@media(prefers-reduced-motion:no-preference){.glass.pop{animation:pop .5s}@keyframes pop{40%{transform:scale(1.03)}}}`;
const TICK = '<span class="box" aria-hidden="true"><svg viewBox="0 0 18 18"><path d="M3 9.5 7.2 14 15 4.5" fill="none" stroke="var(--bg)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
const VERSIONS = ['ESV', 'NIV', 'NLT', 'CSB', 'NKJV', 'KJV', 'NASB'];
const CSS_escape = s => s.replace(/["\\]/g, '\\$&');
// The welcome letter: blank lines between paragraphs. A line starting "## " is a heading; lines starting "> " are a quotation.
const paras = s => s.trim().split(/\n\s*\n/).map(x => x.startsWith('## ') ? `<h3>${esc(x.slice(3))}</h3>`
  : /^>/.test(x) ? `<blockquote class="pre">${esc(x.replace(/^> ?/gm, ''))}</blockquote>` : `<p class="pre">${esc(x)}</p>`).join('');
const web = u => /^https:\/\//i.test(u || '');
const APP_CARD = 'reading-plan-app-card-hidden', PENDING = 'reading-plan-code-sent';
const SHARE = '<svg class="share" viewBox="0 0 24 24" aria-label="(a square with an arrow pointing up)" role="img"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M8 10H5.5v10.5h13V10H16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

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
    this.ui = {view: 'today'};
    this.drafts = keep.get('reading-plan-drafts', 'sessionStorage') || {};     // half-typed text survives a reload
    this.version = keep.get('reading-plan-version') || this.cfg.bibleVersion;
    this.store = this.cfg.supabaseUrl && this.cfg.supabaseKey ? new LiveStore(this.cfg) : new DemoStore(this.cfg);
    this.root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) this.act(b.dataset.a, b.dataset.v, b); });
    this.root.addEventListener('submit', e => { e.preventDefault(); this.submit(e.target); });
    this.root.addEventListener('input', e => { const t = e.target; if (t.dataset.keep !== undefined) { this.drafts[t.id] = t.type === 'checkbox' ? t.checked : t.value; this.saveDrafts(); } if (t.id?.startsWith('own-')) this.ownPreview(); });
    this.root.addEventListener('change', e => this.changed(e.target));
    // Android's Install button. Chrome offers it only on the page with the manifest.
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.installPrompt = e; if (this.d) this.draw(); });
    addEventListener('appinstalled', () => { this.installPrompt = null; keep.set(APP_CARD, true); if (this.d) this.draw(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.d && Date.now() - this.loaded > 300000) this.refresh().catch(() => {}); });
    this.app.innerHTML = '<p class="wait">Opening the reading plan…</p>';
    this.store.start().then(s => this.go(s)).catch(e => this.broken(e));
  }
  saveDrafts() { keep.set('reading-plan-drafts', this.drafts, 'sessionStorage'); }
  clear(...ids) { ids.forEach(i => delete this.drafts[i]); this.saveDrafts(); }
  broken(e) { console.error(e); this.app.innerHTML = `<div class="wait"><h2>The reading plan could not load</h2><p>${esc(e.message || 'Check your connection.')}</p><p style="margin-top:16px"><button class="btn" data-a="retry">Try again</button></p></div>`; }
  async go(state) {
    // Phones often reload a home-screen app while someone is in Mail fetching the code. Come back to the code screen.
    const wait = keep.get(PENDING);
    if (state === 'out' && !this.store.demo && wait?.at > Date.now() - 3600e3) { this.store.email = wait.email; state = 'code'; }
    if (state === 'in' || state === 'join') keep.del(PENDING);
    this.ui.step = state === 'in' ? null : state === 'join' || state === 'code' ? state : 'email'; if (state === 'in') await this.refresh(); else this.draw(); }
  async refresh() { this.d = await this.store.load(); this.loaded = Date.now(); this.draw(); }
  toast(text, undo) { clearTimeout(this.tt); this.undo = undo; this.toastEl.innerHTML = `<span>${esc(text)}</span>${undo ? '<button data-a="undo">Undo</button>' : ''}`; this.tt = setTimeout(() => this.toastEl.innerHTML = '', 6000); }

  /* facts the screens share. A check mark is "2027-01-01|ot": a day and a column. */
  get today() { return this.store.today(); }
  onOwn() { return this.d.me.plan === 'own'; }
  cols() { return this.onOwn() ? [OWN] : TRACKS.filter(t => this.d.me.tracks.includes(t.id)); }
  mine(p) { return this.cols().filter(t => p[t.id]); }
  has(p, t) { return this.d.done.has(`${p.day}|${t.id}`); }
  share(p) { const m = this.mine(p); return m.length ? m.filter(t => this.has(p, t)).length / m.length : 0; }
  open(p) { return this.mine(p).filter(t => !this.has(p, t)).map(t => `${p.day}|${t.id}`); }
  days() { return (this.onOwn() ? this.d.own : this.d.plan).filter(p => this.mine(p).length); }
  planName() { return this.onOwn() ? 'Your own plan' : this.cfg.planTitle; }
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

  /* putting it on the home screen. Apple lets no website add itself, so iPhones get pictures of each step. */
  phone() {
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    return {ios, android: /Android/.test(ua), chrome: /CriOS/.test(ua), otherBrowser: /FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua),
      inApp: /FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|GSA\/|Line\/|Snapchat|Pinterest|Twitter/.test(ua),
      app: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true};      // already opened from the home screen
  }
  howSteps(f, where) {
    const name = document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content || this.cfg.planTitle, last = where === 'signin'
      ? 'Open it from your home screen, and sign in there.' : 'Open it from your home screen. The first time, sign in there with an email code once more.';
    const mock = (cls, inner) => `<div class="mock ${cls}" aria-hidden="true">${inner}</div>`, hi = s => `<span class="hi">${s}</span>`;
    const icon = `<span class="ico"><svg viewBox="0 0 244.68 244.68"><path fill="#fff" d="${CREST}"/></svg></span>`;
    const sheet = rows => mock('sheet', `<div class="apps">${'<i></i>'.repeat(4)}</div>${rows.map(r => r[0] === '*' ? hi(r.slice(1)) : `<span>${r}</span>`).join('')}<em>↑ swipe up to scroll</em>`);
    const add = (a, b) => mock('add', `<div class="bar"><span>Cancel</span><b>${a}</b>${hi(b)}</div><div class="row">${icon}<span>${esc(name)}</span></div>`);
    const home = mock('home', `${'<i></i>'.repeat(7)}<span class="hi app">${icon}<small>${esc(name)}</small></span>`);
    if (f.android) return [
      [mock('top', `<span class="url">${esc(location.hostname.replace(/^www\./, '') || 'christchurchtn.com')}</span>${hi('⋮')}`), 'Tap <b>⋮</b> at the top right.'],
      [sheet(['New tab', 'Bookmarks', '*Add to Home screen', 'Settings']), 'Tap <b>Add to Home screen</b>. It may say <b>Install app</b> instead.'],
      [add('Add to Home screen', 'Add'), 'Tap <b>Add</b> (or <b>Install</b>).'],
      [home, last]];
    return [
      this.chromeSteps(f)
        ? [mock('top', `${hi(SHARE)}<span class="url">${esc(location.hostname.replace(/^www\./, '') || 'christchurchtn.com')}</span>`), `Tap the <b>Share</b> button ${SHARE} next to the web address.<span class="small">Don’t see it? Tap <b>•••</b> and then <b>Share</b>.</span>`]
        : [mock('top bottom', `<span>‹</span><span class="url">${esc(location.hostname.replace(/^www\./, '') || 'christchurchtn.com')}</span>${hi('•••')}`), `Tap <b>•••</b> at the bottom right, then <b>Share</b>.<span class="small">On some iPhones the <b>Share</b> button is right there at the bottom. Tap that instead.</span>`],
      [sheet(['Copy', 'Add to Bookmarks', '*Add to Home Screen', 'Find on Page']), 'Swipe up on the list to scroll down, then tap <b>Add to Home Screen</b>.'],
      [add('Add to Home Screen', 'Add'), 'Tap <b>Add</b> at the top right.'],
      [home, last]];
  }
  chromeSteps(f) { return this.ui.browser ? this.ui.browser === 'chrome' : f.chrome || f.otherBrowser; }
  homeHelp(where) {
    const f = this.phone();
    if (f.app || !(f.ios || f.android) || (where !== 'me' && keep.get(APP_CARD))) return '';
    const [title, intro] = {
      signin: ['Using a phone? Put it on your home screen first.', 'It then opens like an app, and you only sign in once, there.'],
      today: ['Put it on your phone', 'Add the reading plan to your home screen, and it opens like an app, one tap away.'],
      me: ['Keep it one tap away', 'Add the reading plan to your home screen, and it opens like an app.']}[where];
    const hide = where === 'today' ? '<button class="text" data-a="app-card" data-v="hide">Hide this</button>' : '';
    let body;
    if (f.inApp) body = `<p>You opened this inside another app, which can’t put it on your home screen. Tap <b>•••</b> or the compass button, choose <b>Open in ${f.ios ? 'Safari' : 'Chrome'}</b>, and come back to this page there.</p>${hide}`;
    else if (f.android && this.installPrompt) body = `<div class="links"><button class="btn" data-a="install">Add to home screen</button>${hide}</div>`;
    else if (this.ui.how !== where) body = `<div class="links"><button class="btn" data-a="how" data-v="${where}|0">Show me how</button>${hide}</div>`;
    else {
      const steps = this.howSteps(f, where), i = Math.min(this.ui.howStep || 0, steps.length - 1), [pic, say] = steps[i];
      const named = f.ios ? (this.chromeSteps(f) ? ['Chrome', 'safari', 'Safari'] : ['Safari', 'chrome', 'Chrome']) : null;
      body = `<p class="small step">Step ${i + 1} of ${steps.length}${named ? ` · for ${named[0]} on iPhone` : ''}</p>${pic}<p class="say1">${say}</p>
        <div class="links">${i < steps.length - 1 ? `<button class="btn" data-a="how" data-v="${where}|${i + 1}">Next</button>` : `<button class="btn" data-a="how" data-v="">Done</button>`}${i ? `<button class="text" data-a="how" data-v="${where}|${i - 1}">Back</button>` : ''}</div>
        ${named && !i ? `<p class="small">Using ${named[2]} instead? <button class="text" data-a="how-browser" data-v="${where}|${named[1]}">Show the ${named[2]} steps</button></p>` : ''}`;
    }
    return `<section class="how" id="how-${where}"><h2>${title}</h2><p>${intro}</p>${body}</section>`;
  }

  draw() {
    const was = this.root.activeElement, mark = was && (was.id ? '#' + was.id : was.dataset.a ? `[data-a="${was.dataset.a}"][data-v="${CSS_escape(was.dataset.v || '')}"]` : '');
    const sel = was && 'selectionStart' in was ? was.selectionStart : null, opened = [...this.root.querySelectorAll('details[open]')].map(x => x.id);
    this.app.innerHTML = this.ui.step ? this.signIn() : this.shell();
    for (const el of this.root.querySelectorAll('[data-keep]')) if (el.id in this.drafts) el.type === 'checkbox' ? el.checked = this.drafts[el.id] : el.value = this.drafts[el.id];
    for (const id of opened) if (id) { const x = this.root.getElementById(id); if (x) x.open = true; }
    const back = mark && this.root.querySelector(mark);
    if (back) { back.focus({preventScroll: true}); if (sel !== null) try { back.setSelectionRange(sel, sel); } catch {} }
    this.ownPreview();
  }
  demoBar() { return this.store.demo ? `<div class="demo"><div class="in"><span>Demo: the other readers are samples.</span><label>Pretend today is <input type="date" id="demo-day" value="${this.today}"></label></div></div>` : ''; }
  brand() { return this.cfg.logo === 'off' ? `<b>${esc(this.cfg.planTitle)}</b>` : LOGO; }
  trackBoxes(id, on) { return `<fieldset><legend>Choose your track</legend><p class="small">Check all three to read the whole Bible, or any one or two. You can switch tracks at any point in the year.</p>${TRACKS.map(t => `<label class="tick"><input type="checkbox" id="${id}-${t.id}" ${on.includes(t.id) ? 'checked' : ''}><span><b>${t.name}</b><span class="small about">${t.about}</span></span></label>`).join('')}</fieldset>`; }
  pickedTracks(id) { const t = TRACKS.filter(x => this.root.getElementById(`${id}-${x.id}`).checked).map(x => x.id); if (!t.length) throw new Error('Choose at least one thing to read.'); return t; }
  signIn() {
    const {step, error} = this.ui, demo = this.store.demo, err = error ? `<p class="bad" role="alert">${esc(error)}</p>` : '';
    const part = {
      email: `<h1>${esc(this.cfg.planTitle)}</h1><p>Read the Bible with ${esc(this.cfg.churchName)} this year. Each day you read lights a pane of your window.</p>
        ${this.homeHelp('signin')}<form data-f="email"><label>Your email<input id="email" type="email" autocomplete="email" inputmode="email" required data-keep></label>${err}<button class="btn">Continue</button></form>
        <p class="small">No password. You stay signed in on this device.</p>${demo ? '<button class="text" style="justify-self:start" data-a="skip">Skip sign-in and look around</button>' : ''}`,
      code: `<h1>Check your email</h1><p>We sent a code to ${esc(this.store.email)}.${demo ? ' (Not really. This is the demo, so any digits work.)' : ' It can take a minute, and may land in spam.'}</p>
        <form data-f="code"><label>Code<input id="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,12}" required ${demo ? 'value="123456"' : ''}></label>${err}<button class="btn">Sign in</button></form>
        <button class="text" style="justify-self:start" data-a="other-email">Use a different email or send a new code</button>`,
      join: `<h1>Welcome</h1><p>You only do this once, and you can change it later.</p>
        <form data-f="join"><label>Your name<input id="name" autocomplete="name" maxlength="60" required data-keep></label>
        ${this.trackBoxes('join', ['ot', 'ps', 'nt'])}
        <p class="small">Your check marks add light to the church’s window. Nobody else sees what you have read.</p>
        <p class="small">Following a different plan? Start here, then tap your name at the top to bring yours in.</p>${err}<button class="btn">Start reading</button></form>`,
    }[step];
    return `<div class="head"><div class="in"><div class="top" style="padding-bottom:14px">${this.brand()}</div></div></div><div class="band"><div class="in hero sign"><div class="say">${part}</div><figure>${glass(261, i => i < 170 ? 1 : 0, 'A round stained-glass window around the church crest, partly lit')}</figure></div></div>${this.demoBar()}`;
  }
  shell() {
    const {view} = this.ui, tabs = [['today', 'Today'], ['plan', 'Plan'], ['together', 'Together'], ['helps', 'Helps']];
    const [hero, body] = view === 'today' ? this.todayView() : this[view]();
    return `<div class="head"><div class="in"><div class="top">${this.brand()}<button data-a="view" data-v="me">${esc(this.d.me.name)}</button></div>
      <nav aria-label="Reading plan">${tabs.map(([k, t]) => `<button data-a="view" data-v="${k}"${k === view ? ' aria-current="page"' : ''}>${t}</button>`).join('')}</nav></div></div>
      <div class="band"><div class="in">${hero}</div></div><div class="page"><div class="in">${body}</div></div>${this.demoBar()}`;
  }
  head(h, p = '') { return `<div class="title"><h1>${h}</h1>${p ? `<p>${p}</p>` : ''}</div>`; }
  empty() { return this.onOwn() ? [this.head('Your plan is empty'), '<div class="links"><button class="btn" data-a="view" data-v="myplan">Make my own plan</button><button class="text" data-a="plan-church">Follow the church’s plan</button></div>']
    : [this.head('No plan yet'), '<p>The readings have not been added yet. Check back soon.</p>']; }

  todayView() {
    const {me, welcome} = this.d; if (!this.days().length) return this.empty();
    const p = this.focusDay(), items = this.mine(p), open = this.open(p), due = this.behind(), books = this.books(), [got, all] = this.tally(), days = this.days();
    const monday = mondayOf(p.day), week = days.filter(x => x.day >= monday && x.day < addDays(monday, 7)), thisWeek = monday === mondayOf(this.today);
    const missed = due.length && days.find(x => x.day < this.today && this.open(x).length), talk = this.cfg.churchCenterUrl;
    return [`<div class="hero"><div class="say"><p>${p.day === this.today ? 'Today' : p.day > this.today ? 'Coming up' : 'Earlier reading'}</p><h1>${longDay(p.day)}</h1>${p.note ? `<p>${esc(p.note)}</p>` : ''}
        <div class="reads">${items.map(t => `<div class="read"><button class="mark${this.has(p, t) ? ' on' : ''}" role="checkbox" aria-checked="${this.has(p, t)}" data-a="mark" data-v="${p.day}|${t.id}">${TICK}<span><span class="small soft">${t.name}</span><b>${esc(p[t.id])}</b></span></button><a target="_blank" rel="noopener" aria-label="Read ${esc(p[t.id])} in the ${esc(this.version)}" href="https://www.biblegateway.com/passage/?${esc(new URLSearchParams({search: p[t.id], version: this.version}))}">Read</a></div>`).join('')}</div>
        ${open.length > 1 ? `<button class="btn line" data-a="mark-day" data-v="${p.day}">Check off all ${open.length}</button>` : !open.length ? '<p><b>All done for this day.</b></p>' : ''}</div>
        <figure>${glass(days.length, i => this.share(days[i]), `Your window: ${got} of ${all} readings done`)}<figcaption>${got} of ${all} readings done</figcaption></figure></div>`,
      `${this.homeHelp('today')}<section><h2>${thisWeek ? 'This week' : 'Week of ' + shortDay(monday)}</h2><div class="week">${week.map(x => { const s = this.share(x); return `<button data-a="day" data-v="${x.day}" class="${s === 1 ? 'on' : s ? 'some' : ''}" aria-pressed="${x.day === p.day}" aria-label="${esc(`${longDay(x.day)}, ${s === 1 ? 'done' : s ? 'partly done' : 'not done'}`)}"><b>${fmt(x.day, {weekday: 'short'})}</b>${TICK}<span>${shortDay(x.day)}</span></button>`; }).join('')}</div></section>
      ${missed ? `<div class="note"><p><b>${plural(due.length, 'earlier reading')} still open.</b> You don’t have to catch up before you go on. Today’s reading counts just the same.</p><div class="links"><button class="text" data-a="day" data-v="${missed.day}">Go to ${shortDay(missed.day)}</button><button class="text" data-a="caught-up">Check them all off</button></div></div>` : ''}
      ${web(talk) ? `<section><h2>Talk about it</h2><p style="max-width:62ch">Share what stood out, ask a question, or ask for prayer with the rest of the church in Church Center.</p><a class="btn line" href="${esc(talk)}" target="_blank" rel="noopener">Open Church Center</a></section>` : ''}
      ${welcome ? `<details id="letter"><summary>Welcome to ${esc(this.cfg.planTitle)}</summary><div>${paras(welcome)}</div></details>` : ''}
      ${books.length ? `<section><h2>Books you’ve finished</h2><div class="chips">${books.map(b => `<span class="chip">${esc(b)}</span>`).join('')}</div></section>` : ''}
      <p class="soft small">${this.onOwn() ? 'You are reading your own plan. <button class="text" data-a="view" data-v="myplan">Change my plan</button>' : `You are reading: ${tracksName(me.tracks)}. <button class="text" data-a="view" data-v="me">Change what I read</button>`}</p>`];
  }

  plan() {
    const days = this.days(), due = this.behind(), [got, all] = this.tally(); if (!days.length) return this.empty();
    const months = [...new Set(days.map(p => p.day.slice(0, 7)))], cur = months.includes(this.ui.month) ? this.ui.month : months.filter(m => m <= this.today.slice(0, 7)).at(-1) || months[0];
    const rows = days.filter(p => p.day.startsWith(cur)), cols = this.cols();
    return [this.head(esc(this.planName()), `${got} of ${plural(all, 'reading')} done`),
      `<div class="chips" role="group" aria-label="Month">${months.map(m => `<button class="chip" data-a="month" data-v="${m}" aria-pressed="${m === cur}">${fmt(m + '-01', {month: 'short'})}</button>`).join('')}</div>
      <section><h2>${fmt(cur + '-01', {month: 'long', year: 'numeric'})}</h2><ul class="rows" style="--n:${cols.length}"><li class="day heads"><span>Date</span>${cols.map(t => `<span>${t.name}</span>`).join('')}</li>
      ${rows.map(p => `<li class="day${p.day === this.today ? ' now' : ''}"><b>${fmt(p.day, {weekday: 'short'})} ${+p.day.slice(8)}${p.day === this.today ? ' (today)' : ''}</b>${cols.map(t => p[t.id] ? `<button class="${this.has(p, t) ? 'on' : ''}" role="checkbox" aria-checked="${this.has(p, t)}" data-a="mark" data-v="${p.day}|${t.id}">${TICK}<span>${esc(p[t.id])}</span></button>` : '<span></span>').join('')}${p.note ? `<p class="soft small">${esc(p.note)}</p>` : ''}</li>`).join('')}</ul></section>
      ${due.length ? `<div class="note"><p>Already read these on paper or somewhere else? Check off all ${plural(due.length, 'earlier reading')} at once.</p><button class="btn line" data-a="caught-up">Check off everything before today</button></div>` : ''}
      <p class="soft small">${this.onOwn() ? '<button class="text" data-a="view" data-v="myplan">Change my plan</button>' : 'Following a different plan? <button class="text" data-a="view" data-v="myplan">Make my own plan</button>'}</p>`];
  }

  total() { const {plan, church: c} = this.d; return (c.own?.chapters || 0) + plan.reduce((n, p) => n + TRACKS.reduce((m, t) => m + (c.perDay[p.day]?.[t.id] || 0) * (p[t.id] ? chapters(p[t.id]) : 0), 0), 0); }
  // The whole church at once: no names, and no counts for a single day, so nobody is compared.
  together() {
    const {plan, church: c} = this.d;
    // Readers of the church's plan, and readers of their own who had a reading that day, so each pane shows the share of them who read.
    const light = p => { const t = TRACKS.filter(t => p[t.id]), [read, due] = c.own?.perDay[p.day] || [0, 0], of = t.reduce((n, t) => n + c.readers[t.id], 0) + due; return of ? (t.reduce((n, t) => n + (c.perDay[p.day]?.[t.id] || 0), 0) + read) / of : 0; };
    return [`<div class="hero"><div class="say"><h1>Our window</h1><p>Each pane is one day of the plan. It glows brighter as more of us read it.</p>
        <div class="nums"><div><b>${this.total().toLocaleString('en-US')}</b>chapters read together</div><div><b>${c.members.toLocaleString('en-US')}</b>${c.members === 1 ? 'person' : 'people'} reading along</div></div></div>
        <figure>${glass(plan.length, i => light(plan[i]), `Church window: ${this.total()} chapters read together`)}</figure></div>`,
      `<p style="max-width:62ch">Every check mark from anyone in ${esc(this.cfg.churchName)} adds a little light, whichever plan they follow. Nobody’s name is shown, and nobody is ranked. If you are behind, start with today. Every reading counts.</p>`];
  }

  helps() {
    return [this.head('Helps', 'A few good places to go deeper.'),
      `<div class="helps">${HELPS.map(h => `<article class="help"><h3>${esc(h.title)}</h3>${h.note ? `<p>${esc(h.note)}</p>` : ''}<a class="text" href="${esc(h.url)}" target="_blank" rel="noopener">Open</a></article>`).join('')}</div>`];
  }

  me() {
    const {me, own} = this.d, t = this.drafts['remind-at'] || '07:00', mine = this.onOwn();
    const which = mine ? `<section><h2>Your plan</h2><p>You are following your own plan: ${plural(own.length, 'day')}, ${shortDay(own[0]?.day || this.today)} to ${shortDay(own.at(-1)?.day || this.today)}. Your check marks still light the church’s window.</p>
        <div class="links"><button class="btn" data-a="view" data-v="myplan">Change my plan</button><button class="text" data-a="plan-church">Follow ${esc(this.cfg.planTitle)} instead</button></div></section>`
      : `<section><h2>Read a different plan</h2><p style="max-width:66ch">Following another plan, or want to change this one to suit you? Bring yours in or make one. Your check marks still light the church’s window.</p>
        <div class="links"><button class="btn line" data-a="view" data-v="myplan">Make my own plan</button>${own.length ? '<button class="text" data-a="plan-own">Go back to my own plan</button>' : ''}</div></section>`;
    return [this.head(esc(me.name), esc(me.email)),
      `<section><h2>Your settings</h2><form data-f="me"><label>Your name<input id="me-name" value="${esc(me.name)}" maxlength="60" required></label>${mine ? '' : this.trackBoxes('me', me.tracks)}
        <label>Bible translation for the reading links<select id="me-version">${[...new Set([this.cfg.bibleVersion, ...VERSIONS])].map(v => `<option${v === this.version ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label><button class="btn">Save</button></form></section>
      ${which}
      ${this.days().length ? `<section><h2>Daily reminder</h2><p class="soft">Puts the reading on your own calendar, so your phone reminds you.</p><div class="form"><label>Remind me at<input type="time" id="remind-at" value="${esc(t)}" data-keep></label><div class="links"><a class="btn" id="gcal" target="_blank" rel="noopener" href="${esc(this.calendar(t).google)}">Add to Google Calendar</a>${this.cfg.downloads === 'off' ? '' : '<button class="btn line" data-a="ics">iPhone or Outlook</button>'}</div></div></section>` : ''}
      ${this.phone().app ? '' : this.homeHelp('me') || '<section><h2>Keep it one tap away</h2><p style="max-width:66ch">On a phone, open this page and add it to your home screen. It then opens like an app.</p></section>'}
      <p><button class="text" data-a="sign-out">Sign out${this.store.demo ? ' and reset the demo' : ''}</button></p>`];
  }
  /* ---------- a plan of one's own: start from the church's, from books, or from one already made, then change any line ---------- */
  myplan() {
    const {src} = this.ui, d = this.drafts, start = this.ownStart(), wd = i => d['own-wd-' + i] ?? (i > 0 && i < 6);
    const opt = (k, t) => `<button class="chip" data-a="own-src" data-v="${k}" aria-pressed="${src === k}">${t}</button>`;
    const books = sel => BOOKS.map(([b], i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${esc(b)}</option>`).join('');
    const how = {
      church: `<p>This copies the church’s readings for what you read now into the box below. Then change any line: take out days, move readings, or add your own.</p><button class="btn line" data-a="own-fill" data-v="church">Copy the church’s plan</button>`,
      books: `<div class="pair"><label>From<select id="own-from" data-keep>${books(0)}</select></label><label>To<select id="own-to" data-keep>${books(65)}</select></label></div>
        <label>Chapters each day<select id="own-per" data-keep>${[1, 2, 3, 4, 5, 6, 8, 10].map(n => `<option${n === 3 ? ' selected' : ''}>${n}</option>`).join('')}</select></label><button class="btn line" data-a="own-fill" data-v="books">Fill in my plan</button>`,
      file: `<p>Paste it into the box below, one day on each line. Or open the file, if it is a spreadsheet saved as CSV or a text file.</p><span class="btn line file">Open a file<input type="file" id="own-file" accept=".csv,.tsv,.txt,text/csv,text/plain" aria-label="Open a file"></span>`}[src];
    return [this.head('Your own plan', 'Read on your own schedule. Your check marks still light the church’s window and count in its totals.'),
      `<section><h2>Start with</h2><div class="chips" role="group" aria-label="Start with">${opt('church', 'The church’s plan, changed')}${opt('books', 'Books I choose')}${opt('file', 'A plan I already have')}</div>${how ? `<div class="form">${how}</div>` : ''}</section>
      <section><h2>Your plan</h2><form data-f="own" class="form" novalidate>
        <label>One day on each line<textarea id="own-text" rows="12" spellcheck="false" data-keep placeholder="Jan 4: Genesis 1-3; Matthew 1&#10;Jan 5: Genesis 4-7; Matthew 2">${esc(planText(this.d.own.map(p => ({day: p.day, reading: p.own}))))}</textarea></label>
        <p class="small soft">A line can start with a date, like <b>Jan 4</b> or <b>1/4</b>. Lines without a date go on the next day you read, starting here:</p>
        <label>Start on<input type="date" id="own-start" value="${start}" data-keep></label>
        <fieldset><legend>Days you read</legend><div class="wds">${[1, 2, 3, 4, 5, 6, 0].map(i => `<label class="tick"><input type="checkbox" id="own-wd-${i}" data-keep${wd(i) ? ' checked' : ''}>${WEEK[i]}</label>`).join('')}</div></fieldset>
        <div class="note" id="own-preview" aria-live="polite"></div>
        <div class="links"><button class="btn">Use this plan</button><button type="button" class="text" data-a="view" data-v="${this.onOwn() ? 'today' : 'me'}">Cancel</button></div></form></section>`];
  }
  ownStart() { const first = this.d.own[0]?.day, church = this.d.plan[0]?.day; return first || (church && church > this.today ? church : this.today); }
  readOwn() {
    const v = id => this.root.getElementById(id);
    return readPlan(v('own-text').value, v('own-start').value || this.ownStart(), [0, 1, 2, 3, 4, 5, 6].filter(i => v('own-wd-' + i).checked));
  }
  ownPreview() {
    const el = this.root.getElementById('own-preview'); if (!el) return;
    if (!this.root.getElementById('own-text').value.trim()) return el.innerHTML = '<p class="soft">Your plan shows here once there is something in the box.</p>';
    const {days, errors} = this.readOwn(), long = d => fmt(d, {weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'});
    if (errors.length) return el.innerHTML = `<p class="bad"><b>Fix ${errors.length === 1 ? 'this' : 'these'} first</b></p><ul class="peek bad">${errors.slice(0, 4).map(e => `<li>${esc(e)}</li>`).join('')}${errors.length > 4 ? `<li>and ${errors.length - 4} more</li>` : ''}</ul>`;
    if (!days.length) return el.innerHTML = '<p class="bad">No readings found yet. Write one day on each line, like <b>Genesis 1-3; Matthew 1</b>.</p>';
    const out = days.filter(p => !paneOf(this.d.plan, p.day)).length, ch = days.reduce((n, p) => n + p.chapters, 0);
    el.innerHTML = `<p><b>${plural(days.length, 'day')}</b>, ${esc(long(days[0].day))} to ${esc(long(days.at(-1).day))}. About ${plural(Math.round(ch / days.length * 10) / 10, 'chapter')} a day.</p>
      <ul class="peek small">${days.slice(0, 3).map(p => `<li><b>${esc(shortDay(p.day))}</b> ${esc(p.reading)}</li>`).join('')}${days.length > 3 ? '<li>…</li>' : ''}</ul>
      ${out ? `<p class="small soft">${out === days.length ? 'None of these days fall within' : `${plural(out, 'day')} ${out === 1 ? 'falls' : 'fall'} outside`} ${esc(this.cfg.planTitle)}, so ${out === days.length ? 'they' : out === 1 ? 'it' : 'those'} won’t light the church’s window.</p>` : ''}`;
  }
  ownFill(text) {
    const ta = this.root.getElementById('own-text');
    if (ta.value.trim() && ta.value.trim() !== text.trim() && !confirm('Replace what is in the box with this?')) return;
    ta.value = text; this.drafts['own-text'] = text; this.saveDrafts(); this.ownPreview(); ta.scrollIntoView({block: 'nearest'});
  }
  calendar(time) {
    const plan = this.days(), left = plan.filter(p => p.day >= this.today), use = left.length ? left : plan, c = s => s.replace(/-/g, '');
    const [h, m] = time.split(':'), start = use[0].day, from = `${c(start)}T${h}${m}00`;
    const endAt = new Date(toDate(start).setHours(+h, +m + 15)), to = `${c(iso(endAt))}T${pad(endAt.getHours())}${pad(endAt.getMinutes())}00`;
    const days = [...new Set(use.map(p => toDate(p.day).getDay()))].sort().map(d => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][d]).join(',');
    const rule = `RRULE:FREQ=WEEKLY;BYDAY=${days};UNTIL=${c(use.at(-1).day)}T235959`, url = this.cfg.siteUrl || location.origin + location.pathname;
    const name = this.onOwn() ? 'My Bible reading' : `${this.cfg.planTitle}, ${this.cfg.churchName}`, text = s => s.replace(/([\\;,])/g, '\\$1');
    return {google: 'https://calendar.google.com/calendar/render?' + new URLSearchParams({action: 'TEMPLATE', text: name, details: url, dates: `${from}/${to}`, recur: rule}),
      ics: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Church Reading Plan//EN', 'BEGIN:VEVENT', `UID:reading-plan-${start}@reading-plan`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${from}`, `DTEND:${to}`, rule, `SUMMARY:${text(name)}`, `DESCRIPTION:${text(url)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Time to read', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')};
  }

  /* ---------- what happens on a tap ---------- */
  async mark(keys, on) {
    const before = new Set(this.books()), {done, church: c} = this.d, change = keys.filter(k => done.has(k) !== on);
    const apply = v => {
      for (const k of change) {
        const [d, t] = k.split('|'), n = v ? 1 : -1; v ? done.add(k) : done.delete(k);
        if (t !== 'own') { const x = c.perDay[d] ??= {}; x[t] = Math.max(0, (x[t] || 0) + n); continue; }
        const pane = paneOf(this.d.plan, d), o = c.own ??= {chapters: 0, perDay: {}};    // a day of one's own plan lights the church's pane for it
        if (pane) { const x = o.perDay[pane] ??= [0, 0]; x[0] = Math.max(0, x[0] + n); o.chapters = Math.max(0, o.chapters + n * Math.max(1, chapters(this.d.own.find(p => p.day === d)?.own || ''))); }
      }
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
      else if (a === 'view') { Object.assign(ui, {view: v, day: null}); this.draw(); if (this.getBoundingClientRect().top < 0) this.scrollIntoView(); }
      else if (a === 'mark') await this.mark([v], !this.d.done.has(v));
      else if (a === 'mark-day') await this.mark(this.open(this.days().find(p => p.day === v)), true);
      else if (a === 'own-src') { ui.src = v; this.draw(); }
      else if (a === 'own-fill' && v === 'church') { const days = this.d.plan.map(p => ({day: p.day, reading: TRACKS.filter(t => this.d.me.tracks.includes(t.id) && p[t.id]).map(t => p[t.id]).join('; ')})).filter(p => p.reading); this.ownFill(planText(days)); }
      else if (a === 'own-fill') { const n = id => +this.root.getElementById(id).value, [from, to] = [n('own-from'), n('own-to')].sort((x, y) => x - y); this.ownFill(bookPlan(from, to, n('own-per'))); }
      else if (a === 'plan-church' || a === 'plan-own') { await this.store.saveMe({plan: a === 'plan-own' ? 'own' : 'church'}); Object.assign(ui, {view: 'today', day: null}); await this.refresh(); this.toast(a === 'plan-own' ? 'You are back on your own plan' : `You are following ${this.cfg.planTitle}`); }
      else if (a === 'caught-up') await this.mark(this.behind(), true);
      else if (a === 'undo') { const f = this.undo; this.toastEl.innerHTML = ''; await f?.(); }
      else if (a === 'day' || a === 'month') { ui[a] = v; this.draw(); if (a === 'day' && this.getBoundingClientRect().top < 0) this.scrollIntoView(); }
      else if (a === 'ics') { const l = Object.assign(document.createElement('a'), {href: URL.createObjectURL(new Blob([this.calendar(this.root.getElementById('remind-at').value || '07:00').ics], {type: 'text/calendar'})), download: 'reading-plan.ics'}); l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 10000); }
      else if (a === 'install') { const p = this.installPrompt; this.installPrompt = null; if (p) { await p.prompt(); if ((await p.userChoice).outcome === 'accepted') keep.set(APP_CARD, true); } this.draw(); }
      else if (a === 'app-card') { keep.set(APP_CARD, true); this.draw(); }
      else if (a === 'how-browser') { const [w, b] = v.split('|'); Object.assign(ui, {browser: b, how: w, howStep: 0}); this.draw(); }
      else if (a === 'how') { const [w, n] = v.split('|'); Object.assign(ui, {how: w, howStep: +n || 0}); this.draw(); this.root.getElementById('how-' + w)?.scrollIntoView({block: 'nearest'}); }
      else if (a === 'skip') { await this.store.join({name: 'Alex', tracks: ['ot', 'ps', 'nt']}); await this.go('in'); }
      else if (a === 'other-email') { keep.del(PENDING); Object.assign(ui, {step: 'email', error: ''}); this.draw(); }
      else if (a === 'sign-out') { await this.store.signOut(); this.d = null; this.drafts = {}; this.saveDrafts(); this.ui = {view: 'today'}; await this.go('out'); }
    } catch (e) { console.warn(e); if (el) el.disabled = false; this.toast(e.message || 'Something went wrong. Please try again.'); }
  }
  async submit(form) {
    const f = form.dataset.f, val = id => this.root.getElementById(id)?.value.trim() ?? '', btn = form.querySelector('.btn');
    btn.disabled = true; this.ui.error = '';
    try {
      if (f === 'email') { await this.store.sendCode(val('email')); keep.set(PENDING, {email: val('email'), at: Date.now()}); this.ui.step = 'code'; this.draw(); this.root.getElementById('code').focus(); }
      else if (f === 'code') await this.go(await this.store.checkCode(val('code').replace(/\s/g, '')));
      else if (f === 'join') { await this.store.join({name: val('name'), tracks: this.pickedTracks('join')}); this.clear('email', 'name'); await this.go('in'); }
      else if (f === 'me') { const tracks = this.onOwn() ? this.d.me.tracks : this.pickedTracks('me'); this.version = val('me-version'); keep.set('reading-plan-version', this.version); await this.store.saveMe({name: val('me-name'), tracks}); await this.refresh(); this.toast('Saved'); }
      else if (f === 'own') {
        const {days, errors} = this.readOwn();
        if (errors.length || !days.length) { this.ownPreview(); this.root.getElementById('own-preview').scrollIntoView({block: 'nearest'}); throw new Error(errors.length ? 'Fix the lines shown in red first.' : 'There are no readings in the box yet.'); }
        await this.store.saveOwn(days); this.clear(...Object.keys(this.drafts).filter(k => k.startsWith('own-'))); Object.assign(this.ui, {view: 'today', day: null, src: null});
        await this.refresh(); this.toast('Your plan is ready. Your check marks light the church’s window too.'); if (this.getBoundingClientRect().top < 0) this.scrollIntoView();
      }
    } catch (e) { console.warn(e); const m = e.message || 'Something went wrong. Please try again.'; if (this.ui.step) { this.ui.error = m; const t = TRACKS.map(x => this.root.getElementById('join-' + x.id)?.checked); this.draw(); if (f === 'join') TRACKS.forEach((x, i) => this.root.getElementById('join-' + x.id).checked = t[i]); } else this.toast(m); }
    finally { btn.disabled = false; }
  }
  async changed(t) {
    if (t.id === 'demo-day' && t.value) { this.store.setToday(t.value); Object.assign(this.ui, {day: null, month: null}); if (this.d) await this.refresh(); }
    else if (t.id === 'remind-at' && t.value) this.root.getElementById('gcal').href = this.calendar(t.value).google;
    else if (t.id === 'own-file' && t.files[0]) {
      const f = t.files[0]; t.value = '';
      if (/\.(xlsx?|numbers|pdf|docx?|pages)$/i.test(f.name) || f.size > 500000) return this.toast('That kind of file can’t be opened here. Save the spreadsheet as CSV, or copy its rows and paste them into the box.');
      this.ownFill(await f.text());
    }
  }
}
if (!customElements.get('church-reading-plan')) customElements.define('church-reading-plan', ReadingPlan);
})();
