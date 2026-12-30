// Clicks through the demo in Chrome at phone and desktop sizes.   SHOTS=folder saves screenshots.
import p from 'puppeteer-core'; import assert from 'assert';
const CHROME=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',URL_=new URL('../demo.html',import.meta.url).href,shots=process.env.SHOTS;
const b=await p.launch({executablePath:CHROME,headless:true});
try{
const errs=[];const open=async(w,h)=>{const c=await b.createBrowserContext(),g=await c.newPage();g.on('pageerror',e=>errs.push(e.message));g.on('console',m=>m.type()==='error'&&errs.push(m.text()));await g.setViewport({width:w,height:h});await g.goto(URL_);await until(g,'h1');await g.evaluate(()=>document.fonts.ready);return g};
const $=(g,f,...a)=>g.evaluate(`(()=>{const el=document.querySelector('church-reading-plan'),r=el.shadowRoot;return (${f})(r,el,...${JSON.stringify(a)})})()`);
const click=(g,s)=>$(g,`(r,el,s)=>{const x=r.querySelector(s);if(!x)throw Error('missing '+s);x.click()}`,s);
const until=(g,s)=>g.waitForFunction(s=>document.querySelector('church-reading-plan')?.shadowRoot?.querySelector(s),{timeout:8000},s);
const txt=g=>$(g,`r=>r.querySelector('.app').innerText`),has=(g,s)=>g.waitForFunction(s=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.app').innerText.includes(s),{timeout:8000},s);
const fits=async(g,n)=>assert(await g.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'sideways scroll: '+n),shot=(g,n,full)=>shots&&g.screenshot({path:`${shots}/${n}.png`,fullPage:!!full});
const set=(g,id,v)=>$(g,`(r,e,id,v)=>{const x=r.getElementById(id);x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}));x.dispatchEvent(new Event('change',{bubbles:true}))}`,id,v);
const count=async g=>+(await txt(g)).match(/(\d+) of (\d+) readings done/)[1];

const phone=async()=>{
 const g=await open(390,844);await fits(g,'sign in');await shot(g,'m-signin');
 await (await g.$('pierce/#email')).type('test@example.com');await click(g,'form .btn');await until(g,'#code');await click(g,'form .btn');await until(g,'#name');await shot(g,'m-join',1);
 for(const t of['ot','ps','nt'])await click(g,'#join-'+t);await (await g.$('pierce/#name')).type('Jo <b>');await click(g,'form .btn');await has(g,'Choose at least one');
 for(const t of['ot','ps','nt'])await click(g,'#join-'+t);await click(g,'form .btn');await until(g,'.mark');
 const t=await txt(g);for(const s of['Friday, March 26','Good Friday','Mark 15','Psalm 37','Deuteronomy 5-6','Jo <b>','Welcome to One Story 2027'])assert(t.includes(s),s);for(const s of['Talk about','Starting','About ','Tolle lege','Manage'])assert(!t.includes(s),s);
 await click(g,'#letter summary');await has(g,'Tolle lege');assert.equal(await $(g,`r=>r.querySelectorAll('#letter h3, #letter blockquote').length`),2,'letter heading and quote');await g.reload();await until(g,'.mark');assert(!(await txt(g)).includes('Tolle lege'),'letter starts closed');await shot(g,'m-today',1);
 const n=await count(g);await click(g,'.mark[data-v$=nt]');assert.equal(await count(g),n+1);await click(g,'.toast button');await g.waitForFunction(n=>document.querySelector('church-reading-plan').shadowRoot.querySelector('figcaption').textContent.startsWith(n+' of'),{},n);
 await click(g,'[data-a=mark-day]');assert.equal(await count(g),n+3);await has(g,'All done for this day');
 await g.reload();await until(g,'.mark.on');assert.equal(await count(g),n+3);
 await click(g,'[data-a=caught-up]');await g.waitForFunction(()=>!document.querySelector('church-reading-plan').shadowRoot.querySelector('[data-a=caught-up]'));
 for(const v of['plan','together','helps','me']){await click(g,`[data-a=view][data-v=${v}]`);await fits(g,v);await shot(g,'m-'+v)}
 await click(g,'#me-ot');await click(g,'form[data-f=me] .btn');await has(g,'Reminder'.slice(0,0)+'Psalms');await click(g,'[data-v=today]');const u=await txt(g);assert(!u.includes('Deuteronomy 5-6')&&u.includes('Psalms and Proverbs plus New Testament'),'tracks');
 await click(g,'[data-v=plan]');assert(!(await txt(g)).includes('Deuteronomy'));
};
const desktop=async()=>{
 const g=await open(1280,900);await shot(g,'l-signin');await click(g,'[data-a=skip]');await until(g,'.mark');await shot(g,'l-today',1);
 await click(g,'[data-v=plan]');await shot(g,'l-plan');assert(!(await txt(g)).includes('Welcome to'),'letter moved to Today');
 await click(g,'[data-v=together]');let t=await txt(g);assert(t.includes('chapters read together')&&/13\s+people reading along/.test(t));for(const s of['Ruth','Dana','reading today','Who is reading'])assert(!t.includes(s),s);await shot(g,'l-together');
 await click(g,'[data-v=helps]');t=await txt(g);for(const s of['BibleProject','Blue Letter Bible','Listen instead of reading'])assert(t.includes(s),s);assert.equal(await $(g,`r=>r.querySelectorAll('.help').length`),3);assert(!t.includes('introduction'));await shot(g,'l-helps');
 await click(g,'[data-a=view][data-v=me]');t=await txt(g);for(const s of['leader','weekly','see my progress'])assert(!t.toLowerCase().includes(s),s);
 await set(g,'demo-day','2027-03-25');await click(g,'[data-v=today]');t=await txt(g);for(const s of['Proverbs 9:1-6','Psalms and Proverbs','Deuteronomy 2-4','Mark 14','Maundy Thursday'])assert(t.includes(s),s);
 for(const day of['2026-12-25','2027-03-27','2028-02-01','2027-01-01']){await set(g,'demo-day',day);for(const v of['today','plan','together','helps','me'])await click(g,`[data-a=view][data-v=${v}]`)}
};
const small=async()=>{const g=await open(360,740);await click(g,'[data-a=skip]');await until(g,'.mark');for(const day of['2026-12-20','2027-01-01','2027-10-30','2027-12-31'])for(const v of['today','plan','together','helps','me']){await set(g,'demo-day',day);await click(g,`[data-a=view][data-v=${v}]`);await fits(g,`360 ${day} ${v}`)}
 await $(g,`(r,e)=>{const d=window.READING_PLAN_DEMO.plan;if(d.length!==261||d[0].day!=='2027-01-01'||d[260].day!=='2027-12-31'||d[260].nt||d.find(p=>p.day==='2027-10-11').ot!=='Job 1-3'||d.filter(p=>p.ps.startsWith('Proverbs')).length!==104)throw Error('plan')}`);await click(g,'[data-a=sign-out]');await until(g,'#email')};
// A plan of one's own: from books, from the church's, pasted or from a file. It still lights the church's window.
const own=async()=>{const g=await open(390,844),toast=s=>g.waitForFunction(s=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.toast').textContent.includes(s),{timeout:8000},s);await click(g,'[data-a=skip]');await until(g,'.mark');
 const total=async()=>{await click(g,'[data-v=together]');return +(await txt(g)).match(/([\d,]+)\s+chapters read together/)[1].replace(/,/g,'')};
 await click(g,'[data-a=view][data-v=me]');await has(g,'Read a different plan');await click(g,'[data-a=view][data-v=myplan]');await has(g,'Your own plan');await has(g,'Your plan shows here');await fits(g,'own empty');
 await click(g,'[data-a=own-src][data-v=books]');await set(g,'own-from','39');await set(g,'own-to','42');await set(g,'own-per','1');await click(g,'[data-a=own-fill][data-v=books]');
 await has(g,'89 days, Fri, Mar 26, 2027 to Wed, Jul 28, 2027');await shot(g,'o-books',1);await fits(g,'own books');
 await set(g,'own-start','2027-03-29');await has(g,'Mon, Mar 29, 2027');await click(g,'#own-wd-6');await has(g,'89 days, Mon, Mar 29, 2027 to Fri, Jul 9, 2027');
 await click(g,'form[data-f=own] .btn');await toast('Your plan is ready');await has(g,'Coming up');let t=await txt(g);assert(t.includes('Matthew 1')&&t.includes('0 of 89 readings done')&&t.includes('your own plan'),'own today');await shot(g,'o-today',1);
 const before=await total();await click(g,'[data-v=today]');await click(g,'.mark');await has(g,'1 of 89 readings done');assert.equal(await total(),before+1,'own chapter counts for the church');
 t=await txt(g);assert(/13\s+people reading along/.test(t));await shot(g,'o-together');
 await click(g,'[data-v=plan]');await has(g,'Your own plan');await has(g,'Change my plan');
 await click(g,'[data-a=view][data-v=myplan]');await has(g,'89 days');assert((await $(g,`r=>r.getElementById('own-text').value`)).startsWith('Mon, Mar 29, 2027: Matthew 1\nTue, Mar 30: Matthew 2'),'saved plan shown as lines');
 await g.evaluate(()=>{window.confirm=()=>true});
 await click(g,'[data-a=own-src][data-v=church]');await click(g,'[data-a=own-fill][data-v=church]');await has(g,'261 days, Fri, Jan 1, 2027 to Fri, Dec 31, 2027');
 await set(g,'own-text','Date,OT,NT,Note\n2027-03-26,Ruth 1-4,John 1,Good Friday\nMar 27: Psalm 1\nFeb 30: Jude\nMark 1');await has(g,'Fix this first');await has(g,'Line 4');await shot(g,'o-error');
 await click(g,'form[data-f=own] .btn');await toast('Fix the lines');
 const f=await g.$('pierce/#own-file');const csv=(await import('os')).tmpdir()+'/own-plan-test.csv';(await import('fs')).writeFileSync(csv,'Day,Reading\n1,Genesis 1\n2,Genesis 2\n3,Genesis 3\n');
 await click(g,'[data-a=own-src][data-v=file]');await (await g.$('pierce/#own-file')).uploadFile(csv);await has(g,'3 days');assert.equal(await $(g,`r=>r.getElementById('own-text').value`),'Day,Reading\n1,Genesis 1\n2,Genesis 2\n3,Genesis 3\n');
 await click(g,'form[data-f=own] .btn');await has(g,'1 of 3 readings done');assert((await txt(g)).includes('Monday, March 29'),'a check mark stays with its date when the plan changes');await g.reload();await until(g,'.mark');await has(g,'1 of 3 readings done');
 await click(g,'[data-a=view][data-v=me]');await has(g,'following your own plan: 3 days');assert(!(await txt(g)).includes('Choose your track'));await click(g,'form[data-f=me] .btn');await toast('Saved');
 await click(g,'[data-a=plan-church]');await toast('You are following One Story 2027');await has(g,'Deuteronomy 5-6');await click(g,'[data-a=view][data-v=me]');await click(g,'[data-a=plan-own]');await has(g,'1 of 3 readings done');
};
await Promise.all([phone(),desktop(),small(),own()]);
assert.deepEqual(errs,[]);console.log('DEMO passed');
}finally{await b.close()}
