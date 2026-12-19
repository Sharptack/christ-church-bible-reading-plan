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
let joined=false,failProgress=false;const done=new Set(),posts=[];
await g.setRequestInterception(true);
g.on('request',q=>{const u=new URL(q.url());if(u.host!=='fake.supabase.co')return q.continue();
 const h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},m=q.method(),send=(o,status=200)=>q.respond({status,headers:h,contentType:'application/json',body:o===undefined?'':JSON.stringify(o)});
 if(m==='OPTIONS')return q.respond({status:200,headers:{...h,'access-control-allow-headers':q.headers()['access-control-request-headers']||'*'}});
 const body=q.postData()?JSON.parse(q.postData()):null;log.push([m,u.pathname+u.search,body]);const k=u.pathname.split('/').pop();
 if(k==='otp')return send({});if(k==='verify')return body.token==='123456'?send({access_token:jwt,refresh_token:'r',token_type:'bearer',expires_in:3600,expires_at:exp,user}):send({code:403,error_code:'otp_expired',msg:'Token has expired or is invalid'},403);
 if(k==='user')return send(user);
 if(k==='join_church'){if(body.p_code!=='grace')return send({message:'bad code'},400);joined=true;return send(undefined,204)}
 if(k==='members')return u.searchParams.get('id')?send(joined?[{id:U,name:'Lead',share:true,role:'leader',tracks:['ot','nt'],weekly:true}]:[]):send([{id:U,name:'Lead'},{id:O,name:'Ann'}]);
 if(k==='plan_days')return send([{day:t,ot:'Genesis 1-3',ps:'Psalm 1',nt:'John 3',note:''}]);
 if(u.pathname.includes('/object/sign/'))return send([{path:'a/guide.pdf',signedURL:'/object/sign/helps/a/guide.pdf?token=z',error:null}]);
 if(k==='helps')return send([{id:'h1',title:'Guide',note:'',url:null,file_path:'a/guide.pdf'}]);
 if(k==='intros')return send([{book:'John',body:'About John text',clip_url:'',reviewed:false}]);if(k==='weekly_notes')return send([]);if(k==='weekly-email')return send({error:'Email is not set up yet.'},503);
 if(k==='church_progress')return send({members:2,readers:{ot:1,ps:1,nt:2},perDay:{[t]:{nt:1}},people:[{id:O,name:'Ann',tracks:['nt'],done:1,last:t},{id:U,name:'Lead',tracks:['ot','nt'],done:done.size,last:''}]});
 if(k==='progress'){if(m==='GET')return send([...done].map(x=>({day:x.split('|')[0],track:x.split('|')[1]})));if(failProgress)return send({message:'down'},500);if(m==='POST')body.forEach(x=>done.add(x.day+'|'+x.track));else done.clear();return send(undefined,m==='POST'?201:204)}
 if(k==='posts'){if(m==='GET')return send(posts);posts.push({id:'p1',member_id:U,...body,created_at:new Date().toISOString(),comments:[],amens:[]});return send(undefined,201)}
 return send({message:'unexpected '+u.pathname},404)});
await g.goto(`http://127.0.0.1:${srv.address().port}/?join=grace`);
const sel=s=>g.waitForSelector('pierce/'+s,{timeout:8000}),click=async s=>(await sel(s)).evaluate(x=>x.click()),txt=()=>g.evaluate(()=>document.querySelector('church-reading-plan').shadowRoot.textContent),has=s=>g.waitForFunction(s=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.app').innerText.includes(s),{timeout:8000},s);
await (await sel('#email')).type('lead@x.org');await click('form .btn');
await (await sel('#code')).type('999999');await click('form .btn');await has('expired or is invalid');
await (await sel('#code')).type('123456');await click('form .btn');
await (await sel('#name')).type('Lead');assert(!(await txt()).includes('Church code'));await click('form .btn');
await has('John 3');await has('Manage');
assert(!(await txt()).includes('Psalm 1'));await click('.mark[data-v$=nt]');await g.waitForFunction(()=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.toast').textContent.includes('finishes John'));assert.equal(done.size,1);
const up=log.find(l=>l[0]==='POST'&&l[1].includes('/progress'));assert(decodeURIComponent(up[1]).includes('on_conflict=member_id,day,track'));assert.deepEqual(up[2],[{member_id:U,day:t,track:'nt'}]);const jc=log.find(l=>l[1].includes('join_church'))[2];assert.deepEqual([jc.p_tracks,jc.p_weekly,jc.p_code],[['ot','ps','nt'],true,'grace']);
await g.reload();await sel('.mark.on');assert(!(await txt()).includes('Your email'));            // still signed in
failProgress=true;await click('.mark.on');await g.waitForFunction(()=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.toast').textContent.includes('did not save'));await sel('.mark.on');
await (await sel('#post-today')).type('hello');await click('form[data-f=post] .btn');await has('hello');
await click('[data-v=manage]');await click('[data-a=test-email]');await g.waitForFunction(()=>document.querySelector('church-reading-plan').shadowRoot.querySelector('.toast').textContent.includes('not set up yet'));
await click('[data-v=helps]');const href=await (await sel('.help a')).evaluate(a=>a.href);assert(href.includes('token=z'),href);
assert(!(await txt()).includes('Pretend today'));assert.deepEqual(errs,[]);
console.log('LIVE passed');
}finally{await b.close();srv.close()}
