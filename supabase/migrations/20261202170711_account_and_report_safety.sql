-- Keep uploaded files under Storage API control. The Edge Function removes
-- objects before Auth deletion, and this trigger cleans application rows atomically.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

alter table public.forum_topics alter column owner drop not null;

create function private.clean_deleted_account() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Keep replies from other members by replacing the deleted author's topic.
  update public.forum_topics
    set owner=null, title='[Thema gelöscht]', body='[Beitrag gelöscht]',
        region_label='', region_point=null, find=null, photo=null, photo_path=null
    where owner=old.id;
  -- Published ecological data remains useful at its public resolution only.
  update public.community_map_reports
    set owner=gen_random_uuid(), ref=gen_random_uuid(),
        found_on=make_date(extract(year from found_on)::integer, 1, 1),
        notes='', habitat_lat=null, habitat_lon=null
    where owner=old.id;
  if to_regclass('public.findings') is not null then
    update public.findings set reviewed_by=null where reviewed_by=old.id;
  end if;
  return old;
end;
$$;
revoke all on function private.clean_deleted_account() from public, anon, authenticated;
create trigger morelscout_account_cleanup before delete on auth.users
  for each row execute function private.clean_deleted_account();

create function private.has_active_session() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    where s.id::text = auth.jwt()->>'session_id' and s.user_id = auth.uid()
      and (s.not_after is null or s.not_after > now())
  )
$$;
revoke all on function private.has_active_session() from public, anon, authenticated;
grant execute on function private.has_active_session() to authenticated;

create policy morelscout_active_upload on storage.objects as restrictive
for insert to authenticated with check (
  bucket_id not in ('forum-photos','member-avatars','finding-evidence') or (select private.has_active_session())
);
create policy morelscout_active_photo_update on storage.objects as restrictive
for update to authenticated
using (bucket_id not in ('forum-photos','member-avatars','finding-evidence') or (select private.has_active_session()))
with check (bucket_id not in ('forum-photos','member-avatars','finding-evidence') or (select private.has_active_session()));

create policy morelscout_active_topic_insert on public.forum_topics as restrictive
for insert to authenticated with check ((select private.has_active_session()));
create policy morelscout_active_reply_insert on public.forum_replies as restrictive
for insert to authenticated with check ((select private.has_active_session()));

create index community_map_reports_owner_date_idx on public.community_map_reports(owner, found_on);
create index forum_replies_owner_idx on public.forum_replies(owner);
create index forum_topics_owner_idx on public.forum_topics(owner);

-- The trigger also covers direct inserts and serializes the per-account limit.
create table private.community_report_quota (
  owner uuid primary key references auth.users(id) on delete cascade,
  day date not null,
  submissions integer not null check (submissions between 1 and 20)
);
alter table private.community_report_quota enable row level security;

create function private.validate_community_report() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is distinct from new.owner or not private.has_active_session() then
    raise exception 'Active member session required' using errcode = '42501';
  end if;
  if new.found_on < date '1800-01-01' or new.found_on > current_date
    or (new.species='habitat' and cardinality(new.habitat_types)=0)
    or (new.species<>'habitat' and
        (cardinality(new.habitat_types)>0 or cardinality(new.morel_groups)>0 or new.notes<>''))
    or (new.habitat_lat is not null and
        (new.lat<>least(899, floor(new.habitat_lat*10)) or
         new.lon<>least(1799, floor(new.habitat_lon*10)))) then
    raise exception 'Invalid report details' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.owner::text,0));
  if exists (select 1 from public.community_map_reports r where r.owner=new.owner and r.ref=new.ref) then
    return null;
  end if;
  insert into private.community_report_quota as q(owner,day,submissions)
    values (new.owner,current_date,1)
  on conflict (owner) do update
    set day=excluded.day, submissions=case when q.day=excluded.day then q.submissions+1 else 1 end
    where q.day<>excluded.day or q.submissions<20;
  if not found then
    raise exception 'Daily report limit reached' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_community_report() from public, anon, authenticated;
create trigger morelscout_validate_report before insert on public.community_map_reports
  for each row execute function private.validate_community_report();

CREATE OR REPLACE FUNCTION public.publish_habitat_precise(report_ref uuid, latitude numeric, longitude numeric, find_date date, types text[], groups text[], observation text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ begin if cardinality(types) is null or cardinality(types)=0 or latitude is null or longitude is null or latitude not between -90 and 90 or longitude not between -180 and 180 then raise exception 'Invalid habitat'; end if; insert into public.community_map_reports(ref,species,lat,lon,found_on,habitat_types,morel_groups,notes,habitat_lat,habitat_lon) values(report_ref,'habitat',least(899,floor(round(latitude,4)*10)::integer),least(1799,floor(round(longitude,4)*10)::integer),find_date,types,groups,observation,round(latitude,4),round(longitude,4)) on conflict do nothing; end $function$;

-- The versioned moderator function fetches these projections with its server client.
grant select (user_id,username) on public.member_profiles to service_role;
grant select (user_id) on public.forum_moderators to service_role;

-- Retain imported BfN data but stop exposing it until reuse is cleared.
revoke select on public.landscape_regions from anon, authenticated;
revoke execute on function public.landscape_region_at(double precision,double precision) from anon, authenticated;
