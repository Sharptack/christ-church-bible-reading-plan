// Clicks through the demo in Chrome at phone and desktop sizes.   SHOTS=folder saves screenshots.
import p from 'puppeteer-core'; import assert from 'assert'; import {weeklyEmail} from '../supabase/functions/weekly-email/compose.js';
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
 const t=await txt(g);for(const s of['Friday, March 26','Good Friday','Mark 15','Psalm 37','Deuteronomy 5-6','Jo <b>','Holy Week'])assert(t.includes(s),s);await shot(g,'m-today',1);
 const n=await count(g);await click(g,'.mark[data-v$=nt]');assert.equal(await count(g),n+1);await click(g,'.toast button');await g.waitForFunction(n=>document.querySelector('church-reading-plan').shadowRoot.querySelector('figcaption').textContent.startsWith(n+' of'),{},n);
 await click(g,'[data-a=mark-day]');assert.equal(await count(g),n+3);await has(g,'All done for this day');
 await g.reload();await until(g,'.mark.on');assert.equal(await count(g),n+3);
 await (await g.$('pierce/#post-today')).type('A <img src=x onerror=alert(1)> thought');await click(g,'form[data-f=post] .btn');await has(g,'A <img src=x');
 await click(g,'[data-a=caught-up]');await g.waitForFunction(()=>!document.querySelector('church-reading-plan').shadowRoot.querySelector('[data-a=caught-up]'));
 for(const v of['plan','together','talk','helps','manage','me']){await click(g,`[data-a=view][data-v=${v}]`);await fits(g,v);await shot(g,'m-'+v,v==='manage')}
 await click(g,'#me-ot');await click(g,'form[data-f=me] .btn');await has(g,'Reminder'.slice(0,0)+'Psalms');await click(g,'[data-v=today]');const u=await txt(g);assert(!u.includes('Deuteronomy 5-6')&&u.includes('Psalms and New Testament'),'tracks');
 await click(g,'[data-v=plan]');assert(!(await txt(g)).includes('Deuteronomy'));
};
const leader=async()=>{
 const g=await open(1280,900);await shot(g,'l-signin');await click(g,'[data-a=skip]');await until(g,'.mark');await shot(g,'l-today',1);
 for(const v of['plan','together'])await click(g,`[data-v=${v}]`),await shot(g,'l-'+v);
 await click(g,'[data-v=helps]');await has(g,'67 introductions waiting');await $(g,`r=>{r.getElementById('book-Genesis').open=true}`);await shot(g,'l-helps');await click(g,'[data-a=approve][data-v=Genesis]');await has(g,'66 introductions waiting');
 await click(g,'[data-a=edit][data-v=Exodus]');await until(g,'#intro-Exodus');await set(g,'intro-Exodus','New words');await set(g,'clip-Exodus','https://example.org/clip');await click(g,'form[data-f=intro] .btn');await has(g,'65 introductions waiting');
 await click(g,'[data-v=manage]');await until(g,'#mail h1');let m=await $(g,`r=>r.getElementById('mail').innerText`);for(const s of['Deuteronomy','Mark 16','1 Peter 1','Starting 1 Peter','chapters together'])assert(m.includes(s),'mail: '+s);
 await set(g,'week-message','Hello <church>');m=await $(g,`r=>r.getElementById('mail').innerText`);assert(m.includes('Hello <church>'));await click(g,'form[data-f=week] .btn');await has(g,'(has a note)'.slice(0,0)+'Weekly email');await shot(g,'l-manage',1);
 const put=async t=>{await set(g,'plan-text',t);return $(g,`r=>r.getElementById('plan-preview').innerText`)};
 assert((await put('Date,Old Testament,Psalms,New Testament\nJan 1,Genesis 1,,Mark 1\nFeb 30,Genesis 2,,')).includes('Line 3'));assert((await put('Jan 1,Genesis 1\nJan 1,Genesis 2')).includes('twice'));
 assert((await put('Date\tPsalms\tNew Testament\n3/25/2027\t☐ Psalm 1\t☐ John 1\nMar 26\t2\tJohn 2; John 3')).includes('2 days'));await click(g,'[data-a=save-plan]');await has(g,'John 2; John 3');
 for(const day of['2026-12-25','2027-03-27','2028-02-01','2027-01-01']){await set(g,'demo-day',day);for(const v of['today','plan','together','talk','helps','manage','me'])await click(g,`[data-a=view][data-v=${v}]`)}
};
const small=async()=>{const g=await open(360,740);await click(g,'[data-a=skip]');await until(g,'.mark');for(const day of['2026-12-20','2027-01-01','2027-10-30','2027-12-31'])for(const v of['today','plan','together','talk','helps','manage','me']){await set(g,'demo-day',day);await click(g,`[data-a=view][data-v=${v}]`);await fits(g,`360 ${day} ${v}`)}
 await $(g,`(r,e)=>{const d=window.READING_PLAN_DEMO.plan;if(d.length!==261||d[0].day!=='2027-01-01'||d[260].day!=='2027-12-31')throw Error('plan')}`);await click(g,'[data-a=sign-out]');await until(g,'#email')};
await Promise.all([phone(),leader(),small()]);
const mail=weeklyEmail({monday:'2027-01-04',plan:[{day:'2027-01-04',ot:'Genesis 4-7',ps:'Psalm 2',nt:'Matthew 2',note:''}],intros:{Genesis:{body:'x'}},note:null,tracks:['nt'],churchName:'C',planTitle:'P',url:'https://e.org/',total:0,unsubscribe:'https://e.org/?unsubscribe=1'});
assert(mail.html.includes('Matthew 2')&&!mail.html.includes('Genesis')&&mail.html.includes('unsubscribe=1'));
assert.deepEqual(errs,[]);console.log('DEMO passed');
}finally{await b.close()}
