-- Application schema reconstructed from production catalogs on 2026-12-02.
-- Apply on an empty Supabase project with the historical repository migrations.
-- Existing deployments must reconcile the baseline before registering it as applied.
do $$
begin
  if to_regclass('public.community_map_reports') is not null then
    raise exception 'Existing MorelScout schema: reconcile baseline before applying';
  end if;
end $$;

create schema if not exists gis;
create extension if not exists postgis with schema gis;
grant usage on schema gis to anon, authenticated, service_role;

-- Replace only the obsolete RPC signatures from the repository's older migrations.
drop function if exists public.community_feed(integer,integer,integer,integer);
drop function if exists public.my_community_reports();
drop function if exists public.withdraw_community_report(uuid);


create table public."beta_feedback" (
  "id" uuid default gen_random_uuid() not null,
  "owner" uuid default auth.uid() not null,
  "created_at" timestamp with time zone default now() not null,
  "kind" text not null,
  "area" text not null,
  "message" text not null,
  "version" text not null,
  "browser" text not null,
  "screenshot" text,
  "status" text default 'open'::text not null
);

alter table public."beta_feedback" enable row level security;

create table public."community_map_reports" (
  "owner" uuid default auth.uid() not null,
  "ref" uuid not null,
  "species" text not null,
  "lat" integer not null,
  "lon" integer not null,
  "found_on" date not null,
  "habitat_types" text[] default '{}'::text[] not null,
  "morel_groups" text[] default '{}'::text[] not null,
  "notes" text default ''::text not null,
  "habitat_lat" numeric(7,4),
  "habitat_lon" numeric(7,4)
);

alter table public."community_map_reports" enable row level security;

create table public."forum_flags" (
  "id" uuid default gen_random_uuid() not null,
  "reporter" uuid not null,
  "topic_id" uuid,
  "reply_id" uuid,
  "reason" text not null,
  "created_at" timestamp with time zone default now() not null
);

alter table public."forum_flags" enable row level security;

create table public."forum_likes" (
  "id" bigint not null,
  "user_id" uuid not null,
  "topic_id" uuid,
  "reply_id" uuid
);

alter table public."forum_likes" enable row level security;

create table public."forum_moderators" (
  "user_id" uuid not null
);

alter table public."forum_moderators" enable row level security;

create table public."forum_pins" (
  "topic_id" uuid not null
);

alter table public."forum_pins" enable row level security;

create table public."forum_replies" (
  "id" uuid not null,
  "topic_id" uuid not null,
  "owner" uuid not null,
  "body" text not null,
  "created_at" timestamp with time zone default now() not null,
  "photo" text,
  "photo_path" text
);

alter table public."forum_replies" enable row level security;

create table public."forum_topics" (
  "id" uuid not null,
  "owner" uuid not null,
  "category" smallint not null,
  "title" text not null,
  "body" text not null,
  "region_label" text default ''::text not null,
  "region_point" numeric[],
  "find" jsonb,
  "created_at" timestamp with time zone default now() not null,
  "photo" text,
  "photo_path" text
);

alter table public."forum_topics" enable row level security;

create table public."historical_occurrences" (
  "source" text not null,
  "source_id" text not null,
  "gbif_id" text,
  "dataset" text,
  "scientific_name" text not null,
  "country" text,
  "latitude" double precision not null,
  "longitude" double precision not null,
  "uncertainty_m" double precision,
  "event_date" text,
  "license" text not null,
  "rights_holder" text,
  "citation" text,
  "generalization" text,
  "issues" text,
  "geom" gis.geometry(Point,4326) generated always as (gis.st_setsrid(gis.st_makepoint(longitude, latitude), 4326)) stored
);

alter table public."historical_occurrences" enable row level security;

create table public."landscape_regions" (
  "id" text not null,
  "name" text not null,
  "properties" jsonb default '{}'::jsonb not null,
  "geom" gis.geometry(MultiPolygon,4326) not null
);

alter table public."landscape_regions" enable row level security;

create table public."member_achievement_showcase" (
  "user_id" uuid not null,
  "badges" text[] default '{}'::text[] not null
);

alter table public."member_achievement_showcase" enable row level security;

create table public."member_profiles" (
  "user_id" uuid not null,
  "username" text not null,
  "avatar" text default 'morel'::text not null,
  "created_at" timestamp with time zone default now() not null
);

alter table public."member_profiles" enable row level security;

create table public."region_verified" (
  "cell" text not null,
  "region_id" text not null
);

alter table public."region_verified" enable row level security;

create table public."region_votes" (
  "user_id" uuid not null,
  "cell" text not null,
  "region_id" text not null
);

alter table public."region_votes" enable row level security;

alter table public."beta_feedback" add constraint "beta_feedback_area_check" CHECK ((area = ANY (ARRAY['radar'::text, 'journal'::text, 'forum'::text, 'profile'::text, 'install'::text, 'species'::text, 'other'::text])));

