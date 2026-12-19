-- Church reading plan: database setup for Supabase.
-- Change the two values marked CHANGE ME, then run the whole file once on a new project.

create table public.settings (
  id int primary key default 1 check (id = 1),
  join_code text not null,                              -- everyone needs this once, to join
  leader_code text not null,                            -- unlocks the leader tools; share it with care
  cron_key uuid not null default gen_random_uuid()      -- lets the weekly schedule call the email function
);
insert into public.settings (join_code, leader_code) values ('CHANGE ME', 'CHANGE ME TOO');

create table public.members (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  share boolean not null default true,
  role text not null default 'member' check (role in ('member', 'leader')),
  tracks text[] not null default '{ot,ps,nt}' check (tracks <@ '{ot,ps,nt}' and cardinality(tracks) between 1 and 3),
  weekly boolean not null default true,                 -- wants the weekly email
  stop_token uuid not null unique default gen_random_uuid(),
  joined_at timestamptz not null default now()
);
create table public.plan_days (
  day date primary key,
  ot text not null default '' check (length(ot) <= 200),
  ps text not null default '' check (length(ps) <= 200),
  nt text not null default '' check (length(nt) <= 200),
  note text not null default '' check (length(note) <= 500),
  check (ot || ps || nt <> '')
);
create table public.intros (                            -- one per book, plus 'Welcome'
  book text primary key check (length(book) between 1 and 60),
  body text not null check (length(body) <= 8000),
  clip_url text not null default '' check (clip_url = '' or clip_url ~* '^https?://'),
  reviewed boolean not null default false               -- readers only see it once this is true
);
create table public.weekly_notes (
  week date primary key check (extract(isodow from week) = 1),
  message text not null default '' check (length(message) <= 4000),
  question text not null default '' check (length(question) <= 400),
  clip_url text not null default '' check (clip_url = '' or clip_url ~* '^https?://')
);
create table public.email_log (                         -- so nobody gets the same week twice
  week date not null,
  member_id uuid not null references public.members on delete cascade,
  primary key (week, member_id)
);
create table public.progress (
  member_id uuid not null default auth.uid() references public.members on delete cascade,
  day date not null,
  track text not null check (track in ('ot', 'ps', 'nt')),
  done_at timestamptz not null default now(),
  primary key (member_id, day, track)
);
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default auth.uid() references public.members on delete cascade,
  kind text not null check (kind in ('reflection', 'question', 'prayer')),
  day date,
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  member_id uuid not null default auth.uid() references public.members on delete cascade,
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create table public.amens (
  post_id uuid not null references public.posts on delete cascade,
  member_id uuid not null default auth.uid() references public.members on delete cascade,
  primary key (post_id, member_id)
);
create table public.helps (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 120),
  note text not null default '',
  url text check (url ~* '^https?://'),
  file_path text,
  created_at timestamptz not null default now()
);
create index on public.progress (day);
create index on public.posts (created_at desc);
create index on public.comments (post_id);

-- Who is asking?
create function public.is_member() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.members where id = (select auth.uid())) $$;
create function public.is_leader() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.members where id = (select auth.uid()) and role = 'leader') $$;

-- Joining is the only way to become a member, and it checks the church code. The leader code works too.
create function public.join_church(p_name text, p_share boolean, p_tracks text[], p_weekly boolean, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.settings; given text := lower(trim(coalesce(p_code, '')));
begin
  select * into s from public.settings where id = 1;
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then raise exception 'Please sign in first.'; end if;
  if given not in (lower(s.join_code), lower(s.leader_code)) then raise exception 'That church code is not right. Ask your church for the current one.'; end if;
  insert into public.members (id, name, share, tracks, weekly, role)
  values (auth.uid(), trim(p_name), p_share, p_tracks, p_weekly, case when given = lower(s.leader_code) then 'leader' else 'member' end)
  on conflict (id) do nothing;
end $$;
create function public.become_leader(p_code text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.members set role = 'leader' where id = auth.uid()
    and exists (select 1 from public.settings where lower(leader_code) = lower(trim(p_code)));
  return found;
end $$;

-- Totals count everyone; names appear only for people who chose to share.
create function public.church_progress() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member() and coalesce(auth.role(), '') <> 'service_role' then raise exception 'Members only.'; end if;
  return (with marks as (       -- only marks that belong to the current plan and to what the person is reading
      select g.member_id, g.day, g.track from public.progress g join public.members m on m.id = g.member_id join public.plan_days d on d.day = g.day
       where g.track = any (m.tracks) and case g.track when 'ot' then d.ot when 'ps' then d.ps else d.nt end <> '')
    select jsonb_build_object(
      'members', (select count(*) from public.members),
      'readers', (select jsonb_build_object('ot', count(*) filter (where 'ot' = any (tracks)), 'ps', count(*) filter (where 'ps' = any (tracks)), 'nt', count(*) filter (where 'nt' = any (tracks))) from public.members),
      'perDay', coalesce((select jsonb_object_agg(x.day, x.c) from (select y.day, jsonb_object_agg(y.track, y.n) c from (select day, track, count(*) n from marks group by day, track) y group by y.day) x), '{}'),
      'people', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'tracks', x.tracks, 'done', x.n, 'last', coalesce(x.last::text, ''))) from
        (select m.id, m.name, m.tracks, count(k.day) n, max(k.day) last from public.members m left join marks k on k.member_id = m.id where m.share group by m.id) x), '[]')));
end $$;

