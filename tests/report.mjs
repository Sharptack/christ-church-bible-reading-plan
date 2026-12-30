// The private report page: sign in, see the report only if it was shared with you, share it on.
// Runs report.html with the real Supabase library against canned server replies.   SHOTS=folder node tests/report.mjs  saves screenshots.
import p from 'puppeteer-core'; import assert from 'assert'; import http from 'http'; import fs from 'fs';
const dir = new URL('../', import.meta.url).pathname.replace(/%20/g, ' '), CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const page = fs.readFileSync(dir + 'report.html', 'utf8').replace(/https:\/\/\w+\.supabase\.co/, 'https://fake.supabase.co');
const srv = http.createServer((q, r) => { if (q.url.startsWith('/icons/')) return r.writeHead(204).end(); r.setHeader('content-type', 'text/html'); r.end(page); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const day = i => { const d = new Date(2027, 0, 15 + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const sample = process.env.SAMPLE ? JSON.parse(fs.readFileSync(process.env.SAMPLE, 'utf8')) : {
  summary: [{Total: 'Readers', Count: '2'}, {Total: 'Average caught up', Count: '75%'}],
  readers: [{Name: 'Ann <b>', Email: 'ann@x.org', Reading: 'New Testament', Joined: 'Dec 30', 'Checked off': 3, 'Due so far': 4, 'Caught up': '75%', Behind: 1, 'Books finished': 0, 'Last checked off': 'Jan 14', 'Read up to': 'Jan 14'},
            {Name: 'Lead', Email: 'lead@x.org', Reading: 'The Whole Bible', Joined: 'Dec 19', 'Checked off': 0, 'Due so far': 12, 'Caught up': '0%', Behind: 9, 'Books finished': 0, 'Last checked off': 'Not yet', 'Read up to': null}],
  progress: [{Name: 'Ann <b>', Reading: 'New Testament', 'Checked off': 3, 'Due so far': 4, Behind: 1, 'Latest checked off': 'Matthew 3 (Jan 14)', 'First not checked off': 'Matthew 2 (Jan 13)'}],
  daily: Array.from({length: 60}, (_, i) => ({Day: day(i - 59), 'People reading': i % 3, 'Readings checked off': i % 5})),
  books: [{Book: 'Matthew', Starts: 'Jan 1', 'Reading it': 2, Finished: 0}], not_joined: [{Email: 'new@x.org', 'First signed in': 'Dec 30'}], viewers: ['lead@x.org'], today: day(0)};
const b = await p.launch({executablePath: CHROME, headless: true});
try {
  const g = await b.newPage(), errs = [], log = []; g.on('pageerror', e => errs.push(e.message));
  const U = '00000000-0000-0000-0000-000000000001', user = {id: U, email: 'Lead@x.org', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z'};
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), exp = Math.floor(Date.now() / 1000) + 3600, jwt = `${b64({alg: 'HS256', typ: 'JWT'})}.${b64({sub: U, exp, role: 'authenticated'})}.c2ln`;
  let viewers = [];
  await g.setRequestInterception(true);
  g.on('request', q => {
    const u = new URL(q.url()); if (u.host !== 'fake.supabase.co') return q.continue();
    const h = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}, m = q.method(), send = (o, status = 200) => q.respond({status, headers: h, contentType: 'application/json', body: o === undefined ? '' : JSON.stringify(o)});
    if (m === 'OPTIONS') return q.respond({status: 200, headers: {...h, 'access-control-allow-headers': q.headers()['access-control-request-headers'] || '*'}});
    const body = q.postData() ? JSON.parse(q.postData()) : null; log.push([u.pathname.split('/').pop(), body]); const k = u.pathname.split('/').pop();
    if (k === 'otp') return send({});
    if (k === 'verify') return body.token === '123456' ? send({access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user}) : send({code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid'}, 403);
    if (k === 'user') return send(user);
    if (k === 'logout') return send(undefined, 204);
    if (k === 'reading_report') return viewers.includes('lead@x.org') ? send({...sample, viewers}) : send({code: 'P0001', message: 'This report has not been shared with you.'}, 400);
    if (k === 'report_share') { viewers.push(body.p_email); return send(undefined, 204); }
    if (k === 'report_unshare') { viewers = viewers.filter(v => v !== body.p_email); return send(undefined, 204); }
    return send({message: 'unexpected ' + u.pathname}, 404);
  });
  const url = `http://127.0.0.1:${srv.address().port}/`, text = () => g.evaluate(() => document.body.innerText);
  const has = s => g.waitForFunction(s => document.body.innerText.includes(s), {timeout: 8000}, s), click = s => g.$eval(s, x => x.click());
  const shot = async (name, w = 1100) => { if (!process.env.SHOTS) return; await g.setViewport({width: w, height: 900}); await g.screenshot({path: `${process.env.SHOTS}/${name}.png`, fullPage: true}); };
  await g.goto(url); await g.waitForSelector('#email'); await shot('1-sign-in', 420);
  await g.type('#email', 'lead@x.org'); await click('form button'); await g.waitForSelector('#code');
  await g.type('#code', '999999'); await click('form button'); await has('didn’t work');
  await g.$eval('#code', x => x.value = ''); await g.type('#code', '123456'); await click('form button');
  await has('hasn’t been shared with'); assert(!(await text()).includes('ann@x.org')); await shot('2-not-shared', 420);   // signed in, but nothing shown
  viewers = ['lead@x.org']; await click('[data-a=refresh]'); await has('At a glance');
  if (process.env.SAMPLE) { viewers.push('pastor@example.org'); await click('[data-a=refresh]'); await g.waitForSelector('.who'); await click('.who'); await g.waitForSelector('.more');
    await shot('3-report'); await shot('4-report-phone', 390); process.exit(0); }   // pictures of a fuller report only
  const t = await text(); for (const s of ['Ann <b>', 'ann@x.org', 'Matthew', 'new@x.org', '(you)', '75%']) assert(t.includes(s), s);
  assert.equal(await g.$$eval('.who b', x => x.length), 0);                                                                  // names are text, never markup
  assert(!t.includes('Stop sharing'));                                                                                       // you can't take yourself off
  await click('[data-who="Ann <b>"]'); await has('Matthew 3 (Jan 14)');
  await g.type('#find', 'lead'); await has('1 of 2'); assert(!(await text()).includes('Ann <b>')); await g.$eval('#find', x => { x.value = ''; x.dispatchEvent(new Event('input', {bubbles: true})); });
  await g.type('#share', 'Pastor@Church.org'); await click('form[data-f=share] button'); await has('can see the report now');
  assert.deepEqual(log.find(l => l[0] === 'report_share')[1], {p_email: 'pastor@church.org'}); assert((await text()).includes('pastor@church.org'));
  const mail = await g.$eval('.sent a.btn', a => decodeURIComponent(a.href)); assert(mail.startsWith('mailto:pastor@church.org') && mail.includes(url), mail);
  await g.reload(); await has('At a glance');                                                                                // still signed in
  await shot('3-report'); await shot('4-report-phone', 390);
  g.on('dialog', d => d.accept()); await click('[data-unshare="pastor@church.org"]'); await g.waitForFunction(() => !document.body.innerText.includes('pastor@church.org'));
  await click('[data-a=out]'); await g.waitForSelector('#email'); await g.reload(); await g.waitForSelector('#email');
  assert.deepEqual(errs, []);
  console.log('Report page: passed');
} finally { await b.close(); srv.close(); }
