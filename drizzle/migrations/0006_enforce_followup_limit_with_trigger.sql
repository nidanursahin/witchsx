drop function if exists public.create_reading_followup(uuid, text);
grant insert on public.reading_followups to authenticated;
create policy "Members add own reading followups"
  on public.reading_followups for insert to authenticated
  with check (user_id = (select auth.uid()));

create or replace function public.enforce_reading_followup_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reading_user uuid;
  v_reading_kind text;
  v_reading_tier text;
  v_used integer;
begin
  if auth.uid() is null or new.user_id <> auth.uid() then
    raise exception using errcode = '42501', message = 'Reading not found';
  end if;
  select r.user_id, r.kind, r.tier into v_reading_user, v_reading_kind, v_reading_tier
  from public.readings r where r.id = new.reading_id for update;
  if v_reading_user is null or v_reading_user <> new.user_id then
    raise exception using errcode = '42501', message = 'Reading not found';
  end if;
  if v_reading_tier <> 'pro' then
    raise exception using errcode = '42501', message = 'PRO reading required';
  end if;
  if v_reading_kind = 'dert' then
    if not exists (select 1 from public.subscriptions s where s.user_id = new.user_id and s.plan in ('fal','harita') and s.active_until > now()) then
      raise exception using errcode = '42501', message = 'Active PRO subscription required';
    end if;
  elsif v_reading_kind in ('tarot','kahve','katina','iskambil','ruya') then
    if not exists (select 1 from public.subscriptions s where s.user_id = new.user_id and s.plan = 'fal' and s.active_until > now()) then
      raise exception using errcode = '42501', message = 'Active Fal PRO subscription required';
    end if;
  else
    if not exists (select 1 from public.subscriptions s where s.user_id = new.user_id and s.plan = 'harita' and s.active_until > now()) then
      raise exception using errcode = '42501', message = 'Active Harita PRO subscription required';
    end if;
  end if;
  select count(*)::integer into v_used from public.reading_followups f
  where f.reading_id = new.reading_id and f.user_id = new.user_id;
  if v_used >= 3 then
    raise exception using errcode = 'P0001', message = 'FOLLOWUP_LIMIT_REACHED';
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_reading_followup_limit() from public, anon, authenticated;
drop trigger if exists reading_followups_enforce_limit on public.reading_followups;
create trigger reading_followups_enforce_limit
before insert on public.reading_followups
for each row execute function public.enforce_reading_followup_limit();