-- Swap in a new plan in one step: either all of it arrives or none of it does.
create function public.replace_plan(p_days jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_leader() then raise exception 'Only leaders can change the plan.'; end if;
  if jsonb_array_length(p_days) = 0 then raise exception 'That plan is empty.'; end if;
  delete from public.plan_days where true;
  insert into public.plan_days (day, ot, ps, nt, note)
  select (r->>'day')::date, coalesce(r->>'ot', ''), coalesce(r->>'ps', ''), coalesce(r->>'nt', ''), coalesce(r->>'note', '') from jsonb_array_elements(p_days) r;
end $$;

-- The weekly email: who still needs this week's, and how to stop it. Only the email function may ask.
create function public.weekly_recipients(p_week date) returns table (id uuid, email text, tracks text[], stop_token uuid)
language sql stable security definer set search_path = '' as $$
  select m.id, u.email::text, m.tracks, m.stop_token from public.members m join auth.users u on u.id = m.id
   where m.weekly and u.email is not null and not exists (select 1 from public.email_log l where l.week = p_week and l.member_id = m.id) order by m.id
$$;
create function public.unsubscribe(p_token uuid) returns void language sql security definer set search_path = '' as
$$ update public.members set weekly = false where stop_token = p_token $$;

-- Row level security: nothing is readable without being a member.
alter table public.settings  enable row level security;
alter table public.members   enable row level security;
alter table public.plan_days enable row level security;
alter table public.progress  enable row level security;
alter table public.posts     enable row level security;
alter table public.comments  enable row level security;
alter table public.amens     enable row level security;
alter table public.helps     enable row level security;
alter table public.intros    enable row level security;
alter table public.weekly_notes enable row level security;
alter table public.email_log enable row level security;

create policy "members see names"    on public.members   for select to authenticated using ((select public.is_member()));
create policy "edit myself"          on public.members   for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "members see the plan" on public.plan_days for select to authenticated using ((select public.is_member()));
create policy "read intros"  on public.intros for select to authenticated using ((reviewed and (select public.is_member())) or (select public.is_leader()));
create policy "write intros" on public.intros for all to authenticated using ((select public.is_leader())) with check ((select public.is_leader()));
create policy "read notes"   on public.weekly_notes for select to authenticated using ((select public.is_member()));
create policy "write notes"  on public.weekly_notes for all to authenticated using ((select public.is_leader())) with check ((select public.is_leader()));
create policy "my own check marks"   on public.progress  for all    to authenticated
  using (member_id = (select auth.uid())) with check (member_id = (select auth.uid()) and (select public.is_member()));

create policy "read posts"    on public.posts for select to authenticated using ((select public.is_member()));
create policy "write posts"   on public.posts for insert to authenticated with check (member_id = (select auth.uid()) and (select public.is_member()));
create policy "delete posts"  on public.posts for delete to authenticated using (member_id = (select auth.uid()) or (select public.is_leader()));
create policy "read comments"   on public.comments for select to authenticated using ((select public.is_member()));
create policy "write comments"  on public.comments for insert to authenticated with check (member_id = (select auth.uid()) and (select public.is_member()));
create policy "delete comments" on public.comments for delete to authenticated using (member_id = (select auth.uid()) or (select public.is_leader()));
create policy "read amens"   on public.amens for select to authenticated using ((select public.is_member()));
create policy "give amens"   on public.amens for insert to authenticated with check (member_id = (select auth.uid()) and (select public.is_member()));
create policy "take back amens" on public.amens for delete to authenticated using (member_id = (select auth.uid()));
create policy "read helps"   on public.helps for select to authenticated using ((select public.is_member()));
create policy "add helps"    on public.helps for insert to authenticated with check ((select public.is_leader()));
create policy "delete helps" on public.helps for delete to authenticated using ((select public.is_leader()));

-- Only signed-in people reach any of this, and only in these ways.
revoke all on all tables in schema public from anon, authenticated;
grant select (id, name, share, role, tracks, weekly) on public.members to authenticated;
grant update (name, share, tracks, weekly) on public.members to authenticated;
grant select on public.plan_days, public.helps, public.posts, public.comments, public.amens, public.intros, public.weekly_notes to authenticated;
grant insert, update on public.intros, public.weekly_notes to authenticated;
grant select, insert, update, delete on public.progress to authenticated;
grant insert, delete on public.posts, public.comments, public.amens, public.helps to authenticated;
grant select on public.settings, public.members, public.plan_days, public.intros, public.weekly_notes, public.email_log to service_role;
grant insert on public.email_log to service_role;
revoke execute on function public.is_member(), public.is_leader(), public.join_church(text, boolean, text[], boolean, text), public.become_leader(text),
  public.church_progress(), public.replace_plan(jsonb), public.weekly_recipients(date), public.unsubscribe(uuid) from public, anon, authenticated;
grant execute on function public.is_member(), public.is_leader(), public.join_church(text, boolean, text[], boolean, text), public.become_leader(text),
  public.church_progress(), public.replace_plan(jsonb) to authenticated;
grant execute on function public.church_progress(), public.weekly_recipients(date) to service_role;
grant execute on function public.unsubscribe(uuid) to anon, authenticated;

-- Uploaded handouts: private files, opened through short-lived links.
insert into storage.buckets (id, name, public, file_size_limit) values ('helps', 'helps', false, 26214400);
create policy "members open helps"   on storage.objects for select to authenticated using (bucket_id = 'helps' and (select public.is_member()));
create policy "leaders upload helps" on storage.objects for insert to authenticated with check (bucket_id = 'helps' and (select public.is_leader()));
create policy "leaders delete helps" on storage.objects for delete to authenticated using (bucket_id = 'helps' and (select public.is_leader()));
