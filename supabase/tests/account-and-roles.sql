begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
insert into auth.sessions(id,user_id) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002'),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000003');
insert into public.member_profiles(user_id,username) values
 ('00000000-0000-0000-0000-000000000001','Alice'),('00000000-0000-0000-0000-000000000002','Bob');
insert into public.forum_moderators(user_id) values ('00000000-0000-0000-0000-000000000003');

set local role service_role;
select user_id,username from public.member_profiles order by username;
select user_id from public.forum_moderators;
reset role;

set local role anon;
do $$
begin
  if has_table_privilege('public.landscape_regions','select') then raise exception 'unapproved BfN data exposed'; end if;
  if has_function_privilege('public.landscape_region_at(double precision,double precision)','execute') then raise exception 'unapproved BfN RPC exposed'; end if;
  if has_table_privilege('public.community_map_reports','select') then raise exception 'anonymous table access'; end if;
  if has_function_privilege('public.publish_community_report(uuid,text,integer,integer,date)','execute') then raise exception 'anonymous writer'; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","session_id":"10000000-0000-0000-0000-000000000001"}',true);
select public.publish_community_report('20000000-0000-0000-0000-000000000001','yellow',491,88,date '2025-03-19');
select public.publish_habitat_precise('20000000-0000-0000-0000-000000000002',49.09996,8.85,date '2025-03-19',ARRAY['Auwald'],ARRAY[]::text[],'private note');
insert into storage.objects(bucket_id,name) values ('member-avatars','00000000-0000-0000-0000-000000000001/avatar.jpg');
do $$
begin
  begin
    perform public.admin_member_stats();
    raise exception 'member reached admin stats';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.publish_community_report(gen_random_uuid(),'yellow',491,88,current_date+1);
    raise exception 'future record accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    insert into public.community_map_reports(owner,ref,species,lat,lon,found_on)
      values('00000000-0000-0000-0000-000000000002',gen_random_uuid(),'yellow',491,88,current_date);
    raise exception 'other owner accepted';
  exception when insufficient_privilege then null;
  end;
  for i in 1..18 loop
    perform public.publish_community_report(gen_random_uuid(),'yellow',491,88,date '2025-03-19');
  end loop;
  perform public.publish_community_report('20000000-0000-0000-0000-000000000001','yellow',491,88,date '2025-03-19');
  begin
    perform public.publish_community_report(gen_random_uuid(),'yellow',492,88,date '2025-03-19');
    raise exception 'limit accepted';
  exception when raise_exception then
    if sqlerrm <> 'Daily report limit reached' then raise; end if;
  end;
end $$;
insert into public.forum_topics(id,owner,category,title,body) values
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',4,'Alice title','Alice content');

select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","session_id":"10000000-0000-0000-0000-000000000002"}',true);
do $$
begin
  if exists(select from public.community_map_reports) then raise exception 'another member can read private report rows'; end if;
  if exists(select from storage.objects where bucket_id='member-avatars') then raise exception 'another member can read private avatars'; end if;
end $$;
insert into public.forum_replies(id,topic_id,owner,body) values
 ('30000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','Bob stays');

select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000003","session_id":"10000000-0000-0000-0000-000000000003"}',true);
select public.admin_member_stats();

reset role;
delete from auth.sessions where user_id='00000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","session_id":"10000000-0000-0000-0000-000000000001"}',true);
do $$
begin
  begin
    insert into storage.objects(bucket_id,name) values ('member-avatars','00000000-0000-0000-0000-000000000001/avatar.jpg');
    raise exception 'revoked session uploaded a file';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from auth.users where id='00000000-0000-0000-0000-000000000001';
do $$
begin
  if exists(select from public.member_profiles where username='Alice') then raise exception 'profile retained'; end if;
  if exists(select from public.forum_topics where owner is not null or body='Alice content') then raise exception 'topic was not anonymized'; end if;
  if not exists(select from public.forum_replies where body='Bob stays') then raise exception 'peer reply deleted'; end if;
  if exists(select from public.community_map_reports where owner='00000000-0000-0000-0000-000000000001'
      or habitat_lat is not null or notes<>'' or found_on<>date '2025-01-01') then raise exception 'published data retained a private field'; end if;
end $$;
set local role anon;
do $$
begin
  if not exists(select from public.community_feed(490,492,87,89) where species_code='yellow' and region='2025')
     then raise exception 'anonymized public record disappeared'; end if;
end $$;
rollback;
