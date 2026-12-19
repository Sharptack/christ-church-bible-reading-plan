// Sends the weekly email through Resend.
//   mode "send": the Sunday schedule, proven by the cron key. Everyone who wants it and hasn't had it yet.
//   mode "test": a signed-in leader. Goes only to that leader.
//   ?stop=TOKEN: the unsubscribe button that mail apps show.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { addDays, chapters, iso, mondayOf, TRACKS, weeklyEmail } from './compose.js';

const env = (k: string) => Deno.env.get(k) ?? '';
const secret = env('SUPABASE_SECRET_KEYS') ? JSON.parse(env('SUPABASE_SECRET_KEYS')).default : env('SUPABASE_SERVICE_ROLE_KEY');
const db = createClient(env('SUPABASE_URL'), secret, { auth: { persistSession: false } });
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
// deno-lint-ignore no-explicit-any
const ok = async (q: any) => { const { data, error } = await q; if (error) throw error; return data; };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  try {
    const stop = new URL(req.url).searchParams.get('stop');
    if (stop) {
      await ok(createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY')).rpc('unsubscribe', { p_token: stop }));
      return reply(200, { stopped: true });
    }
    const { mode, week } = await req.json().catch(() => ({}));
    let people, monday;
    if (mode === 'send') {
      const { cron_key } = await ok(db.from('settings').select('cron_key').single());
      if (req.headers.get('x-cron-key') !== cron_key) return reply(401, { error: 'Not allowed' });
      const today = iso(new Date());
      monday = mondayOf(today) === today ? today : addDays(mondayOf(today), 7);      // the week about to start
      people = await ok(db.rpc('weekly_recipients', { p_week: monday }));
    } else if (mode === 'test') {
      const { data: { user } } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer /i, ''));
      const me = user && await ok(db.from('members').select('id,role,tracks,stop_token').eq('id', user.id).maybeSingle());
      if (me?.role !== 'leader') return reply(403, { error: 'Only leaders can send a test.' });
      if (!/^\d{4}-\d\d-\d\d$/.test(week ?? '')) return reply(400, { error: 'Choose a week first.' });
      monday = mondayOf(week);
      people = [{ ...me, email: user!.email }];
    } else return reply(400, { error: 'Unknown request' });

    const key = env('RESEND_API_KEY'), from = env('EMAIL_FROM'), site = env('SITE_URL');
    if (!key || !from || !site) return reply(503, { error: 'Email is not set up yet. See the README.' });

    const [plan, intros, note, church] = await Promise.all([
      ok(db.from('plan_days').select('day,ot,ps,nt,note').order('day')),
      ok(db.from('intros').select('book,body,clip_url').eq('reviewed', true)),
      ok(db.from('weekly_notes').select('message,question,clip_url').eq('week', monday).maybeSingle()),
      ok(db.rpc('church_progress')),
    ]);
    const books = Object.fromEntries(intros.map((i: { book: string }) => [i.book, i]));
    let total = 0;
    for (const p of plan) for (const t of TRACKS) total += (church.perDay[p.day]?.[t.id] ?? 0) * (p[t.id] ? chapters(p[t.id]) : 0);

    let sent = 0;
    for (let i = 0; i < people.length; i += 100) {
      const some = people.slice(i, i + 100), mail = [], who = [];
      for (const p of some) {
        const m = weeklyEmail({ monday, plan, intros: books, note, tracks: p.tracks, total, url: site, churchName: env('CHURCH_NAME') || 'Christ Church', planTitle: env('PLAN_TITLE') || 'One Story 2027', unsubscribe: `${site}?unsubscribe=${p.stop_token}` });
        if (!m.readings) continue;
        mail.push({ from, to: [p.email], subject: m.subject, html: m.html, headers: { 'List-Unsubscribe': `<${env('SUPABASE_URL')}/functions/v1/weekly-email?stop=${p.stop_token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
        who.push({ week: monday, member_id: p.id });
      }
      if (!mail.length) continue;
      const r = await fetch('https://api.resend.com/emails/batch', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'idempotency-key': `${mode}-${monday}-${who[0].member_id}-${mode === 'test' ? Date.now() : mail.length}` }, body: JSON.stringify(mail) });
      if (!r.ok) { console.error(await r.text()); return reply(502, { error: 'The email service refused the message. Check the function logs.', sent }); }
      if (mode === 'send') await ok(db.from('email_log').insert(who));
      sent += mail.length;
    }
    return reply(200, { week: monday, sent });
  } catch (e) {
    console.error(e);
    return reply(500, { error: 'Something went wrong sending the email.' });
  }
});