alter table public."beta_feedback" add constraint "beta_feedback_browser_check" CHECK ((char_length(browser) <= 500));

alter table public."beta_feedback" add constraint "beta_feedback_kind_check" CHECK ((kind = ANY (ARRAY['bug'::text, 'idea'::text, 'other'::text])));

alter table public."beta_feedback" add constraint "beta_feedback_message_check" CHECK (((char_length(TRIM(BOTH FROM message)) >= 10) AND (char_length(TRIM(BOTH FROM message)) <= 3000)));

alter table public."beta_feedback" add constraint "beta_feedback_pkey" PRIMARY KEY (id);

alter table public."beta_feedback" add constraint "beta_feedback_screenshot_check" CHECK (((char_length(screenshot) <= 700000) AND (screenshot ~~ 'data:image/jpeg;base64,%'::text)));

alter table public."beta_feedback" add constraint "beta_feedback_status_check" CHECK ((status = ANY (ARRAY['open'::text, 'reviewed'::text, 'resolved'::text])));

alter table public."beta_feedback" add constraint "beta_feedback_version_check" CHECK ((char_length(version) <= 80));

alter table public."community_map_reports" add constraint "community_map_reports_found_on_check" CHECK ((found_on <= CURRENT_DATE));

alter table public."community_map_reports" add constraint "community_map_reports_lat_check" CHECK (((lat >= '-900'::integer) AND (lat <= 899)));

alter table public."community_map_reports" add constraint "community_map_reports_lon_check" CHECK (((lon >= '-1800'::integer) AND (lon <= 1799)));

alter table public."community_map_reports" add constraint "community_map_reports_pkey" PRIMARY KEY (owner, ref);

alter table public."community_map_reports" add constraint "community_map_reports_species_check" CHECK ((species = ANY (ARRAY['yellow'::text, 'black'::text, 'cup'::text, 'halfFree'::text, 'thimbleCap'::text, 'thimbleConica'::text, 'habitat'::text])));

alter table public."community_map_reports" add constraint "habitat_details_valid" CHECK (((habitat_types <@ ARRAY['Streuobstwiese'::text, 'Eschenbestand'::text, 'Auwald'::text, 'Pappelbestand'::text, 'Birkenwald'::text, 'Nadelwald-Wiesen-Übergang'::text, 'Kalkschotterweg'::text, 'Sonstiges Habitat'::text]) AND (morel_groups <@ ARRAY['Speisemorchel-Gruppe'::text, 'Spitzmorchel-Gruppe'::text, 'Käppchenmorchel'::text, 'Unbekannt'::text]) AND (cardinality(habitat_types) <= 8) AND (cardinality(morel_groups) <= 4) AND (length(notes) <= 500)));

alter table public."community_map_reports" add constraint "habitat_position_check" CHECK ((((habitat_lat IS NULL) AND (habitat_lon IS NULL)) OR ((species = 'habitat'::text) AND (habitat_lat IS NOT NULL) AND (habitat_lon IS NOT NULL) AND ((habitat_lat >= ('-90'::integer)::numeric) AND (habitat_lat <= (90)::numeric)) AND ((habitat_lon >= ('-180'::integer)::numeric) AND (habitat_lon <= (180)::numeric)))));

alter table public."forum_flags" add constraint "forum_flags_check" CHECK ((num_nonnulls(topic_id, reply_id) = 1));

alter table public."forum_flags" add constraint "forum_flags_pkey" PRIMARY KEY (id);

alter table public."forum_flags" add constraint "forum_flags_reason_check" CHECK (((char_length(TRIM(BOTH FROM reason)) >= 1) AND (char_length(TRIM(BOTH FROM reason)) <= 500)));

alter table public."forum_likes" add constraint "forum_likes_check" CHECK ((num_nonnulls(topic_id, reply_id) = 1));

alter table public."forum_likes" add constraint "forum_likes_pkey" PRIMARY KEY (id);

alter table public."forum_likes" add constraint "forum_likes_user_id_reply_id_key" UNIQUE (user_id, reply_id);

alter table public."forum_likes" add constraint "forum_likes_user_id_topic_id_key" UNIQUE (user_id, topic_id);

alter table public."forum_moderators" add constraint "forum_moderators_pkey" PRIMARY KEY (user_id);

alter table public."forum_pins" add constraint "forum_pins_pkey" PRIMARY KEY (topic_id);

alter table public."forum_replies" add constraint "forum_replies_body_check" CHECK (((char_length(TRIM(BOTH FROM body)) >= 1) AND (char_length(TRIM(BOTH FROM body)) <= 4000)));

alter table public."forum_replies" add constraint "forum_replies_check" CHECK (((photo_path IS NULL) OR (photo_path = ((((owner)::text || '/'::text) || (id)::text) || '.jpg'::text))));

alter table public."forum_replies" add constraint "forum_replies_photo_check" CHECK (((photo IS NULL) OR ((length(photo) <= 700000) AND (photo ~~ 'data:image/jpeg;base64,%'::text))));

