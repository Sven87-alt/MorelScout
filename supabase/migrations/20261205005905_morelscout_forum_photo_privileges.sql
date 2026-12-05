grant select (id,photo_path,photo) on public.forum_topics, public.forum_replies to service_role;
notify pgrst, 'reload schema';
