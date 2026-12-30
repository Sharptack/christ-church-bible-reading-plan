-- The church's private report: who is reading and what they have read.
-- An add-on, run after setup.sql. Open it in Supabase as the notebook "Reading plan report",
-- or under Table Editor with the schema set to "report".
-- It lives in its own schema, which the website's key cannot reach, so nobody signed in to the app can see it.
-- Run this file again to change it: it replaces what it made.

create schema if not exists report;
revoke all on schema report from public, anon, authenticated;

-- Today, at the church. The app uses each person's own clock, so near midnight this can be a day apart.
create or replace function report.today() returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'America/Chicago')::date $$;

-- The book a passage is in, as the app counts finished books: "1 Samuel 31" is 1 Samuel, "Psalm 23" is Psalms.
create or replace function report.book_of(p text) returns text language sql immutable set search_path = '' as $$
  select case b when 'Psalm' then 'Psalms' else b end
    from (select trim(regexp_replace(trim(p), '\s*\d+[^A-Za-z]*$', '')) b) x
$$;

-- Every reading each person signed up for, all year, and whether they checked it off.
-- Someone on a plan of their own has one reading a day, from own_days, checked off as track 'own'.
create or replace view report.readings as
  select m.id member_id, d.day, t.track,
         case t.track when 'ot' then d.ot when 'ps' then d.ps else d.nt end passage,
         g.done_at, g.done_at is not null done
    from public.members m
    cross join lateral unnest(m.tracks) t(track)
    join public.plan_days d on case t.track when 'ot' then d.ot when 'ps' then d.ps else d.nt end <> ''
    left join public.progress g on g.member_id = m.id and g.day = d.day and g.track = t.track
   where m.plan = 'church'
  union all
  select o.member_id, o.day, 'own', o.reading, g.done_at, g.done_at is not null
    from public.own_days o join public.members m on m.id = o.member_id and m.plan = 'own'
    left join public.progress g on g.member_id = o.member_id and g.day = o.day and g.track = 'own';

-- Which books each person has finished: every passage of it in their readings is checked off.
create or replace view report.finished as
  select r.member_id, report.book_of(s) book
    from report.readings r cross join lateral unnest(string_to_array(r.passage, ';')) s
   where trim(s) <> ''
   group by 1, 2 having bool_and(r.done);

create or replace view report.track_names (track, name, sort) as
  values ('ot', 'Old Testament', 1), ('ps', 'Psalms and Proverbs', 2), ('nt', 'New Testament', 3), ('own', 'Their own plan', 4);

-- Who may open the report page. Add someone with the page's Share box, or here.
create table if not exists report.viewers (
  email    text primary key check (email = lower(trim(email)) and email like '%_@_%'),
  added_by text,
  added_at timestamptz not null default now()
);

-- One row per person.
create or replace view report.readers as
  with r as (
    select member_id,
           count(*) filter (where done) done,
           count(*) filter (where day <= report.today()) so_far,
           count(*) filter (where done and day <= report.today()) done_so_far,
           count(*) filter (where not done and day < report.today()) behind,
           max(done_at) last_done,
           max(day) filter (where done) up_to
      from report.readings group by member_id)
  select m.name "Name", u.email::text "Email",
         case when m.plan = 'own' then 'Their own plan' when cardinality(m.tracks) = 3 then 'The Whole Bible'
              else (select string_agg(n.name, ' plus ' order by n.sort) from report.track_names n where n.track = any (m.tracks)) end "Reading",
         to_char(m.joined_at at time zone 'America/Chicago', 'Mon FMDD') "Joined",
         coalesce(r.done, 0) "Checked off",
         coalesce(r.so_far, 0) "Due so far",
         case when r.so_far > 0 then round(100.0 * r.done_so_far / r.so_far) || '%' end "Caught up",
         coalesce(r.behind, 0) "Behind",
         (select count(*) from report.finished f where f.member_id = m.id) "Books finished",
         coalesce(to_char(r.last_done at time zone 'America/Chicago', 'Mon FMDD'), 'Not yet') "Last checked off",
         to_char(r.up_to, 'Mon FMDD') "Read up to"
    from public.members m
    join auth.users u on u.id = m.id
    left join r on r.member_id = m.id
   order by r.last_done desc nulls last, m.name;

-- What each person has read, one row per reading they chose.
create or replace view report.progress as
  with r as (
    select member_id, track,
           count(*) filter (where done) done,
           count(*) filter (where day <= report.today()) so_far,
           count(*) filter (where not done and day < report.today()) behind,
           (array_agg(passage || ' (' || to_char(day, 'Mon FMDD') || ')' order by day desc) filter (where done))[1] last_read,
           (array_agg(passage || ' (' || to_char(day, 'Mon FMDD') || ')' order by day) filter (where not done))[1] next_up
      from report.readings group by member_id, track)
  select m.name "Name", n.name "Reading", r.done "Checked off", r.so_far "Due so far", r.behind "Behind",
         coalesce(r.last_read, 'Not yet') "Latest checked off", coalesce(r.next_up, 'Finished') "First not checked off"
    from r join public.members m on m.id = r.member_id join report.track_names n on n.track = r.track
   order by m.name, n.sort;