alter table public."forum_replies" add constraint "forum_replies_pkey" PRIMARY KEY (id);

alter table public."forum_topics" add constraint "forum_topics_body_check" CHECK (((char_length(TRIM(BOTH FROM body)) >= 1) AND (char_length(TRIM(BOTH FROM body)) <= 4000)));

alter table public."forum_topics" add constraint "forum_topics_category_check" CHECK ((category = ANY (ARRAY[0, 1, 3, 4])));

alter table public."forum_topics" add constraint "forum_topics_check" CHECK (((photo_path IS NULL) OR (photo_path = ((((owner)::text || '/'::text) || (id)::text) || '.jpg'::text))));

alter table public."forum_topics" add constraint "forum_topics_find_check" CHECK (((find IS NULL) OR (octet_length((find)::text) <= 2000)));

alter table public."forum_topics" add constraint "forum_topics_photo_check" CHECK (((photo IS NULL) OR ((length(photo) <= 700000) AND (photo ~~ 'data:image/jpeg;base64,%'::text))));

alter table public."forum_topics" add constraint "forum_topics_pkey" PRIMARY KEY (id);

alter table public."forum_topics" add constraint "forum_topics_region_label_check" CHECK ((char_length(region_label) <= 100));

alter table public."forum_topics" add constraint "forum_topics_region_point_check" CHECK (((cardinality(region_point) = 2) AND ((region_point[1] >= ('-90'::integer)::numeric) AND (region_point[1] <= (90)::numeric)) AND ((region_point[2] >= ('-180'::integer)::numeric) AND (region_point[2] <= (180)::numeric)) AND (region_point[1] = round(region_point[1], 1)) AND (region_point[2] = round(region_point[2], 1))));

alter table public."forum_topics" add constraint "forum_topics_title_check" CHECK (((char_length(TRIM(BOTH FROM title)) >= 1) AND (char_length(TRIM(BOTH FROM title)) <= 120)));

alter table public."historical_occurrences" add constraint "historical_occurrences_latitude_check" CHECK (((latitude >= ('-90'::integer)::double precision) AND (latitude <= (90)::double precision)));

alter table public."historical_occurrences" add constraint "historical_occurrences_license_check" CHECK ((license = ANY (ARRAY['CC0 1.0'::text, 'CC BY 4.0'::text])));

alter table public."historical_occurrences" add constraint "historical_occurrences_longitude_check" CHECK (((longitude >= ('-180'::integer)::double precision) AND (longitude <= (180)::double precision)));

alter table public."historical_occurrences" add constraint "historical_occurrences_pkey" PRIMARY KEY (source, source_id);

alter table public."historical_occurrences" add constraint "historical_occurrences_uncertainty_m_check" CHECK ((uncertainty_m >= (0)::double precision));

alter table public."landscape_regions" add constraint "landscape_regions_pkey" PRIMARY KEY (id);

alter table public."landscape_regions" add constraint "landscape_valid" CHECK ((gis.st_isvalid(geom) AND (NOT gis.st_isempty(geom))));

alter table public."member_achievement_showcase" add constraint "allowed_badges" CHECK ((badges <@ ARRAY['first'::text, 'tracker'::text, 'habitat'::text, 'expert'::text, 'master'::text, 'veteran'::text, 'legend'::text]));

alter table public."member_achievement_showcase" add constraint "badge_limit" CHECK ((cardinality(badges) <= 3));

alter table public."member_achievement_showcase" add constraint "member_achievement_showcase_pkey" PRIMARY KEY (user_id);

alter table public."member_profiles" add constraint "member_profiles_avatar_check" CHECK ((avatar = ANY (ARRAY['default'::text, 'male'::text, 'female'::text, 'morel'::text, 'photo'::text])));

alter table public."member_profiles" add constraint "member_profiles_pkey" PRIMARY KEY (user_id);

alter table public."member_profiles" add constraint "member_profiles_username_check" CHECK (((char_length(TRIM(BOTH FROM username)) >= 2) AND (char_length(TRIM(BOTH FROM username)) <= 40)));

alter table public."region_verified" add constraint "region_verified_cell_check" CHECK (((length(cell) >= 3) AND (length(cell) <= 30)));

alter table public."region_verified" add constraint "region_verified_pkey" PRIMARY KEY (cell);

alter table public."region_verified" add constraint "region_verified_region_id_check" CHECK (((length(region_id) >= 1) AND (length(region_id) <= 100)));

alter table public."region_votes" add constraint "region_votes_cell_check" CHECK (((length(cell) >= 3) AND (length(cell) <= 30)));

alter table public."region_votes" add constraint "region_votes_pkey" PRIMARY KEY (user_id, cell);

alter table public."region_votes" add constraint "region_votes_region_id_check" CHECK (((length(region_id) >= 1) AND (length(region_id) <= 100)));

