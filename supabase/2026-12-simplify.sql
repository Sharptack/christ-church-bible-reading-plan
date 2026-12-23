-- One-time change for the live project, which was made with the first setup.sql (December 2026).
-- Takes out posts, the helps uploads, leaders, and the weekly email, and keeps the welcome letter.
-- Afterwards the database matches setup.sql. tests/sql.mjs checks that.

drop policy "members open helps" on storage.objects;
drop policy "leaders upload helps" on storage.objects;
drop policy "leaders delete helps" on storage.objects;
drop table public.amens, public.comments, public.posts, public.helps, public.weekly_notes, public.email_log;
drop function public.become_leader(text), public.replace_plan(jsonb), public.weekly_recipients(date), public.unsubscribe(uuid),
  public.join_church(text, boolean, text[], boolean, text);
drop policy "read intros" on public.intros;
drop policy "write intros" on public.intros;
drop policy "members see names" on public.members;
drop function public.is_leader();

alter table public.members drop column share, drop column role, drop column weekly, drop column stop_token;
alter table public.settings drop column leader_code, drop column cron_key;
alter table public.settings rename column join_code to invite_code;
delete from public.intros where book <> 'Welcome';
update public.intros set reviewed = true where book = 'Welcome';
alter table public.intros drop column clip_url;
revoke insert, update on public.intros from authenticated;

create function public.join_church(p_name text, p_tracks text[], p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then raise exception 'Please sign in first.'; end if;
  if not exists (select 1 from public.settings where lower(invite_code) = lower(trim(coalesce(p_code, '')))) then
    raise exception 'That invite code is not right. Check the link or email the church sent you.'; end if;
  insert into public.members (id, name, tracks) values (auth.uid(), trim(p_name), p_tracks) on conflict (id) do nothing;
end $$;

create or replace function public.church_progress() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member() and coalesce(auth.role(), '') <> 'service_role' then raise exception 'Members only.'; end if;
  return (with marks as (       -- only marks that belong to the current plan and to what the person is reading
      select g.member_id, g.day, g.track from public.progress g join public.members m on m.id = g.member_id join public.plan_days d on d.day = g.day
       where g.track = any (m.tracks) and case g.track when 'ot' then d.ot when 'ps' then d.ps else d.nt end <> '')
    select jsonb_build_object(
      'members', (select count(*) from public.members),
      'readers', (select jsonb_build_object('ot', count(*) filter (where 'ot' = any (tracks)), 'ps', count(*) filter (where 'ps' = any (tracks)), 'nt', count(*) filter (where 'nt' = any (tracks))) from public.members),
      'perDay', coalesce((select jsonb_object_agg(x.day, x.c) from (select y.day, jsonb_object_agg(y.track, y.n) c from (select day, track, count(*) n from marks group by day, track) y group by y.day) x), '{}')));
end $$;

create policy "see myself"  on public.members for select to authenticated using (id = (select auth.uid()));
create policy "read intros" on public.intros  for select to authenticated using (reviewed and (select public.is_member()));
revoke execute on function public.join_church(text, text[], text), public.church_progress() from public, anon, authenticated;
grant execute on function public.join_church(text, text[], text), public.church_progress() to authenticated;
