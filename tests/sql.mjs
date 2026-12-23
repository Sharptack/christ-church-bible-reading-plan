// The database rules, checked in an in-memory Postgres.   npm install && node tests/sql.mjs
import {PGlite} from '@electric-sql/pglite'; import fs from 'fs'; import assert from 'assert'; import {execSync} from 'child_process';
const file=f=>fs.readFileSync(new URL('../supabase/'+f,import.meta.url),'utf8');
const fresh=async()=>{const db=new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create schema storage;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('app.role',true),'') $$; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint); create table storage.objects(id uuid,bucket_id text); alter table storage.objects enable row level security;
grant usage on schema auth,storage,public to anon,authenticated,service_role; alter default privileges in schema public grant all on tables to anon,authenticated;`);return db};
const db=await fresh();await db.exec(file('setup.sql').replace("'CHANGE ME'","'grace'"));
const U={lead:'00000000-0000-0000-0000-000000000001',ann:'00000000-0000-0000-0000-000000000002',out:'00000000-0000-0000-0000-000000000003'};
for(const[k,v]of Object.entries(U))await db.query('insert into auth.users values($1,$2,now())',[v,k+'@x.org']);
const as=async(u,q,p)=>{await db.exec(`reset role; select set_config('app.uid','${U[u]||''}',false); select set_config('app.role','${u==='svc'?'service_role':''}',false); set role ${u==='anon'?'anon':u==='svc'?'service_role':'authenticated'}`);try{return await db.query(q,p)}finally{await db.exec('reset role')}};
let n=0;const no=async(u,q,p)=>{await assert.rejects(as(u,q,p),undefined,u+': '+q);n++};const is=(a,b)=>{assert.deepEqual(a,b);n++};
await assert.rejects(as('out',"select join_church('X','{ot,ps,nt}','wrong')"),/invite code/);n++; await no('anon',"select join_church('X','{ot,ps,nt}','grace')");
await as('lead',"select join_church('Lead','{ot,ps,nt}',' Grace ')"); await as('ann',"select join_church('Ann','{ps,nt}','grace')");
is((await as('ann','select name from members')).rows.map(r=>r.name),['Ann']);                                   // nobody sees anyone else
for(const t of['members','plan_days','progress','intros'])is((await as('out',(t==='members'?'select id,name from ':'select * from ')+t)).rows.length,0);
for(const t of['members','progress','plan_days'])await no('anon','select * from '+t);
await no('ann','select * from settings');
await db.exec(`insert into plan_days(day,ot,ps,nt) values('2027-01-04','Genesis 1-3','Psalm 1','Mark 1'),('2027-01-05','','','Mark 2'); insert into intros(book,body,reviewed) values('Welcome','Hello',true),('Mark','draft',false)`);
await no('ann',"insert into plan_days(day,nt) values('2027-01-06','Mark 3')"); await no('ann',"insert into intros(book,body,reviewed) values('John','x',true)");
is((await as('ann','select * from plan_days')).rows.length,2); is((await as('ann','select book from intros')).rows.map(x=>x.book),['Welcome']);
await as('ann',"insert into progress(member_id,day,track) values($1,'2027-01-04','nt') on conflict(member_id,day,track) do nothing",[U.ann]);
await no('ann',"insert into progress(member_id,day,track) values($1,'2027-01-05','nt')",[U.lead]); await no('out',"insert into progress(day,track) values('2027-01-05','nt')");
is((await as('lead','select * from progress')).rows.length,0);
await as('ann',"insert into progress(day,track) values('2027-01-04','ot'),('2027-01-05','ps'),('2030-01-01','nt')");   // not her column, not in the plan, not a plan day: none may count
await no('ann',"insert into progress(day,track) values('2027-01-04','xx')");
const c=(await as('lead','select church_progress() c')).rows[0].c; is(c,{members:2,perDay:{'2027-01-04':{nt:1}},readers:{ot:1,ps:2,nt:2}});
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
await old.exec(file('2026-12-simplify.sql'));
is(await shape(old),await shape(db)); is((await old.query('select book,reviewed from intros')).rows,[{book:'Welcome',reviewed:true}]); is((await old.query('select invite_code from settings')).rows,[{invite_code:'CHANGE ME'}]);
console.log('SQL: '+n+' checks passed');