alter table public."beta_feedback" add constraint "beta_feedback_owner_fkey" FOREIGN KEY (owner) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public."forum_flags" add constraint "forum_flags_reply_id_fkey" FOREIGN KEY (reply_id) REFERENCES forum_replies(id) ON DELETE CASCADE;

alter table public."forum_flags" add constraint "forum_flags_reporter_fkey" FOREIGN KEY (reporter) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public."forum_flags" add constraint "forum_flags_topic_id_fkey" FOREIGN KEY (topic_id) REFERENCES forum_topics(id) ON DELETE CASCADE;

alter table public."forum_likes" add constraint "forum_likes_reply_id_fkey" FOREIGN KEY (reply_id) REFERENCES forum_replies(id) ON DELETE CASCADE;

alter table public."forum_likes" add constraint "forum_likes_topic_id_fkey" FOREIGN KEY (topic_id) REFERENCES forum_topics(id) ON DELETE CASCADE;

alter table public."forum_likes" add constraint "forum_likes_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public."forum_moderators" add constraint "forum_moderators_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public."forum_pins" add constraint "forum_pins_topic_id_fkey" FOREIGN KEY (topic_id) REFERENCES forum_topics(id) ON DELETE CASCADE;

alter table public."forum_replies" add constraint "forum_replies_owner_fkey" FOREIGN KEY (owner) REFERENCES member_profiles(user_id) ON DELETE CASCADE;

alter table public."forum_replies" add constraint "forum_replies_topic_id_fkey" FOREIGN KEY (topic_id) REFERENCES forum_topics(id) ON DELETE CASCADE;

alter table public."forum_topics" add constraint "forum_topics_owner_fkey" FOREIGN KEY (owner) REFERENCES member_profiles(user_id) ON DELETE CASCADE;

alter table public."member_achievement_showcase" add constraint "member_achievement_showcase_user_id_fkey" FOREIGN KEY (user_id) REFERENCES member_profiles(user_id) ON DELETE CASCADE;

alter table public."member_profiles" add constraint "member_profiles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public."region_votes" add constraint "region_votes_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX forum_replies_topic_idx ON public.forum_replies USING btree (topic_id);

CREATE UNIQUE INDEX historical_gbif_unique ON public.historical_occurrences USING btree (gbif_id) WHERE ((gbif_id IS NOT NULL) AND (gbif_id <> ''::text));

CREATE INDEX historical_geom_idx ON public.historical_occurrences USING gist (geom);

CREATE INDEX landscape_regions_geom_idx ON public.landscape_regions USING gist (geom);

revoke all on public."beta_feedback" from public, anon, authenticated, service_role;

grant SELECT on public."beta_feedback" to authenticated;

grant INSERT ("area", "browser", "kind", "message", "screenshot", "version") on public."beta_feedback" to authenticated;

grant UPDATE ("status") on public."beta_feedback" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."beta_feedback" to service_role;

revoke all on public."community_map_reports" from public, anon, authenticated, service_role;

grant INSERT, SELECT on public."community_map_reports" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."community_map_reports" to service_role;

revoke all on public."forum_flags" from public, anon, authenticated, service_role;

grant DELETE, SELECT on public."forum_flags" to authenticated;

grant INSERT ("reason", "reply_id", "reporter", "topic_id") on public."forum_flags" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."forum_flags" to service_role;

revoke all on public."forum_likes" from public, anon, authenticated, service_role;

grant REFERENCES, SELECT, TRIGGER, TRUNCATE on public."forum_likes" to anon;

grant DELETE, REFERENCES, SELECT, TRIGGER, TRUNCATE on public."forum_likes" to authenticated;

grant INSERT ("reply_id", "topic_id", "user_id") on public."forum_likes" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."forum_likes" to service_role;

revoke all on public."forum_moderators" from public, anon, authenticated, service_role;

grant SELECT on public."forum_moderators" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."forum_moderators" to service_role;

revoke all on public."forum_pins" from public, anon, authenticated, service_role;

grant REFERENCES, SELECT, TRIGGER, TRUNCATE on public."forum_pins" to anon;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE on public."forum_pins" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."forum_pins" to service_role;

revoke all on public."forum_replies" from public, anon, authenticated, service_role;

grant SELECT on public."forum_replies" to anon;

grant DELETE, SELECT on public."forum_replies" to authenticated;

grant INSERT ("body", "id", "owner", "photo", "photo_path", "topic_id") on public."forum_replies" to authenticated;

grant UPDATE ("body") on public."forum_replies" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."forum_replies" to service_role;

revoke all on public."forum_topics" from public, anon, authenticated, service_role;

grant SELECT on public."forum_topics" to anon;

grant DELETE, SELECT on public."forum_topics" to authenticated;

grant INSERT ("body", "category", "find", "id", "owner", "photo", "photo_path", "region_label", "region_point", "title") on public."forum_topics" to authenticated;

