create or replace function private.keep_journal_deletion()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.user_id is distinct from new.user_id or old.entry_id is distinct from new.entry_id then
      raise exception 'Journal entry identity cannot change' using errcode = '22023';
    end if;
    new.deleted := old.deleted or new.deleted;
  end if;
  if new.deleted then new.payload := null; end if;
  return new;
end;
$$;
revoke all on function private.keep_journal_deletion() from public, anon, authenticated;
drop trigger if exists keep_journal_deletion on public.private_journal_entries;
create trigger keep_journal_deletion before insert or update on public.private_journal_entries
  for each row execute function private.keep_journal_deletion();

create or replace function private.account_storage_items(target uuid)
returns table(bucket_id text, object_name text)
language sql stable set search_path = '' as $$
  select o.bucket_id, o.name from storage.objects o
  where o.owner_id = target::text
    or o.bucket_id in ('forum-photos', 'member-avatars') and split_part(o.name, '/', 1) = target::text
    or o.bucket_id = 'forum-photos' and exists (
      select 1 from public.forum_replies r join public.forum_topics t on t.id = r.topic_id
      where t.owner = target and r.photo_path = o.name
    );
$$;
revoke all on function private.account_storage_items(uuid) from public, anon, authenticated;

create or replace function public.account_storage_cleanup_batch(target uuid)
returns table(bucket_id text, object_name text)
language sql stable security definer set search_path = '' as $$
  select bucket_id, object_name from private.account_storage_items(target)
  order by bucket_id, object_name limit 100;
$$;
revoke all on function public.account_storage_cleanup_batch(uuid) from public, anon, authenticated;
grant execute on function public.account_storage_cleanup_batch(uuid) to service_role;

create or replace function private.detach_community_reports()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.account_storage_items(old.id)) then
    raise exception 'Account storage must be removed before deleting the account' using errcode = '23503';
  end if;
  delete from public.community_map_reports where owner = old.id;
  return old;
end;
$$;
revoke all on function private.detach_community_reports() from public, anon, authenticated;

-- Hold the account row during authenticated storage writes, so a deleted
-- account cannot recreate an object with a still-valid access token.
create or replace function public.morelscout_storage_account_exists()
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  perform 1 from auth.users where id = (select auth.uid()) for key share;
  return found;
end;
$$;
revoke all on function public.morelscout_storage_account_exists() from public, anon, authenticated;
grant execute on function public.morelscout_storage_account_exists() to authenticated;
drop policy if exists morelscout_storage_live_account_insert on storage.objects;
create policy morelscout_storage_live_account_insert on storage.objects as restrictive for insert to authenticated
  with check (bucket_id not in ('forum-photos','member-avatars') or (select public.morelscout_storage_account_exists()));
drop policy if exists morelscout_storage_live_account_update on storage.objects;
create policy morelscout_storage_live_account_update on storage.objects as restrictive for update to authenticated
  using (bucket_id not in ('forum-photos','member-avatars') or (select public.morelscout_storage_account_exists()))
  with check (bucket_id not in ('forum-photos','member-avatars') or (select public.morelscout_storage_account_exists()));

create or replace function private.forum_post_display(post_id uuid, author_id uuid, has_photo boolean, own_path text, is_reply boolean)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'mine', coalesce(author_id = (select auth.uid()), false),
    'author', p.username, 'avatar', p.avatar,
    'admin', exists(select 1 from public.forum_moderators where user_id=author_id),
    'badges', s.badges, 'has_photo', has_photo,
    'own_photo_path', case when author_id=(select auth.uid()) then own_path end,
    'likes', (select count(*) from public.forum_likes l where case when is_reply then l.reply_id=post_id else l.topic_id=post_id end),
    'liked', exists(select 1 from public.forum_likes l where l.user_id=(select auth.uid()) and
      case when is_reply then l.reply_id=post_id else l.topic_id=post_id end))
  from public.member_profiles p left join public.member_achievement_showcase s on s.user_id=p.user_id
  where p.user_id=author_id;
$$;
revoke all on function private.forum_post_display(uuid,uuid,boolean,text,boolean) from public, anon, authenticated;

create or replace function public.morelscout_forum_feed()
returns jsonb language sql stable security definer set search_path = '' as $$
  with topics as (
    select * from public.forum_topics order by created_at desc, id desc limit 100
  ), replies as (
    select r.* from public.forum_replies r join topics t on t.id=r.topic_id
    order by r.created_at, r.id limit 1000
  )
  select jsonb_build_object(
    'topics', coalesce((select jsonb_agg(
      jsonb_build_object('id',t.id,'category',t.category,'title',t.title,'body',t.body,
        'region_label',t.region_label,'region_point',t.region_point,'find',t.find,'created_at',t.created_at)
        || private.forum_post_display(t.id,t.owner,t.photo_path is not null or t.photo is not null,t.photo_path,false)
      order by t.created_at desc,t.id desc) from topics t),'[]'::jsonb),
    'replies', coalesce((select jsonb_agg(
      jsonb_build_object('id',r.id,'topic_id',r.topic_id,'body',r.body,'created_at',r.created_at)
        || private.forum_post_display(r.id,r.owner,r.photo_path is not null or r.photo is not null,r.photo_path,true)
      order by r.created_at,r.id) from replies r),'[]'::jsonb),
    'moderator', exists(select 1 from public.forum_moderators where user_id=(select auth.uid()))
  );
$$;
revoke all on function public.morelscout_forum_feed() from public, anon, authenticated;
grant execute on function public.morelscout_forum_feed() to anon, authenticated;
notify pgrst, 'reload schema';
