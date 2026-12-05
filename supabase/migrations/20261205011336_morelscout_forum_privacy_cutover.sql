-- The web client uses morelscout_forum_feed before these grants are narrowed.
revoke select on public.forum_topics, public.forum_replies, public.forum_likes,
  public.member_achievement_showcase from anon, authenticated;
grant select (id) on public.forum_topics, public.forum_replies to authenticated;
grant select (topic_id, reply_id) on public.forum_likes to authenticated;
grant select (user_id, badges) on public.member_achievement_showcase to authenticated;

drop policy if exists forum_topics_read on public.forum_topics;
create policy forum_topics_read on public.forum_topics for select to authenticated using (
  owner = (select auth.uid()) or exists (select 1 from public.forum_moderators where user_id=(select auth.uid())));
drop policy if exists forum_replies_read on public.forum_replies;
create policy forum_replies_read on public.forum_replies for select to authenticated using (
  owner = (select auth.uid()) or exists (select 1 from public.forum_moderators where user_id=(select auth.uid())));
drop policy if exists likes_read on public.forum_likes;
create policy likes_read on public.forum_likes for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists showcase_read on public.member_achievement_showcase;
create policy showcase_read on public.member_achievement_showcase for select to authenticated using (user_id=(select auth.uid()));

drop policy if exists forum_author_read on public.member_profiles;
revoke select on public.member_profiles from anon;
revoke select (user_id,username,avatar,created_at) on public.member_profiles from anon;

-- Restrictive enforcement supplements the existing owner write policies.
drop policy if exists reserved_avatar_insert on public.member_profiles;
create policy reserved_avatar_insert on public.member_profiles as restrictive for insert to authenticated
  with check (avatar <> 'default' or exists (select 1 from public.forum_moderators where user_id=(select auth.uid())));
drop policy if exists reserved_avatar_update on public.member_profiles;
create policy reserved_avatar_update on public.member_profiles as restrictive for update to authenticated
  using (user_id=(select auth.uid()))
  with check (avatar <> 'default' or exists (select 1 from public.forum_moderators where user_id=(select auth.uid())));

update storage.buckets set public = false where id='forum-photos';
notify pgrst, 'reload schema';

