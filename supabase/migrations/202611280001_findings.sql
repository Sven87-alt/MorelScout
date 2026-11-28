begin;

create table public.findings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  observed_on date not null check (observed_on <= current_date),
  species text not null check (char_length(trim(species)) between 1 and 150),
  habitat text not null default '',
  companion_plants text not null default '',
  notes text not null default '',
  quantity integer not null default 1 check (quantity >= 0),
  latitude numeric(8,5) not null check (latitude between -90 and 90),
  longitude numeric(8,5) not null check (longitude between -180 and 180),
  visibility text not null default 'private' check (visibility in ('private','approximate','exact')),
  photo_path text check (photo_path is null or split_part(photo_path,'/',1) = owner_id::text),
  review_state text not null default 'pending' check (review_state in ('pending','confirmed','operator_confirmed')),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);

alter table public.findings enable row level security;
revoke all on public.findings from anon, authenticated;
grant select, delete on public.findings to authenticated;
grant insert (observed_on,species,quantity,latitude,longitude,visibility,photo_path,habitat,companion_plants,notes)
  on public.findings to authenticated;
grant update (observed_on,species,quantity,latitude,longitude,visibility,photo_path,habitat,companion_plants,notes)
  on public.findings to authenticated;

create policy owner_reads on public.findings for select to authenticated using (owner_id = (select auth.uid()));
create policy operator_reads_public on public.findings for select to authenticated using (
  visibility <> 'private' and coalesce((select auth.jwt())->'app_metadata'->>'morelscout_role','') = 'operator'
);
create policy owner_inserts on public.findings for insert to authenticated with check (owner_id = (select auth.uid()));
create policy owner_updates on public.findings for update to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy owner_deletes on public.findings for delete to authenticated using (owner_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('finding-evidence', 'finding-evidence', false, 5000000, array['image/jpeg','image/png','image/webp']);

create policy evidence_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'finding-evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'finding-evidence' and (
    (storage.foldername(name))[1] = (select auth.uid())::text or
    coalesce((select auth.jwt())->'app_metadata'->>'morelscout_role','') = 'operator'
  ));

create function public.validate_finding() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.visibility <> 'private' and not exists (
    select 1 from storage.objects where bucket_id = 'finding-evidence' and name = new.photo_path
  ) then
    if coalesce(auth.jwt()->'app_metadata'->>'morelscout_role','') <> 'operator'
       or new.observed_on >= current_date - 30 then
      raise exception 'A photo is required';
    end if;
  end if;
  if tg_op = 'UPDATE' then
    new.review_state := 'pending';
    new.reviewed_at := null;
    new.reviewed_by := null;
  end if;
  return new;
end;
$$;
-- Content changes reset moderation. The restricted moderation RPC only changes review columns.
create trigger validate_finding before insert or update of observed_on,species,quantity,latitude,longitude,visibility,photo_path,habitat,companion_plants,notes
  on public.findings for each row execute function public.validate_finding();

create function public.review_finding(finding_id uuid, as_operator_history boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare finding public.findings;
begin
  if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'morelscout_role','') <> 'operator' then
    raise exception 'Operator role required';
  end if;
  select * into finding from public.findings where id = finding_id for update;
  if not found or finding.visibility = 'private' then raise exception 'Public finding required'; end if;
  if as_operator_history then
    if finding.owner_id <> auth.uid() or finding.observed_on >= current_date - 30 then
      raise exception 'Own historical finding required';
    end if;
  elsif not exists (select 1 from storage.objects where bucket_id = 'finding-evidence' and name = finding.photo_path) then
    raise exception 'Photo required';
  end if;
  update public.findings set review_state = case when as_operator_history then 'operator_confirmed' else 'confirmed' end,
    reviewed_at = now(), reviewed_by = auth.uid() where id = finding_id;
end;
$$;
revoke all on function public.review_finding(uuid,boolean) from public;
grant execute on function public.review_finding(uuid,boolean) to authenticated;

create function public.public_findings(south numeric, west numeric, north numeric, east numeric)
returns table(id uuid, observed_on date, species text, quantity integer, latitude numeric,
  longitude numeric, review_state text, historical boolean)
language sql stable security definer set search_path = '' as $$
  select f.id, f.observed_on, f.species, f.quantity, point.lat, point.lon, f.review_state,
    f.observed_on < current_date - 30
  from public.findings f
  cross join lateral (
    select case when f.visibility = 'approximate' then round(f.latitude,2) else f.latitude end,
      case when f.visibility = 'approximate' then round(f.longitude,2) else f.longitude end
  ) point(lat,lon)
  where f.visibility <> 'private'
    and (f.review_state = 'operator_confirmed' or f.photo_path is not null)
    and point.lat between south and north and point.lon between west and east
  order by f.observed_on desc, f.id limit 200;
$$;
revoke all on function public.public_findings(numeric,numeric,numeric,numeric) from public;
grant execute on function public.public_findings(numeric,numeric,numeric,numeric) to anon, authenticated;

commit;
