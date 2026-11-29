begin;

create table public.experience_posts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null references auth.users on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 5000 and char_length(body) <= 5000),
  species text references public.community_species(code),
  habitat text check (habitat in ('floodplain','orchard','other')),
  region text check (char_length(region) between 1 and 100),
  photos bytea[] not null default '{}' check (cardinality(photos) <= 3),
  created_at timestamptz not null default now()
);
create index experience_posts_feed on public.experience_posts (created_at desc,id desc);

create table public.experience_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.experience_posts on delete cascade,
  author uuid not null references auth.users on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000 and char_length(body) <= 1000),
  created_at timestamptz not null default now()
);
create index experience_replies_feed on public.experience_replies (post_id,created_at,id);

create table public.experience_flags (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references auth.users on delete cascade,
  post_id uuid references public.experience_posts on delete cascade,
  reply_id uuid references public.experience_replies on delete cascade,
  check (num_nonnulls(post_id,reply_id) = 1),
  unique (reporter,post_id),
  unique (reporter,reply_id)
);

alter table public.experience_posts enable row level security;
alter table public.experience_replies enable row level security;
alter table public.experience_flags enable row level security;
revoke all on public.experience_posts,public.experience_replies,public.experience_flags from public,anon,authenticated;

-- Read server-managed metadata from the current account row so revocations
-- apply immediately and user-editable metadata cannot grant rights.
create function public.experience_access()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pro',coalesce((select raw_app_meta_data->'morelscout_pro' = 'true'::jsonb from auth.users where id = auth.uid()),false),
    'operator',coalesce((select raw_app_meta_data->>'morelscout_role' = 'operator' from auth.users where id = auth.uid()),false)
  );
$$;

-- Keep only structural chunks of browser-generated truecolor PNGs. EXIF,
-- text, and any other ancillary chunks are discarded before storage.
create function public.experience_clean_png(encoded text)
returns bytea language plpgsql immutable strict set search_path = '' as $$
declare
  data bytea;
  signature constant bytea := decode('89504e470d0a1a0a','hex');
  cleaned bytea := signature;
  pos integer := 8;
  size integer;
  chunk bytea;
  has_data boolean := false;
  chunks integer := 0;
begin
  if length(encoded) > 2800000 then raise exception 'Photo too large' using errcode = '22023'; end if;
  data := decode(encoded,'base64');
  if substring(data from 1 for 8) = signature then
    while pos + 12 <= length(data) loop
      chunks := chunks + 1;
      if chunks > 256 or get_byte(data,pos) <> 0 then exit; end if;
      size := get_byte(data,pos+1)*65536 + get_byte(data,pos+2)*256 + get_byte(data,pos+3);
      if pos + 12 + size > length(data) then exit; end if;
      chunk := substring(data from pos+5 for 4);
      if pos = 8 then
        if chunk <> decode('49484452','hex') or size <> 13 then exit; end if;
        if get_byte(data,16) <> 0 or get_byte(data,17) <> 0 or get_byte(data,20) <> 0 or get_byte(data,21) <> 0
          or get_byte(data,18)*256+get_byte(data,19) not between 1 and 1000
          or get_byte(data,22)*256+get_byte(data,23) not between 1 and 1000
          or get_byte(data,24) <> 8 or get_byte(data,25) not in (2,6)
          or get_byte(data,26) <> 0 or get_byte(data,27) <> 0 or get_byte(data,28) <> 0 then exit; end if;
        cleaned := cleaned || substring(data from pos+1 for size+12);
      elsif chunk = decode('49444154','hex') then
        has_data := true;
        cleaned := cleaned || substring(data from pos+1 for size+12);
      elsif chunk = decode('49454e44','hex') then
        if size = 0 and has_data and pos+12 = length(data) then
          return cleaned || substring(data from pos+1 for 12);
        end if;
        exit;
      elsif (get_byte(data,pos+4) & 32) = 0 then
        exit;
      end if;
      pos := pos + size + 12;
    end loop;
  end if;
  raise exception 'Unsupported PNG' using errcode = '22023';
end;
$$;