grant UPDATE ("body") on public."forum_topics" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."forum_topics" to service_role;

revoke all on public."historical_occurrences" from public, anon, authenticated, service_role;

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."historical_occurrences" to service_role;

revoke all on public."landscape_regions" from public, anon, authenticated, service_role;

grant SELECT on public."landscape_regions" to anon;

grant SELECT on public."landscape_regions" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."landscape_regions" to service_role;

revoke all on public."member_achievement_showcase" from public, anon, authenticated, service_role;

grant SELECT on public."member_achievement_showcase" to anon;

grant DELETE, INSERT, SELECT, UPDATE on public."member_achievement_showcase" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."member_achievement_showcase" to service_role;

revoke all on public."member_profiles" from public, anon, authenticated, service_role;

grant SELECT ("avatar", "user_id", "username") on public."member_profiles" to anon;

grant SELECT on public."member_profiles" to authenticated;

grant INSERT ("avatar", "user_id", "username") on public."member_profiles" to authenticated;

grant UPDATE ("avatar", "user_id", "username") on public."member_profiles" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."member_profiles" to service_role;

revoke all on public."region_verified" from public, anon, authenticated, service_role;

grant SELECT on public."region_verified" to anon;

grant DELETE, INSERT, SELECT, UPDATE on public."region_verified" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."region_verified" to service_role;

revoke all on public."region_votes" from public, anon, authenticated, service_role;

grant DELETE, INSERT, SELECT, UPDATE on public."region_votes" to authenticated;

grant REFERENCES, TRIGGER, TRUNCATE on public."region_votes" to service_role;

CREATE OR REPLACE FUNCTION public.admin_member_page(search_text text DEFAULT ''::text, status_filter text DEFAULT 'all'::text, page_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
if not exists(select 1 from public.forum_moderators where user_id=auth.uid()) then raise exception 'Forbidden' using errcode='42501'; end if;
return (select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select u.id,coalesce(p.username,'Profil ausstehend') as name,u.created_at as created,u.email_confirmed_at is not null as confirmed,coalesce(u.banned_until>now(),false) as banned,exists(select 1 from public.forum_moderators m where m.user_id=u.id) as admin from auth.users u left join public.member_profiles p on p.user_id=u.id where (search_text='' or strpos(lower(coalesce(p.username,'')),lower(search_text))>0) and (status_filter='all' or status_filter='banned' and u.banned_until>now() or status_filter='unconfirmed' and u.email_confirmed_at is null and not coalesce(u.banned_until>now(),false) or status_filter='active' and u.email_confirmed_at is not null and not coalesce(u.banned_until>now(),false)) order by u.created_at desc,u.id limit 26 offset greatest(page_offset,0)) t);
end; $function$;

revoke all on function public."admin_member_page"(search_text text, status_filter text, page_offset integer) from public, anon, authenticated, service_role;

grant execute on function public."admin_member_page"(search_text text, status_filter text, page_offset integer) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_member_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
if not exists(select 1 from public.forum_moderators where user_id=auth.uid()) then raise exception 'Forbidden' using errcode='42501'; end if;
return (select jsonb_build_object('total',count(*),'week',count(*) filter(where created_at>=now()-interval '7 days'),'month',count(*) filter(where created_at>=now()-interval '30 days')) from auth.users);
end; $function$;

revoke all on function public."admin_member_stats"() from public, anon, authenticated, service_role;

grant execute on function public."admin_member_stats"() to authenticated;

