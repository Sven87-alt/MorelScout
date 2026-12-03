create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.contact_delivery_usage (
  bucket text not null,
  window_start timestamptz not null,
  attempts integer not null check (attempts > 0),
  primary key (bucket,window_start)
);
alter table private.contact_delivery_usage enable row level security;

-- A private, invoker-rights implementation. The wrapper is exposed only
-- to the Edge Function's service role and no visitor can read quota rows.
grant usage on schema private to service_role;
grant select,insert,update,delete on private.contact_delivery_usage to service_role;
create function public.reserve_contact_delivery(sender_hash text) returns boolean
language plpgsql set search_path = ''
as $$
declare
  minute_start timestamptz := date_trunc('minute',clock_timestamp(),'UTC');
  hour_start timestamptz := date_trunc('hour',minute_start,'UTC');
  day_start timestamptz := date_trunc('day',minute_start,'UTC');
begin
  if sender_hash is null or sender_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('morelscout_contact_delivery',0));
  delete from private.contact_delivery_usage where window_start < day_start - interval '1 day';
  if exists (
    select 1 from private.contact_delivery_usage
    where (bucket='minute' and window_start=minute_start and attempts>=6)
       or (bucket='day' and window_start=day_start and attempts>=40)
       or (bucket=sender_hash and window_start=hour_start and attempts>=3)
  ) then return false; end if;
  insert into private.contact_delivery_usage as usage (bucket,window_start,attempts)
    values ('minute',minute_start,1),('day',day_start,1),(sender_hash,hour_start,1)
  on conflict (bucket,window_start) do update set attempts=usage.attempts+1;
  return true;
end;
$$;
revoke all on function public.reserve_contact_delivery(text) from public, anon, authenticated;
grant execute on function public.reserve_contact_delivery(text) to service_role;
