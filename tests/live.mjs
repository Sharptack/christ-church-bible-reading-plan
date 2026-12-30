// The live sign-in and saving paths, using the real Supabase library against canned replies.
// Runs the real supabase-js client in the page against canned server replies.
import p from 'puppeteer-core'; import assert from 'assert'; import http from 'http'; import fs from 'fs';
const dir=new URL('../',import.meta.url).pathname.replace(/%20/g,' '),CHROME=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const srv=http.createServer((q,r)=>{if(q.url.startsWith('/reading-plan.js')){r.setHeader('content-type','text/javascript');r.end(fs.readFileSync(dir+'reading-plan.js'))}else if(q.url.startsWith('/favicon'))r.writeHead(204).end();else{r.setHeader('content-type','text/html');r.end(fs.readFileSync(dir+'index.html','utf8').replace(/supabase-url="[^"]*"/,'supabase-url="https://fake.supabase.co"').replace(/supabase-key="[^"]*"/,'supabase-key="sb_publishable_x"'))}});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const b=await p.launch({executablePath:CHROME,headless:true});
try{
const g=await b.newPage(),errs=[],log=[];g.on('pageerror',e=>errs.push(e.message));
const U='00000000-0000-0000-0000-000000000001',O='00000000-0000-0000-0000-000000000002',user={id:U,email:'lead@x.org',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),exp=Math.floor(Date.now()/1000)+3600,jwt=`${b64({alg:'HS256',typ:'JWT'})}.${b64({sub:U,exp,role:'authenticated'})}.c2ln`;
const n=new Date(),t=`${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`;
let joined=false,failProgress=false,plan='church',own=[];const done=new Set();
await g.setRequestInterception(true);
const handler=q=>{const u=new URL(q.url());if(u.host!=='fake.supabase.co')return q.continue();
 const h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},m=q.method(),send=(o,status=200)=>q.respond({status,headers:h,contentType:'application/json',body:o===undefined?'':JSON.stringify(o)});
 if(m==='OPTIONS')return q.respond({status:200,headers:{...h,'access-control-allow-headers':q.headers()['access-control-request-headers']||'*'}});
 const body=q.postData()?JSON.parse(q.postData()):null;log.push([m,u.pathname+u.search,body]);const k=u.pathname.split('/').pop();
 if(k==='otp')return send({});if(k==='verify')return body.token==='123456'?send({access_token:jwt,refresh_token:'r',token_type:'bearer',expires_in:3600,expires_at:exp,user}):send({code:403,error_code:'otp_expired',msg:'Token has expired or is invalid'},403);
 if(k==='user')return send(user);
 if(k==='join_church'){joined=true;return send(undefined,204)}
 if(k==='members'){if(m==='PATCH'){plan=body.plan||plan;return send(undefined,204)}return send(joined?[{id:U,name:'Lead',tracks:['ot','nt'],plan}]:[])}
 if(k==='own_days')return send(own.map(({day,reading})=>({day,reading})));
 if(k==='save_own_plan'){own=body.p_days;plan='own';return send(undefined,204)}
 if(k==='plan_days')return send([{day:t,ot:'Genesis 1-3',ps:'Psalm 1',nt:'John 3',note:''}]);
 if(k==='intros')return send(u.searchParams.get('book')==='eq.Welcome'?{body:'Welcome letter text'}:null);
 if(k==='church_progress')return send({members:2,readers:{ot:1,ps:1,nt:2},perDay:{[t]:{nt:1}}});
 if(k==='progress'){if(m==='GET')return send([...done].map(x=>({day:x.split('|')[0],track:x.split('|')[1]})));if(failProgress)return send({message:'down'},500);if(m==='POST')body.forEach(x=>done.add(x.day+'|'+x.track));else done.clear();return send(undefined,m==='POST'?201:204)}
 return send({message:'unexpected '+u.pathname},404)};g.on('request',handler);
await g.goto(`http://127.0.0.1:${srv.address().port}/`);
const sel=s=>g.waitForSelector('pierce/'+s,{timeout:8000}),click=async s=>(await sel(s)).evaluate(x=>x.click()),txt=()=>g.evaluate(()=>document.querySelector('church-reading-plan').shadowRoot.textContent),has=s=>g.waitForFunction(s=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.app').innerText.includes(s),{timeout:8000},s);
await (await sel('#email')).type('lead@x.org');await click('form .btn');
await (await sel('#code')).type('999999');await click('form .btn');await has('expired or is invalid');
await (await sel('#code')).type('123456');await click('form .btn');
await (await sel('#name')).type('Lead');assert(!(await txt()).includes('Invite code'));await click('form .btn');
await has('John 3');for(const s of['Manage','Talk','Ann'])assert(!(await txt()).includes(s),s);
assert(!(await txt()).includes('Psalm 1'));await click('.mark[data-v$=nt]');await g.waitForFunction(()=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.toast').textContent.includes('finishes John'));assert.equal(done.size,1);
const up=log.find(l=>l[0]==='POST'&&l[1].includes('/progress'));assert(decodeURIComponent(up[1]).includes('on_conflict=member_id,day,track'));assert.deepEqual(up[2],[{member_id:U,day:t,track:'nt'}]);const jc=log.find(l=>l[1].includes('join_church'))[2];assert.deepEqual(jc,{p_name:'Lead',p_tracks:['ot','ps','nt']});
await g.reload();await sel('.mark.on');assert(!(await txt()).includes('Your email'));            // still signed in
failProgress=true;await click('.mark.on');await g.waitForFunction(()=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.toast').textContent.includes('did not save'));await sel('.mark.on');
await click('#letter summary');await has('Welcome letter text');
await click('[data-v=together]');await has('people reading along');assert(!(await txt()).includes('Lead ('));
await click('[data-v=helps]');await has('Blue Letter Bible');
failProgress=false;await click('[data-a=view][data-v=me]');await click('[data-a=view][data-v=myplan]');await has('Your plan shows here');   // a plan of one's own
await g.evaluate(t=>{const x=document.querySelector('church-reading-plan').shadowRoot.getElementById('own-text');x.value=t+': Ruth 1-4\nGenesis 1';x.dispatchEvent(new Event('input',{bubbles:true}))},t);await has('2 days');await click('form[data-f=own] .btn');await has('Ruth 1-4');
assert.deepEqual(log.find(l=>l[1].includes('save_own_plan'))[2].p_days[0],{day:t,reading:'Ruth 1-4',chapters:4});
await click('.mark');await g.waitForFunction(()=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.toast').textContent.includes('finishes Ruth'));assert(done.has(t+'|own'),'own mark saved');
assert(log.filter(l=>l[1].includes('/progress')&&l[0]==='GET').at(-1)[1].includes('track=eq.own'),'only own marks fetched');
await click('[data-a=view][data-v=me]');await click('[data-a=plan-church]');await has('John 3');assert.equal(plan,'church');
assert(!(await txt()).includes('Pretend today'));
const g2=await(await b.createBrowserContext()).newPage();g2.on('pageerror',e=>errs.push(e.message));await g2.setRequestInterception(true);g2.on('request',handler);joined=false;   // old links with ?invite= still work
const sel2=s=>g2.waitForSelector('pierce/'+s,{timeout:8000}),click2=async s=>(await sel2(s)).evaluate(x=>x.click()),has2=s=>g2.waitForFunction(s=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.app').innerText.includes(s),{timeout:8000},s);
await g2.goto(`http://127.0.0.1:${srv.address().port}/?invite=onestory124`);await (await sel2('#email')).type('ann@x.org');await click2('form .btn');await (await sel2('#code')).type('123456');await click2('form .btn');
await (await sel2('#name')).type('Ann');await click2('form .btn');await has2('John 3');
// An iPhone in Chrome: the code screen survives a reload, and the home-screen card shows Chrome's steps until hidden.
const c3=await b.createBrowserContext(),g3=await c3.newPage();g3.on('pageerror',e=>errs.push(e.message));await g3.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0 Mobile/15E148 Safari/604.1');await g3.setViewport({width:390,height:844,isMobile:true,hasTouch:true});await g3.setRequestInterception(true);g3.on('request',handler);joined=true;
const sel3=s=>g3.waitForSelector('pierce/'+s,{timeout:8000}),click3=async s=>(await sel3(s)).evaluate(x=>x.click()),txt3=()=>g3.evaluate(()=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.app').innerText),has3=s=>g3.waitForFunction(s=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.app').innerText.includes(s),{timeout:8000},s);
await g3.goto(`http://127.0.0.1:${srv.address().port}/`);await has3('Put it on your home screen first');if(process.env.SHOTS)await g3.screenshot({path:process.env.SHOTS+'/1-signin.png'});await click3('[data-a=how]');await has3('Step 1 of 4');await has3('next to the web address');assert(!(await txt3()).includes('top right'));await has3('for Chrome on iPhone');await click3('[data-a=how-browser]');await has3('for Safari on iPhone');await has3('at the bottom right, then Share');await click3('[data-a=how-browser]');await has3('for Chrome on iPhone');assert(!(await txt3()).includes('Open the app page'));if(process.env.SHOTS)await g3.screenshot({path:process.env.SHOTS+'/2-step1.png'});
for(const [n,s] of [[2,'tap Add to Home Screen'],[3,'Tap Add at the top right'],[4,'sign in there']]){await click3('#how-signin .btn');await has3('Step '+n+' of 4');await has3(s);if(process.env.SHOTS)await g3.screenshot({path:process.env.SHOTS+'/'+(n+1)+'-step'+n+'.png'});}
await click3('#how-signin .text');await has3('Step 3 of 4');await click3('#how-signin .btn');await click3('#how-signin .btn');await g3.waitForFunction(()=>!document.querySelector('church-reading-plan').shadowRoot.querySelector('.mock'));
await (await sel3('#email')).type('lead@x.org');await click3('form[data-f=email] .btn');await sel3('#code');
await g3.reload();await has3('We sent a code to lead@x.org');assert(!(await txt3()).includes('home screen first'));await (await sel3('#code')).type('123456');await click3('form .btn');
await has3('Put it on your phone');if(process.env.SHOTS)await g3.screenshot({path:process.env.SHOTS+'/6-today.png'});await click3('[data-a=app-card][data-v=hide]');await g3.waitForFunction(()=>!document.querySelector('church-reading-plan').shadowRoot.getElementById('how-today'));
await g3.reload();await has3('John 3');assert(!(await txt3()).includes('Put it on your phone'));
await click3('[data-v=me]');await has3('Keep it one tap away');await click3('#how-me .btn');await has3('Step 1 of 4');
await g3.reload();await has3('John 3');assert(!(await txt3()).includes('We sent a code'));   // signed in, so the code screen is gone for good
assert.deepEqual(errs,[]);
console.log('LIVE passed');
}finally{await b.close();srv.close()}