CREATE OR REPLACE FUNCTION public.community_feed(min_lat integer, max_lat integer, min_lon integer, max_lon integer)
 RETURNS TABLE(cell_lat integer, cell_lon integer, species_code text, german_name text, scientific_name text, region text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select distinct lat,lon,species,case species when 'yellow' then 'Speisemorchel' when 'black' then 'Spitzmorchel' when 'cup' then 'Morchelbecherling' when 'halfFree' then 'Käppchenmorchel' when 'thimbleCap' then 'Böhmische Verpel' when 'thimbleConica' then 'Fingerhutverpel' else 'Gemeldetes Habitat' end,''::text,extract(year from found_on)::text from public.community_map_reports where lat between min_lat and max_lat and (case when min_lon<=max_lon then lon between min_lon and max_lon else lon>=min_lon or lon<=max_lon end) limit 200 $function$;

revoke all on function public."community_feed"(min_lat integer, max_lat integer, min_lon integer, max_lon integer) from public, anon, authenticated, service_role;

grant execute on function public."community_feed"(min_lat integer, max_lat integer, min_lon integer, max_lon integer) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.community_habitat_feed(min_lat integer, max_lat integer, min_lon integer, max_lon integer)
 RETURNS TABLE(cell_lat integer, cell_lon integer, habitat_types text[], morel_groups text[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select distinct lat,lon,habitat_types,morel_groups from public.community_map_reports where species='habitat' and lat between min_lat and max_lat and (case when min_lon<=max_lon then lon between min_lon and max_lon else lon>=min_lon or lon<=max_lon end) limit 200 $function$;

revoke all on function public."community_habitat_feed"(min_lat integer, max_lat integer, min_lon integer, max_lon integer) from public, anon, authenticated, service_role;

grant execute on function public."community_habitat_feed"(min_lat integer, max_lat integer, min_lon integer, max_lon integer) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.community_habitat_precise_feed(min_lat integer, max_lat integer, min_lon integer, max_lon integer)
 RETURNS TABLE(cell_lat integer, cell_lon integer, habitat_types text[], morel_groups text[], latitude numeric, longitude numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select distinct lat,lon,habitat_types,morel_groups,habitat_lat,habitat_lon from public.community_map_reports where species='habitat' and lat between min_lat and max_lat and (case when min_lon<=max_lon then lon between min_lon and max_lon else lon>=min_lon or lon<=max_lon end) limit 200 $function$;

revoke all on function public."community_habitat_precise_feed"(min_lat integer, max_lat integer, min_lon integer, max_lon integer) from public, anon, authenticated, service_role;

grant execute on function public."community_habitat_precise_feed"(min_lat integer, max_lat integer, min_lon integer, max_lon integer) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.landscape_region_at(lat double precision, lon double precision)
 RETURNS TABLE(id text, name text, properties jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select r.id,r.name,r.properties from public.landscape_regions r where lat between -90 and 90 and lon between -180 and 180 and gis.st_covers(r.geom,gis.st_setsrid(gis.st_makepoint(lon,lat),4326)) order by r.id $function$;

revoke all on function public."landscape_region_at"(lat double precision, lon double precision) from public, anon, authenticated, service_role;

grant execute on function public."landscape_region_at"(lat double precision, lon double precision) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.my_community_reports()
 RETURNS TABLE(german_name text, scientific_name text, region text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select species,''::text,extract(year from found_on)::text from public.community_map_reports where owner=auth.uid() $function$;

revoke all on function public."my_community_reports"() from public, anon, authenticated, service_role;

grant execute on function public."my_community_reports"() to authenticated;

CREATE OR REPLACE FUNCTION public.public_map_counts()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select jsonb_build_object('habitats',(select count(*) from (select distinct lat,lon,habitat_types,morel_groups,habitat_lat,habitat_lon from public.community_map_reports where species='habitat') h),'finds',(select count(*) from (select distinct lat,lon,species,extract(year from found_on) from public.community_map_reports where species in ('yellow','black','cup','halfFree','thimbleCap','thimbleConica')) f)) $function$;

revoke all on function public."public_map_counts"() from public, anon, authenticated, service_role;

grant execute on function public."public_map_counts"() to anon, authenticated;

CREATE OR REPLACE FUNCTION public.publish_community_report(report_ref uuid, species_id text, grid_lat integer, grid_lon integer, find_date date)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$ insert into public.community_map_reports(owner,ref,species,lat,lon,found_on) values(auth.uid(),report_ref,species_id,grid_lat,grid_lon,find_date) on conflict do nothing $function$;

revoke all on function public."publish_community_report"(report_ref uuid, species_id text, grid_lat integer, grid_lon integer, find_date date) from public, anon, authenticated, service_role;

grant execute on function public."publish_community_report"(report_ref uuid, species_id text, grid_lat integer, grid_lon integer, find_date date) to authenticated;

CREATE OR REPLACE FUNCTION public.publish_habitat_precise(report_ref uuid, latitude numeric, longitude numeric, find_date date, types text[], groups text[], observation text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ begin if cardinality(types) is null or cardinality(types)=0 or latitude is null or longitude is null or latitude not between -90 and 90 or longitude not between -180 and 180 then raise exception 'Invalid habitat'; end if; insert into public.community_map_reports(ref,species,lat,lon,found_on,habitat_types,morel_groups,notes,habitat_lat,habitat_lon) values(report_ref,'habitat',least(899,floor(latitude*10)::integer),least(1799,floor(longitude*10)::integer),find_date,types,groups,observation,round(latitude,4),round(longitude,4)) on conflict do nothing; end $function$;

revoke all on function public."publish_habitat_precise"(report_ref uuid, latitude numeric, longitude numeric, find_date date, types text[], groups text[], observation text) from public, anon, authenticated, service_role;

grant execute on function public."publish_habitat_precise"(report_ref uuid, latitude numeric, longitude numeric, find_date date, types text[], groups text[], observation text) to authenticated;

CREATE OR REPLACE FUNCTION public.publish_habitat_report(report_ref uuid, grid_lat integer, grid_lon integer, find_date date, types text[], groups text[], observation text)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$ insert into public.community_map_reports(owner,ref,species,lat,lon,found_on,habitat_types,morel_groups,notes) select auth.uid(),report_ref,'habitat',grid_lat,grid_lon,find_date,types,groups,observation where cardinality(types)>0 on conflict do nothing $function$;

revoke all on function public."publish_habitat_report"(report_ref uuid, grid_lat integer, grid_lon integer, find_date date, types text[], groups text[], observation text) from public, anon, authenticated, service_role;

grant execute on function public."publish_habitat_report"(report_ref uuid, grid_lat integer, grid_lon integer, find_date date, types text[], groups text[], observation text) to authenticated;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

revoke all on function public."rls_auto_enable"() from public, anon, authenticated, service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('forum-photos','forum-photos',true,525000,ARRAY['image/jpeg']);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('member-avatars','member-avatars',false,262144,ARRAY['image/jpeg']);

create policy "feedback_admin_read" on public."beta_feedback" as PERMISSIVE for SELECT to authenticated
  using ((EXISTS ( SELECT 1
   FROM forum_moderators m
  WHERE (m.user_id = ( SELECT auth.uid() AS uid)))));

create policy "feedback_admin_update" on public."beta_feedback" as PERMISSIVE for UPDATE to authenticated
  using ((EXISTS ( SELECT 1
   FROM forum_moderators m
  WHERE (m.user_id = ( SELECT auth.uid() AS uid)))))
  with check ((EXISTS ( SELECT 1
   FROM forum_moderators m
  WHERE (m.user_id = ( SELECT auth.uid() AS uid)))));

create policy "feedback_submit" on public."beta_feedback" as PERMISSIVE for INSERT to authenticated
  with check ((owner = ( SELECT auth.uid() AS uid)));

create policy "own_insert" on public."community_map_reports" as PERMISSIVE for INSERT to authenticated
  with check ((owner = auth.uid()));

create policy "own_read" on public."community_map_reports" as PERMISSIVE for SELECT to authenticated
  using ((owner = auth.uid()));

create policy "flag_insert" on public."forum_flags" as PERMISSIVE for INSERT to authenticated
  with check ((reporter = ( SELECT auth.uid() AS uid)));

create policy "flag_moderator_delete" on public."forum_flags" as PERMISSIVE for DELETE to authenticated
  using ((EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = ( SELECT auth.uid() AS uid)))));

create policy "flag_moderator_read" on public."forum_flags" as PERMISSIVE for SELECT to authenticated
  using ((EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = ( SELECT auth.uid() AS uid)))));

create policy "likes_delete" on public."forum_likes" as PERMISSIVE for DELETE to authenticated
  using ((user_id = auth.uid()));

create policy "likes_insert" on public."forum_likes" as PERMISSIVE for INSERT to authenticated
  with check ((user_id = auth.uid()));

create policy "likes_read" on public."forum_likes" as PERMISSIVE for SELECT to anon, authenticated
  using (true);

create policy "moderator_self" on public."forum_moderators" as PERMISSIVE for SELECT to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));

create policy "pins_delete" on public."forum_pins" as PERMISSIVE for DELETE to authenticated
  using ((EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = auth.uid()))));