create function public.experience_save_post(post_title text, post_body text, species_code text,
  habitat_code text, coarse_region text, image_data text[], post_key uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  pictures bytea[];
begin
  if not (public.experience_access()->>'pro')::boolean then
    raise exception 'Pro required' using errcode = '42501';
  end if;
  if coalesce(cardinality(image_data),0) > 3 or array_position(image_data,null) is not null then
    raise exception 'Invalid photos' using errcode = '22023';
  end if;
  if image_data is not null then
    select coalesce(array_agg(public.experience_clean_png(image) order by ordinal),'{}') into pictures
    from unnest(image_data) with ordinality as images(image,ordinal);
  end if;
  if post_key is null then
    insert into public.experience_posts(author,title,body,species,habitat,region,photos)
    values(auth.uid(),btrim(post_title),btrim(post_body),species_code,habitat_code,nullif(btrim(coarse_region),''),coalesce(pictures,'{}'))
    returning id into post_key;
  else
    update public.experience_posts set title=btrim(post_title),body=btrim(post_body),
      species=species_code,habitat=habitat_code,region=nullif(btrim(coarse_region),''),photos=coalesce(pictures,photos)
    where id=post_key and author=auth.uid();
    if not found then raise exception 'Post unavailable' using errcode = '42501'; end if;
  end if;
  return post_key;
end;
$$;

create function public.experience_save_reply(post_key uuid, reply_body text, reply_key uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not (public.experience_access()->>'pro')::boolean then
    raise exception 'Pro required' using errcode = '42501';
  end if;
  if reply_key is null then
    insert into public.experience_replies(post_id,author,body)
    values(post_key,auth.uid(),btrim(reply_body)) returning id into reply_key;
  else
    update public.experience_replies set body=btrim(reply_body)
    where id=reply_key and post_id=post_key and author=auth.uid();
    if not found then raise exception 'Reply unavailable' using errcode = '42501'; end if;
  end if;
  return reply_key;
end;
$$;

create function public.experience_feed(before_date timestamptz default null,before_id uuid default null)
returns table (id uuid,title text,body text,species text,habitat text,region text,photo_count integer,created_at timestamptz,own boolean)
language sql stable security definer set search_path = '' as $$
  select p.id,p.title,p.body,p.species,p.habitat,p.region,cardinality(p.photos),p.created_at,coalesce(p.author=auth.uid(),false)
  from public.experience_posts p
  where before_date is null or (p.created_at,p.id) < (before_date,before_id)
  order by p.created_at desc,p.id desc limit 21;
$$;

create function public.experience_thread(post_key uuid,after_date timestamptz default null,after_id uuid default null)
returns table (id uuid,body text,created_at timestamptz,own boolean)
language sql stable security definer set search_path = '' as $$
  select r.id,r.body,r.created_at,coalesce(r.author=auth.uid(),false)
  from public.experience_replies r where r.post_id=post_key
    and (after_date is null or (r.created_at,r.id) > (after_date,after_id))
  order by r.created_at,r.id limit 21;
$$;

create function public.experience_photos(post_key uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  select array(select encode(image,'base64') from unnest(p.photos) as photo(image))
  from public.experience_posts p where p.id=post_key;
$$;

create function public.experience_remove(item_id uuid,is_reply boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  operator boolean := (public.experience_access()->>'operator')::boolean;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if is_reply then
    delete from public.experience_replies where id=item_id and (author=auth.uid() or operator);
  else
    delete from public.experience_posts where id=item_id and (author=auth.uid() or operator);
  end if;
  if not found then raise exception 'Item unavailable' using errcode = '42501'; end if;
end;
$$;

create function public.experience_flag(item_id uuid,is_reply boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  insert into public.experience_flags(reporter,post_id,reply_id)
  values(auth.uid(),case when not is_reply then item_id end,case when is_reply then item_id end)
  on conflict do nothing;
end;
$$;

create function public.experience_moderation()
returns table (id uuid,title text,body text,is_reply boolean,photo_count integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.experience_access()->>'operator')::boolean then
    raise exception 'Operator required' using errcode = '42501';
  end if;
  return query
    select p.id,p.title,p.body,false,cardinality(p.photos) from public.experience_posts p
    where exists (select 1 from public.experience_flags f where f.post_id=p.id)
    union all
    select r.id,p.title,r.body,true,0 from public.experience_replies r
    join public.experience_posts p on p.id=r.post_id
    where exists (select 1 from public.experience_flags f where f.reply_id=r.id);
end;
$$;

revoke all on function public.experience_access(),public.experience_clean_png(text),
  public.experience_save_post(text,text,text,text,text,text[],uuid),public.experience_save_reply(uuid,text,uuid),
  public.experience_feed(timestamptz,uuid),public.experience_thread(uuid,timestamptz,uuid),public.experience_photos(uuid),
  public.experience_remove(uuid,boolean),public.experience_flag(uuid,boolean),public.experience_moderation()
  from public,anon,authenticated;
grant execute on function public.experience_feed(timestamptz,uuid),public.experience_thread(uuid,timestamptz,uuid),
  public.experience_photos(uuid) to anon,authenticated;
grant execute on function public.experience_access(),public.experience_save_post(text,text,text,text,text,text[],uuid),
  public.experience_save_reply(uuid,text,uuid),public.experience_remove(uuid,boolean),public.experience_flag(uuid,boolean),
  public.experience_moderation() to authenticated;

commit;