-- The last 60 days: how many readings were checked off, and by how many people.
create or replace view report.daily as
  select d::date "Day",
         count(g.member_id) "Readings checked off",
         count(distinct g.member_id) "People reading"
    from generate_series(report.today() - 59, report.today(), interval '1 day') d
    left join public.progress g on (g.done_at at time zone 'America/Chicago')::date = d::date
   group by d order by d;

-- Each book the church's plan has started: how many people are reading it there, and how many have finished it.
create or replace view report.books as
  with b as (
    select r.member_id, report.book_of(s) book, min(r.day) starts, bool_and(r.done) finished
      from report.readings r cross join lateral unnest(string_to_array(r.passage, ';')) s
     where trim(s) <> '' and r.track <> 'own' group by 1, 2)
  select book "Book", to_char(min(starts), 'Mon FMDD') "Starts", count(*) "Reading it", count(*) filter (where finished) "Finished"
    from b group by book having min(starts) <= report.today()
   order by min(starts), book;

-- People who got a sign-in code but never finished joining. They are not on the Planning Center list.
create or replace view report.not_joined as
  select u.email::text "Email", to_char(u.created_at at time zone 'America/Chicago', 'Mon FMDD') "First signed in"
    from auth.users u where not exists (select 1 from public.members m where m.id = u.id)
     and not exists (select 1 from report.viewers v where v.email = lower(u.email))   -- someone shown the report, not a reader
   order by u.created_at desc;

-- The church at a glance.
create or replace view report.summary ("Total", "Count") as
  with m as (select * from public.members where plan = 'church'),
       g as (select * from report.readings where done),
       r as (select * from report.readers)
  select * from (values
    ('Readers', (select count(*) from public.members)::text),
    ('Signed in but never gave a name', (select count(*) from report.not_joined)::text),
    ('Reading the Whole Bible', (select count(*) from m where cardinality(tracks) = 3)::text),
    ('Reading the Old Testament', (select count(*) from m where 'ot' = any (tracks))::text),
    ('Reading Psalms and Proverbs', (select count(*) from m where 'ps' = any (tracks))::text),
    ('Reading the New Testament', (select count(*) from m where 'nt' = any (tracks))::text),
    ('Following a plan of their own', (select count(*) from public.members where plan = 'own')::text),
    ('Checked something off in the last 7 days', (select count(distinct member_id) from g where done_at > now() - interval '7 days')::text),
    ('All caught up', (select count(*) from r where "Due so far" > 0 and "Behind" = 0)::text),
    ('Readings checked off this year', (select count(*) from g)::text),
    ('Readings checked off in the last 7 days', (select count(*) from g where done_at > now() - interval '7 days')::text),
    ('Books finished, all readers together', (select count(*) from report.finished)::text),
    ('Average caught up', coalesce((select round(avg(replace("Caught up", '%', '')::numeric)) || '%' from r where "Caught up" is not null), 'The plan starts Jan 1'))
  ) v;

-- The report page (report.html) reaches the report only through these, and only for someone on report.viewers.
create or replace function report.is_viewer() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u join report.viewers v on v.email = lower(u.email)
                  where u.id = auth.uid() and u.email_confirmed_at is not null)
$$;

create or replace function public.reading_report() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not report.is_viewer() then raise exception 'This report has not been shared with you.'; end if;
  return jsonb_build_object(
    'summary',    (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from report.summary x),
    'readers',    (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from report.readers x),
    'progress',   (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from report.progress x),
    'daily',      (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from report.daily x),
    'books',      (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from report.books x),
    'not_joined', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from report.not_joined x),
    'viewers',    (select coalesce(jsonb_agg(v.email order by v.added_at), '[]') from report.viewers v),
    'today',      report.today());
end $$;

-- Share the report with someone, by email. They sign in on the report page with that address.
create or replace function public.report_share(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not report.is_viewer() then raise exception 'This report has not been shared with you.'; end if;
  if lower(trim(coalesce(p_email, ''))) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That doesn''t look like an email address.'; end if;
  insert into report.viewers (email, added_by)
    values (lower(trim(p_email)), (select lower(email) from auth.users where id = auth.uid())) on conflict do nothing;
end $$;

-- Stop sharing it. Nobody can take themselves off, so the report is never left with no one to see it.
create or replace function public.report_unshare(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not report.is_viewer() then raise exception 'This report has not been shared with you.'; end if;
  if lower(trim(p_email)) = (select lower(email) from auth.users where id = auth.uid()) then raise exception 'You can''t take yourself off.'; end if;
  delete from report.viewers where email = lower(trim(p_email));
end $$;

revoke execute on function public.reading_report(), public.report_share(text), public.report_unshare(text) from public, anon;
grant execute on function public.reading_report(), public.report_share(text), public.report_unshare(text) to authenticated;

revoke all on all tables in schema report from public, anon, authenticated;
-- Whoever reads a view runs its functions, so the notebook's read-only role needs them. They hold no data,
-- and without the schema nobody else can reach them.
grant execute on all functions in schema report to public;