create policy "pins_insert" on public."forum_pins" as PERMISSIVE for INSERT to authenticated
  with check ((EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = auth.uid()))));

create policy "pins_read" on public."forum_pins" as PERMISSIVE for SELECT to anon, authenticated
  using (true);

create policy "forum_replies_delete" on public."forum_replies" as PERMISSIVE for DELETE to authenticated
  using ((owner = ( SELECT auth.uid() AS uid)));

create policy "forum_replies_insert" on public."forum_replies" as PERMISSIVE for INSERT to authenticated
  with check ((owner = ( SELECT auth.uid() AS uid)));

create policy "forum_replies_read" on public."forum_replies" as PERMISSIVE for SELECT to anon, authenticated
  using (true);

create policy "forum_replies_update" on public."forum_replies" as PERMISSIVE for UPDATE to authenticated
  using ((owner = ( SELECT auth.uid() AS uid)))
  with check ((owner = ( SELECT auth.uid() AS uid)));

create policy "moderator_reply_delete" on public."forum_replies" as PERMISSIVE for DELETE to authenticated
  using ((EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = ( SELECT auth.uid() AS uid)))));

create policy "forum_topics_delete" on public."forum_topics" as PERMISSIVE for DELETE to authenticated
  using ((owner = ( SELECT auth.uid() AS uid)));

create policy "forum_topics_insert" on public."forum_topics" as PERMISSIVE for INSERT to authenticated
  with check ((owner = ( SELECT auth.uid() AS uid)));

create policy "forum_topics_read" on public."forum_topics" as PERMISSIVE for SELECT to anon, authenticated
  using (true);

create policy "forum_topics_update" on public."forum_topics" as PERMISSIVE for UPDATE to authenticated
  using ((owner = ( SELECT auth.uid() AS uid)))
  with check ((owner = ( SELECT auth.uid() AS uid)));

create policy "moderator_topic_delete" on public."forum_topics" as PERMISSIVE for DELETE to authenticated
  using ((EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = ( SELECT auth.uid() AS uid)))));

