// The database rules, checked in an in-memory Postgres.   npm install && node tests/sql.mjs
import {PGlite} from '@electric-sql/pglite'; import fs from 'fs'; import assert from 'assert'; import {execSync} from 'child_process';
const file=f=>fs.readFileSync(new URL('../supabase/'+f,import.meta.url),'utf8');
const fresh=async()=>{const db=new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create schema storage;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('app.role',true),'') $$; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint); create table storage.objects(id uuid,bucket_id text); alter table storage.objects enable row level security;
grant usage on schema auth,storage,public to anon,authenticated,service_role; alter default privileges in schema public grant all on tables to anon,authenticated;`);return db};
const db=await fresh();await db.exec(file('setup.sql'));
const U={lead:'00000000-0000-0000-0000-000000000001',ann:'00000000-0000-0000-0000-000000000002',out:'00000000-0000-0000-0000-000000000003'};
for(const[k,v]of Object.entries(U))await db.query('insert into auth.users values($1,$2,now())',[v,k+'@x.org']);
const as=async(u,q,p)=>{await db.exec(`reset role; select set_config('app.uid','${U[u]||''}',false); select set_config('app.role','${u==='svc'?'service_role':''}',false); set role ${u==='anon'?'anon':u==='svc'?'service_role':'authenticated'}`);try{return await db.query(q,p)}finally{await db.exec('reset role')}};
let n=0;const no=async(u,q,p)=>{await assert.rejects(as(u,q,p),undefined,u+': '+q);n++};const is=(a,b)=>{assert.deepEqual(a,b);n++};
await no('anon',"select join_church('X','{ot,ps,nt}')");
await as('lead',"select join_church('Lead','{ot,ps,nt}','old code')"); await as('ann',"select join_church('Ann','{ps,nt}')");   // no invite code; an old page's code is ignored
is((await as('ann','select name from members')).rows.map(r=>r.name),['Ann']);                                   // nobody sees anyone else
for(const t of['members','plan_days','progress','intros'])is((await as('out',(t==='members'?'select id,name from ':'select * from ')+t)).rows.length,0);
for(const t of['members','progress','plan_days'])await no('anon','select * from '+t);
await db.exec(`insert into plan_days(day,ot,ps,nt) values('2027-01-04','Genesis 1-3','Psalm 1','Mark 1'),('2027-01-05','','','Mark 2'); insert into intros(book,body,reviewed) values('Welcome','Hello',true),('Mark','draft',false)`);
await no('ann',"insert into plan_days(day,nt) values('2027-01-06','Mark 3')"); await no('ann',"insert into intros(book,body,reviewed) values('John','x',true)");
is((await as('ann','select * from plan_days')).rows.length,2); is((await as('ann','select book from intros')).rows.map(x=>x.book),['Welcome']);
await as('ann',"insert into progress(member_id,day,track) values($1,'2027-01-04','nt') on conflict(member_id,day,track) do nothing",[U.ann]);
await no('ann',"insert into progress(member_id,day,track) values($1,'2027-01-05','nt')",[U.lead]); await no('out',"insert into progress(day,track) values('2027-01-05','nt')");
is((await as('lead','select * from progress')).rows.length,0);
await as('ann',"insert into progress(day,track) values('2027-01-04','ot'),('2027-01-05','ps'),('2030-01-01','nt')");   // not her column, not in the plan, not a plan day: none may count
await no('ann',"insert into progress(day,track) values('2027-01-04','xx')");
const c=(await as('lead','select church_progress() c')).rows[0].c; is(c,{members:2,perDay:{'2027-01-04':{nt:1}},readers:{ot:1,ps:2,nt:2},own:{chapters:0,perDay:{}}});
// A plan of one's own: private, replaced whole, and its days light the church's panes (a weekend day lights the Friday or Monday before it).
await no('ann',"insert into own_days(member_id,day,reading) values($1,'2027-01-04','John 1')",[U.ann]); await no('out',`select save_own_plan('[{"day":"2027-01-04","reading":"John 1"}]')`);
await no('ann',"select save_own_plan('[]')"); await no('ann',`select save_own_plan('[{"day":"2027-01-04","reading":""}]')`);
await as('ann',`select save_own_plan('[{"day":"2027-01-01","reading":"Ruth 1-4","chapters":4}]')`);
await as('ann',`select save_own_plan('[{"day":"2027-01-04","reading":"John 1-2","chapters":2},{"day":"2027-01-09","reading":"John 3"},{"day":"2027-01-20","reading":"John 4"}]')`);   // replaces the first
is((await as('ann','select day::text,reading,chapters from own_days order by day')).rows.map(r=>r.reading),['John 1-2','John 3','John 4']); is((await as('lead','select * from own_days')).rows.length,0);
is((await as('ann','select plan from members')).rows,[{plan:'own'}]);
await as('ann',"insert into progress(day,track) values('2027-01-04','own'),('2027-01-09','own'),('2027-01-06','own')");   // the last is not a day of her plan
is((await as('lead','select church_progress() c')).rows[0].c,{members:2,perDay:{},readers:{ot:1,ps:1,nt:1},own:{chapters:3,perDay:{'2027-01-04':[1,1],'2027-01-05':[1,1]}}});
await as('ann',"update members set plan='church' where id=$1",[U.ann]); await no('ann',"update members set plan='mine' where id=$1",[U.ann]);
is((await as('lead','select church_progress() c')).rows[0].c,c);   // back on the church's plan, her old marks count again and her own don't
await as('ann',"update members set plan='own' where id=$1",[U.ann]); await as('ann',"update members set plan='church' where id=$1",[U.ann]);
await no('out','select church_progress()');
is((await as('ann',"update members set name='Z' where id=$1 returning 1",[U.lead])).rows.length,0);
await as('ann',"update members set name='Anna' where id=$1",[U.ann]); await no('ann',"update members set tracks='{}' where id=$1",[U.ann]); await as('ann',"update members set tracks='{nt}' where id=$1",[U.ann]);
await no('ann',"update members set joined_at=now() where id=$1",[U.ann]);

await db.exec(execSync('node tools/plan-sql.mjs content/one-story-2027.csv',{cwd:new URL('..',import.meta.url)}).toString()); is((await db.query('select count(*)::int n from plan_days')).rows[0].n,261);   // next year's way in
// The live project was made with the first setup.sql. Its one-time change must land on the same database.
const shape=async d=>JSON.stringify((await d.query(`select (select json_agg(x order by x) from (select table_name||'.'||column_name||':'||data_type x from information_schema.columns where table_schema='public') q) cols,
 (select json_agg(x order by x) from (select tablename||'.'||policyname||':'||cmd||':'||coalesce(qual,'')||':'||coalesce(with_check,'') x from pg_policies where schemaname in ('public','storage')) q) pols,
 (select json_agg(x order by x) from (select p.oid::regprocedure::text x from pg_proc p where pronamespace='public'::regnamespace) q) fns,
 (select json_agg(x order by x) from (select table_name||':'||grantee||':'||privilege_type x from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')) q) grants,
 (select json_agg(x order by x) from (select table_name||'.'||column_name||':'||grantee||':'||privilege_type x from information_schema.column_privileges where table_schema='public' and grantee='authenticated') q) colgrants`)).rows[0]);
const old=await fresh();await old.exec(execSync('git show 774090a:supabase/setup.sql',{cwd:new URL('..',import.meta.url)}).toString());
await old.exec(`insert into auth.users values('${U.lead}','a@x.org',now()); insert into members(id,name,role) values('${U.lead}','Lead','leader'); insert into intros(book,body) values('Welcome','Hi'),('Genesis','draft')`);
await old.exec(file('2026-12-simplify.sql'));await old.exec(file('2026-12-no-invite.sql'));await old.exec(file('2026-12-own-plan.sql'));
is(await shape(old),await shape(db)); is((await old.query('select book,reviewed from intros')).rows,[{book:'Welcome',reviewed:true}]);
// The Planning Center add-on: readers wait once, are never handed out twice, and nobody signed in can reach any of it.
await db.exec(`create schema vault; create table vault.decrypted_secrets(name text, decrypted_secret text); insert into vault.decrypted_secrets values('planning_center_key','k1')`);
await db.exec(file('planning-center.sql')); await db.exec(file('planning-center.sql'));   // safe to run again
for(const u of['ann','anon'])for(const q of['select * from planning_center',"select * from planning_center_take()","select planning_center_key_ok('k1')"])await no(u,q);
is((await as('svc',"select planning_center_key_ok('k1') a, planning_center_key_ok('') b, planning_center_key_ok('k2') c")).rows,[{a:true,b:false,c:false}]);
is((await as('svc','select name,email from planning_center_take(10,true) order by name')).rows,[{name:'Anna',email:'ann@x.org'},{name:'Lead',email:'lead@x.org'}]);
const took=(await as('svc','select * from planning_center_take(10)')).rows; is(took.length,2); is((await as('svc','select * from planning_center_take(10)')).rows.length,0);
await as('svc',"select planning_center_done($1,'p1','matched')",[U.ann]); await as('svc',"select planning_center_done($1,null,null,'oops')",[U.lead]);
is((await as('svc','select name from planning_center_take(10)')).rows.map(r=>r.name),['Lead']);   // the failed one goes again; the done one doesn't
is((await db.query('select how,person_id,synced_at is not null done from planning_center where member_id=$1',[U.ann])).rows,[{how:'matched',person_id:'p1',done:true}]);
// The private report: right numbers, the app's book names, and nobody signed in can reach it.
await db.exec(`alter table auth.users add column created_at timestamptz default now()`);
await db.exec(file('report.sql')); await db.exec(file('report.sql'));   // safe to run again
await db.exec(`create or replace function report.today() returns date language sql stable as $$ select date '2027-01-05' $$;
 insert into progress(member_id,day,track) select '${U.ann}',day,'nt' from plan_days where nt like 'Matthew%' on conflict do nothing`);
for(const u of['ann','anon'])for(const v of['readers','summary','not_joined'])await no(u,'select * from report.'+v);
is((await db.query('select "Name","Checked off","Due so far","Behind","Books finished" from report.readers order by 1')).rows,
  [{Name:'Anna','Checked off':28,'Due so far':3,Behind:0,'Books finished':1},{Name:'Lead','Checked off':0,'Due so far':9,Behind:6,'Books finished':0}]);
is((await db.query('select "Book","Finished" from report.books where "Book"=\'Matthew\'')).rows,[{Book:'Matthew',Finished:1}]);
is((await db.query('select "Email" from report.not_joined')).rows,[{Email:'out@x.org'}]);
is((await db.query("select report.book_of('1 Samuel 31') a, report.book_of('Psalm 119:1-24') b, report.book_of('Jude') c")).rows,[{a:'1 Samuel',b:'Psalms',c:'Jude'}]);
// The report page: only people it was shared with get it, and they can share it on.
await db.exec(`insert into report.viewers(email) values('lead@x.org')`);
for(const u of['ann','anon','out'])for(const q of['select reading_report()',"select report_share('ann@x.org')","select report_unshare('lead@x.org')"])await no(u,q);
const rep=(await as('lead','select reading_report() r')).rows[0].r; is([rep.readers.length,rep.viewers,rep.summary[0]],[2,['lead@x.org'],{Total:'Readers',Count:'2'}]);
await as('lead',"select report_share('  Out@X.org ')"); await no('lead',"select report_share('not an email')"); await no('lead',"select report_unshare('lead@x.org')");
is((await as('out','select reading_report() r')).rows[0].r.viewers,['lead@x.org','out@x.org']);   // shared, so now it opens for them
is((await db.query('select "Email" from report.not_joined')).rows,[]);                              // and they're not counted as someone who never joined
await as('out',"select report_unshare('lead@x.org')"); await no('lead','select reading_report()');
// Someone on a plan of their own is counted by their own days and marks, and not in the church's books.
await db.exec(`update members set plan='own' where id='${U.ann}'`);
is((await db.query('select "Reading","Checked off","Due so far","Behind" from report.readers where "Name"=\'Anna\'')).rows,[{Reading:'Their own plan','Checked off':2,'Due so far':1,Behind:0}]);
is((await db.query('select "Reading","Latest checked off" from report.progress where "Name"=\'Anna\'')).rows,[{Reading:'Their own plan','Latest checked off':'John 3 (Jan 9)'}]);
is((await db.query('select "Book","Reading it","Finished" from report.books where "Book"=\'Matthew\'')).rows,[{Book:'Matthew','Reading it':1,Finished:0}]);
is((await db.query(`select "Count" from report.summary where "Total" in ('Following a plan of their own','Reading the New Testament') order by 1`)).rows.map(r=>r.Count),['1','1']);
await db.exec(`update members set plan='church' where id='${U.ann}'`);
console.log('SQL: '+n+' checks passed');
