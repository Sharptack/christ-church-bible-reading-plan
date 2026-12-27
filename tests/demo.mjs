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
await Promise.all([phone(),desktop(),small()]);
assert.deepEqual(errs,[]);console.log('DEMO passed');
}finally{await b.close()}