create policy "landscape_read" on public."landscape_regions" as PERMISSIVE for SELECT to anon, authenticated
  using (true);

create policy "showcase_delete" on public."member_achievement_showcase" as PERMISSIVE for DELETE to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id));

create policy "showcase_insert" on public."member_achievement_showcase" as PERMISSIVE for INSERT to authenticated
  with check ((( SELECT auth.uid() AS uid) = user_id));

create policy "showcase_read" on public."member_achievement_showcase" as PERMISSIVE for SELECT to anon, authenticated
  using (true);

create policy "showcase_update" on public."member_achievement_showcase" as PERMISSIVE for UPDATE to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id))
  with check ((( SELECT auth.uid() AS uid) = user_id));

create policy "forum_author_read" on public."member_profiles" as PERMISSIVE for SELECT to anon, authenticated
  using (((EXISTS ( SELECT 1
   FROM forum_topics t
  WHERE (t.owner = member_profiles.user_id))) OR (EXISTS ( SELECT 1
   FROM forum_replies r
  WHERE (r.owner = member_profiles.user_id)))));

create policy "member_insert" on public."member_profiles" as PERMISSIVE for INSERT to authenticated
  with check ((( SELECT auth.uid() AS uid) = user_id));

create policy "member_read" on public."member_profiles" as PERMISSIVE for SELECT to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id));

create policy "member_update" on public."member_profiles" as PERMISSIVE for UPDATE to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id))
  with check ((( SELECT auth.uid() AS uid) = user_id));

create policy "reserved_avatar_insert" on public."member_profiles" as RESTRICTIVE for INSERT to authenticated
  with check (((avatar <> 'default'::text) OR (EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = ( SELECT auth.uid() AS uid))))));

create policy "reserved_avatar_update" on public."member_profiles" as RESTRICTIVE for UPDATE to authenticated
  using (true)
  with check (((avatar <> 'default'::text) OR (EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = ( SELECT auth.uid() AS uid))))));

create policy "moderator_manage_verified" on public."region_verified" as PERMISSIVE for ALL to authenticated
  using ((EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = ( SELECT auth.uid() AS uid)))))
  with check ((EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = ( SELECT auth.uid() AS uid)))));

create policy "read_verified_regions" on public."region_verified" as PERMISSIVE for SELECT to anon, authenticated
  using (true);

create policy "moderator_delete_votes" on public."region_votes" as PERMISSIVE for DELETE to authenticated
  using ((EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = ( SELECT auth.uid() AS uid)))));

create policy "moderator_read_votes" on public."region_votes" as PERMISSIVE for SELECT to authenticated
  using ((EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = ( SELECT auth.uid() AS uid)))));

create policy "own_region_votes" on public."region_votes" as PERMISSIVE for ALL to authenticated
  using ((( SELECT auth.uid() AS uid) = user_id))
  with check ((( SELECT auth.uid() AS uid) = user_id));

create policy "avatar_delete" on storage."objects" as PERMISSIVE for DELETE to authenticated
  using (((bucket_id = 'member-avatars'::text) AND (name = ((( SELECT auth.uid() AS uid))::text || '/avatar.jpg'::text))));

create policy "avatar_insert" on storage."objects" as PERMISSIVE for INSERT to authenticated
  with check (((bucket_id = 'member-avatars'::text) AND (name = ((( SELECT auth.uid() AS uid))::text || '/avatar.jpg'::text))));

create policy "avatar_read" on storage."objects" as PERMISSIVE for SELECT to authenticated
  using (((bucket_id = 'member-avatars'::text) AND (name = ((( SELECT auth.uid() AS uid))::text || '/avatar.jpg'::text))));

create policy "avatar_update" on storage."objects" as PERMISSIVE for UPDATE to authenticated
  using (((bucket_id = 'member-avatars'::text) AND (name = ((( SELECT auth.uid() AS uid))::text || '/avatar.jpg'::text))))
  with check (((bucket_id = 'member-avatars'::text) AND (name = ((( SELECT auth.uid() AS uid))::text || '/avatar.jpg'::text))));

create policy "forum_photo_delete" on storage."objects" as PERMISSIVE for DELETE to authenticated
  using (((bucket_id = 'forum-photos'::text) AND (((storage.foldername(name))[1] = (auth.uid())::text) OR (EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = auth.uid()))))));

create policy "forum_photo_manage_read" on storage."objects" as PERMISSIVE for SELECT to authenticated
  using (((bucket_id = 'forum-photos'::text) AND (((storage.foldername(name))[1] = (auth.uid())::text) OR (EXISTS ( SELECT 1
   FROM forum_moderators
  WHERE (forum_moderators.user_id = auth.uid()))))));

create policy "forum_photo_upload" on storage."objects" as PERMISSIVE for INSERT to authenticated
  with check (((bucket_id = 'forum-photos'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text) AND (name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]jpg$'::text)));
