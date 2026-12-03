begin;
do $$
begin
  if has_function_privilege('anon','public.reserve_contact_delivery(text)','EXECUTE')
    or has_function_privilege('authenticated','public.reserve_contact_delivery(text)','EXECUTE')
    or has_table_privilege('anon','private.contact_delivery_usage','SELECT') then
    raise exception 'Visitor has contact quota access';
  end if;
end $$;

set local role service_role;
do $$
begin
  if public.reserve_contact_delivery('invalid') then raise exception 'Invalid hash accepted'; end if;
  for attempt in 1..3 loop
    if not public.reserve_contact_delivery(repeat('a',64)) then raise exception 'Valid request blocked'; end if;
  end loop;
  if public.reserve_contact_delivery(repeat('a',64)) then raise exception 'Sender quota exceeded'; end if;
  for attempt in 1..3 loop
    if not public.reserve_contact_delivery(repeat('b',64)) then raise exception 'Valid request blocked'; end if;
  end loop;
  if public.reserve_contact_delivery(repeat('c',64)) then raise exception 'Minute quota exceeded'; end if;
end $$;
rollback;
