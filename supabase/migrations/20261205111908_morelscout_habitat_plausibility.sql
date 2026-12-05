alter table public.community_map_reports
  add column habitat_review_state text not null default 'published'
  check (habitat_review_state in ('published','pending','rejected')),
  add column habitat_review_token uuid unique;
create index community_map_habitat_cells
  on public.community_map_reports (lat, lon) where species='habitat' and habitat_review_state='published';

create function private.classify_habitat_report()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.species <> 'habitat' then
    new.habitat_review_state := 'published';
    return new;
  end if;
  if new.owner is null or (auth.uid() is not null and auth.uid() <> new.owner) then
    raise exception 'Forbidden' using errcode='42501';
  end if;
  if coalesce(cardinality(new.habitat_types),0)=0 or new.found_on is null or new.found_on > current_date then
    raise exception 'Invalid habitat' using errcode='22023';
  end if;
  new.habitat_types := array(select distinct item from unnest(new.habitat_types) item order by item);
  new.morel_groups := array(select distinct item from unnest(new.morel_groups) item order by item);
  new.notes := btrim(coalesce(new.notes,''));
  if new.habitat_lat is not null and
     (new.lat <> least(899,floor(new.habitat_lat*10)) or new.lon <> least(1799,floor(new.habitat_lon*10))) then
    raise exception 'Invalid habitat cell' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.owner::text,0));
  if exists (
    select 1 from public.community_map_reports r where r.owner=new.owner and r.species='habitat'
    and (r.ref=new.ref or (
      r.found_on>=new.found_on-30 and r.found_on<=new.found_on+30
      and r.habitat_review_state<>'rejected' and r.habitat_types @> new.habitat_types and r.habitat_types <@ new.habitat_types
      and ((new.habitat_lat is null and r.habitat_lat is null and r.lat=new.lat and r.lon=new.lon)
       or (abs(new.habitat_lat-r.habitat_lat)<=0.001 and abs(new.habitat_lon-r.habitat_lon)<=0.001))
    ))
  ) then return null; end if;
  new.habitat_review_state := case
    when new.habitat_lat is null
      or not exists (select 1 from public.landscape_region_at(new.habitat_lat::double precision,new.habitat_lon::double precision))
      or ('Sonstiges Habitat'=any(new.habitat_types) and cardinality(new.habitat_types)=1 and new.notes='')
      or ('Unbekannt'=any(new.morel_groups) and cardinality(new.morel_groups)>1)
      or new.notes ~* '(https?://|www\.|[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,})'
    then 'pending' else 'published' end;
  new.habitat_review_token := case when new.habitat_review_state='pending' then gen_random_uuid() end;
  return new;
end $$;
revoke all on function private.classify_habitat_report() from public,anon,authenticated;
create trigger classify_habitat_report before insert on public.community_map_reports
for each row execute function private.classify_habitat_report();

create function public.submit_habitat_report(report_ref uuid, latitude numeric, longitude numeric, find_date date, types text[], groups text[], observation text)
returns text language plpgsql security invoker set search_path='' as $$
declare outcome text;
begin
  if auth.uid() is null then raise exception 'Forbidden' using errcode='42501'; end if;
  if latitude is null or longitude is null or latitude not between -90 and 90 or longitude not between -180 and 180
     or report_ref is null then raise exception 'Invalid habitat' using errcode='22023'; end if;
  insert into public.community_map_reports(ref,species,lat,lon,found_on,habitat_types,morel_groups,notes,habitat_lat,habitat_lon)
  values(report_ref,'habitat',least(899,floor(round(latitude,4)*10)::integer),least(1799,floor(round(longitude,4)*10)::integer),find_date,types,groups,observation,round(latitude,4),round(longitude,4))
  on conflict do nothing returning habitat_review_state into outcome;
  return coalesce(outcome,'duplicate');
end $$;
revoke all on function public.submit_habitat_report(uuid,numeric,numeric,date,text[],text[],text) from public,anon;
grant execute on function public.submit_habitat_report(uuid,numeric,numeric,date,text[],text[],text) to authenticated;

create function public.pending_habitat_reports()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if not exists (select 1 from public.forum_moderators where user_id=auth.uid()) then
    raise exception 'Forbidden' using errcode='42501';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(r)) from (
    select habitat_review_token, lat, lon, found_on, habitat_types, morel_groups, notes, habitat_lat, habitat_lon
    from public.community_map_reports where species='habitat' and habitat_review_state='pending'
    order by found_on, ref limit 100) r),'[]'::jsonb);
end $$;
create function public.review_habitat_report(review_token uuid, approved boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not exists (select 1 from public.forum_moderators where user_id=auth.uid()) then
    raise exception 'Forbidden' using errcode='42501';
  end if;
  update public.community_map_reports set habitat_review_state=case when approved then 'published' else 'rejected' end
  where species='habitat' and habitat_review_state='pending' and habitat_review_token=review_token and approved is not null;
  return found;
end $$;
revoke all on function public.pending_habitat_reports(),public.review_habitat_report(uuid,boolean) from public,anon;
grant execute on function public.pending_habitat_reports(),public.review_habitat_report(uuid,boolean) to authenticated;

CREATE OR REPLACE FUNCTION public.community_habitat_feed(min_lat integer, max_lat integer, min_lon integer, max_lon integer)
 RETURNS TABLE(cell_lat integer, cell_lon integer, habitat_types text[], morel_groups text[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select distinct lat,lon,habitat_types,morel_groups from public.community_map_reports where species='habitat' and habitat_review_state='published' and lat between min_lat and max_lat and (case when min_lon<=max_lon then lon between min_lon and max_lon else lon>=min_lon or lon<=max_lon end) limit 200 $function$
;
CREATE OR REPLACE FUNCTION public.community_habitat_precise_feed(min_lat integer, max_lat integer, min_lon integer, max_lon integer)
 RETURNS TABLE(cell_lat integer, cell_lon integer, habitat_types text[], morel_groups text[], latitude numeric, longitude numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select distinct lat,lon,habitat_types,morel_groups,habitat_lat,habitat_lon from public.community_map_reports where species='habitat' and habitat_review_state='published' and lat between min_lat and max_lat and (case when min_lon<=max_lon then lon between min_lon and max_lon else lon>=min_lon or lon<=max_lon end) limit 200 $function$
;
CREATE OR REPLACE FUNCTION public.public_map_counts() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ select jsonb_build_object('habitats',(select count(*) from (select distinct lat,lon,habitat_types,morel_groups,habitat_lat,habitat_lon from public.community_map_reports where species='habitat' and habitat_review_state='published') h),'finds',(select count(*) from (select distinct lat,lon,species,extract(year from found_on) from public.community_map_reports where species in ('yellow','black','cup','halfFree','thimbleCap','thimbleConica')) f)) $$;
