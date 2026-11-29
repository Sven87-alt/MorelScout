begin;

-- Remove the legacy projection that could disclose exact coordinates and dates.
drop function if exists public.public_findings(numeric,numeric,numeric,numeric);
drop policy if exists operator_reads_public on public.findings;
drop policy if exists evidence_read on storage.objects;
create policy evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'finding-evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);

create table public.community_species (
  code text primary key,
  german_name text not null,
  scientific_name text not null
);
insert into public.community_species values
  ('yellow','Speisemorchel-Gruppe','Morchella esculenta agg.'),
  ('black','Spitzmorchel-Gruppe','Morchella sect. Distantes'),
  ('halfFree','Käppchenmorchel','Morchella semilibera');

create table public.community_reports (
  owner_id uuid not null references auth.users(id) on delete cascade,
  entry_ref uuid not null,
  species_code text not null references public.community_species(code),
  cell_lat integer not null check (cell_lat between -900 and 899),
  cell_lon integer not null check (cell_lon between -1800 and 1799),
  primary key (owner_id, entry_ref)
);
create index community_reports_cells on public.community_reports (cell_lat, cell_lon, species_code);
alter table public.community_species enable row level security;
alter table public.community_reports enable row level security;
revoke all on public.community_species, public.community_reports from public, anon, authenticated;

create function public.community_feed(min_lat integer, min_lon integer, max_lat integer, max_lon integer)
returns table (species_code text, german_name text, scientific_name text, region text, cell_lat integer, cell_lon integer)
language sql stable security definer set search_path = '' as $$
  select distinct s.code, s.german_name, s.scientific_name,
    pg_catalog.format('%s°, %s°', ((r.cell_lat::numeric + .5) / 10)::numeric(6,2), ((r.cell_lon::numeric + .5) / 10)::numeric(6,2)),
    r.cell_lat,r.cell_lon
  from public.community_reports r
  join public.community_species s on s.code = r.species_code
  where r.cell_lat between min_lat and max_lat
    and (case when min_lon <= max_lon then r.cell_lon between min_lon and max_lon
      else r.cell_lon >= min_lon or r.cell_lon <= max_lon end)
  order by r.cell_lat,r.cell_lon,s.code
  limit 200;
$$;

create function public.publish_community_report(report_ref uuid, species_id text, grid_lat integer, grid_lon integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  reporter uuid := auth.uid();
begin
  if reporter is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  -- Serialize releases by one user so concurrent calls cannot circumvent the cap.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(reporter::text,0));
  if (select count(*) from public.community_reports where owner_id = reporter) >= 200
     and not exists (select 1 from public.community_reports where owner_id = reporter and entry_ref = report_ref) then
    raise exception 'Report limit reached';
  end if;
  insert into public.community_reports values (reporter,report_ref,species_id,grid_lat,grid_lon)
  on conflict (owner_id, entry_ref) do update
  set species_code = excluded.species_code, cell_lat = excluded.cell_lat, cell_lon = excluded.cell_lon;
end;
$$;

create function public.withdraw_community_report(report_ref uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.community_reports where owner_id = auth.uid() and entry_ref = report_ref;
$$;

create function public.my_community_reports()
returns table (entry_ref uuid, german_name text, scientific_name text, region text)
language sql stable security definer set search_path = '' as $$
  select r.entry_ref,s.german_name,s.scientific_name,
    pg_catalog.format('%s°, %s°', ((r.cell_lat::numeric + .5) / 10)::numeric(6,2), ((r.cell_lon::numeric + .5) / 10)::numeric(6,2))
  from public.community_reports r join public.community_species s on s.code = r.species_code
  where r.owner_id = auth.uid()
  order by r.entry_ref;
$$;

revoke all on function public.community_feed(integer,integer,integer,integer),
  public.publish_community_report(uuid,text,integer,integer), public.withdraw_community_report(uuid),
  public.my_community_reports() from public, anon, authenticated;
grant execute on function public.community_feed(integer,integer,integer,integer) to anon, authenticated;
grant execute on function public.publish_community_report(uuid,text,integer,integer),
  public.withdraw_community_report(uuid), public.my_community_reports() to authenticated;

commit;
