begin;
insert into auth.users(id) values ('01000000-0000-0000-0000-000000000001'),('01000000-0000-0000-0000-000000000002');
insert into public.forum_moderators(user_id) values ('01000000-0000-0000-0000-000000000002');
set local role anon;
select public.submit_guest_feedback('idea','radar','Synthetic guest feedback', 'test beta');

do $$
begin
  if has_table_privilege('public.beta_feedback','SELECT')
    or has_column_privilege('public.beta_feedback','message','INSERT')
    or has_column_privilege('public.beta_feedback','status','UPDATE') then
    raise exception 'Guests have direct feedback access';
  end if;
  begin
    perform public.submit_guest_feedback('idea','radar','too short', 'test');
    raise exception 'Short feedback was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.submit_guest_feedback('idea','invalid','Valid message with invalid area', 'test');
    raise exception 'Invalid area was accepted';
  exception when invalid_parameter_value then null;
  end;
  for i in 1..5 loop
    perform public.submit_guest_feedback('bug','other','Synthetic quota test '||i, 'test');
  end loop;
  begin
    perform public.submit_guest_feedback('bug','other','Synthetic request beyond quota', 'test');
    raise exception 'Guest quota did not apply';
  exception when sqlstate 'PT429' then null;
  end;
end $$;

reset role;
do $$
begin
  if (select count(*) from public.beta_feedback
      where owner is null and message = 'Synthetic guest feedback'
        and screenshot is null and browser = '' and status = 'open') <> 1 then
    raise exception 'Guest feedback has wrong ownership, metadata or status';
  end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"01000000-0000-0000-0000-000000000001"}',true);
do $$
begin
  if exists(select from public.beta_feedback) then raise exception 'Ordinary member can read private feedback'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"01000000-0000-0000-0000-000000000002"}',true);
update public.beta_feedback set status='reviewed' where message='Synthetic guest feedback';
do $$
begin
  if not exists(select from public.beta_feedback where owner is null and status='reviewed') then
    raise exception 'Moderator cannot review guest feedback';
  end if;
end $$;
reset role;
rollback;
