-- Guest submissions share the existing private moderator inbox.
alter table public.beta_feedback alter column owner drop not null;
create index beta_feedback_guest_created_at_idx on public.beta_feedback (created_at)
  where owner is null;

create schema feedback_private;
revoke all on schema feedback_private from public, anon, authenticated;
grant usage on schema feedback_private to anon;

create function feedback_private.store_guest_feedback(kind text, area text, message text, version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_message text := pg_catalog.btrim(message, E' \t\r\n');
  submitted_at timestamptz;
begin
  if kind is null or kind not in ('bug','idea','other')
    or area is null or area not in ('radar','journal','forum','profile','install','species','other')
    or message is null or pg_catalog.octet_length(message) > 12000
    or pg_catalog.char_length(clean_message) not between 10 and 3000
    or version is null or pg_catalog.char_length(version) > 80 then
    raise exception using errcode = '22023', message = 'Invalid feedback';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('morelscout_guest_feedback',0));
  submitted_at := pg_catalog.clock_timestamp();
  if (select count(*) from public.beta_feedback f
      where f.owner is null and f.created_at >= submitted_at - interval '1 minute') >= 6
     or (select count(*) from public.beta_feedback f
      where f.owner is null and f.created_at >= submitted_at - interval '24 hours') >= 60 then
    raise exception using errcode = 'PT429', message = 'Guest feedback limit reached';
  end if;

  insert into public.beta_feedback (owner,kind,area,message,version,browser,created_at)
    values (null,kind,area,clean_message,version,'',submitted_at);
end;
$$;

revoke all on function feedback_private.store_guest_feedback(text,text,text,text) from public, anon, authenticated;
grant execute on function feedback_private.store_guest_feedback(text,text,text,text) to anon;

create function public.submit_guest_feedback(kind text, area text, message text, version text)
returns void
language sql
security invoker
set search_path = ''
as $$ select feedback_private.store_guest_feedback(kind,area,message,version); $$;

revoke all on function public.submit_guest_feedback(text,text,text,text) from public, anon, authenticated;
grant execute on function public.submit_guest_feedback(text,text,text,text) to anon;
