create or replace function public.create_reading_followup(p_reading_id uuid, p_question text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_reading_user uuid;
  v_reading_kind text;
  v_reading_tier text;
  v_used integer;
  v_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if p_question is null or char_length(btrim(p_question)) not between 1 and 1200 then
    raise exception using errcode = '22023', message = 'Invalid question';
  end if;
  select r.user_id, r.kind, r.tier into v_reading_user, v_reading_kind, v_reading_tier
  from public.readings r where r.id = p_reading_id for update;
  if v_reading_user is null or v_reading_user <> v_user_id then
    raise exception using errcode = '42501', message = 'Reading not found';
  end if;
  if v_reading_tier <> 'pro' then
    raise exception using errcode = '42501', message = 'PRO reading required';
  end if;
  if v_reading_kind = 'dert' then
    if not exists (select 1 from public.subscriptions s where s.user_id = v_user_id and s.plan in ('fal','harita') and s.active_until > now()) then
      raise exception using errcode = '42501', message = 'Active PRO subscription required';
    end if;
  elsif v_reading_kind in ('tarot','kahve','katina','iskambil','ruya') then
    if not exists (select 1 from public.subscriptions s where s.user_id = v_user_id and s.plan = 'fal' and s.active_until > now()) then
      raise exception using errcode = '42501', message = 'Active Fal PRO subscription required';
    end if;
  else
    if not exists (select 1 from public.subscriptions s where s.user_id = v_user_id and s.plan = 'harita' and s.active_until > now()) then
      raise exception using errcode = '42501', message = 'Active Harita PRO subscription required';
    end if;
  end if;
  select count(*)::integer into v_used from public.reading_followups f
  where f.reading_id = p_reading_id and f.user_id = v_user_id;
  if v_used >= 3 then
    return jsonb_build_object('id', null, 'used', v_used, 'remaining', 0);
  end if;
  insert into public.reading_followups (reading_id, user_id, question)
  values (p_reading_id, v_user_id, btrim(p_question)) returning id into v_id;
  return jsonb_build_object('id', v_id, 'used', v_used + 1, 'remaining', 2 - v_used);
end;
$$;
revoke execute on function public.create_reading_followup(uuid, text) from public, anon;
grant execute on function public.create_reading_followup(uuid, text) to authenticated;
