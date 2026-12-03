-- In-app notifications and the room leaderboard (phase 8).
-- Notifications are written by triggers, so no RPC needed to change and clients still cannot insert them.
-- Push delivery (FCM) is not part of this migration.

create function public.rupee_text(p_paise bigint) returns text
language sql immutable set search_path = '' as $$
  select '₹' || (p_paise / 100)::text || '.' || lpad((p_paise % 100)::text, 2, '0')
$$;

-- Internal writer. p_group is one of settlement, payment, member. A user can switch a group off.
create function public.notify(p_user uuid, p_room uuid, p_group text, p_type text, p_title text, p_body text, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.user_preferences where user_id = p_user and (notifications ->> p_group) = 'false') then
    return;
  end if;
  insert into public.notifications (user_id, room_id, type, title, body, data)
  values (p_user, p_room, p_type, p_title, p_body, coalesce(p_data, '{}'));
end $$;

create function public.name_of(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select full_name from public.profiles where id = p_user), 'Someone')
$$;

-- Settlement made final: everyone in the room hears about it.
create function public.trg_settlement_final() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  if old.status = 'draft' and new.status <> 'draft' then
    for m in select user_id from public.room_members where room_id = new.room_id and status = 'active' loop
      perform public.notify(m.user_id, new.room_id, 'settlement', 'settlement_final',
        'Settlement ready for ' || to_char(new.period_month, 'FMMonth YYYY'),
        'See who pays whom.', jsonb_build_object('settlement_id', new.id, 'month', new.period_month));
    end loop;
  end if;
  return new;
end $$;
create trigger monthly_settlements_notify after update of status on public.monthly_settlements
  for each row execute function public.trg_settlement_final();

-- Payer marks a payment: the receiver is asked to confirm.
create function public.trg_payment_marked() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.settlement_transactions%rowtype; v_room uuid;
begin
  select * into t from public.settlement_transactions where id = new.transaction_id;
  select room_id into v_room from public.monthly_settlements where id = t.settlement_id;
  perform public.notify(t.to_user, v_room, 'payment', 'payment_marked',
    public.name_of(new.marked_by) || ' says they paid ' || public.rupee_text(new.amount_paise),
    'Confirm it when the money arrives.', jsonb_build_object('payment_id', new.id, 'settlement_id', t.settlement_id));
  return new;
end $$;
create trigger settlement_payments_marked after insert on public.settlement_payments
  for each row execute function public.trg_payment_marked();

-- Receiver confirms: the payer is told.
create function public.trg_payment_confirmed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.settlement_transactions%rowtype; v_room uuid;
begin
  if old.confirmed_at is null and new.confirmed_at is not null then
    select * into t from public.settlement_transactions where id = new.transaction_id;
    select room_id into v_room from public.monthly_settlements where id = t.settlement_id;
    perform public.notify(new.marked_by, v_room, 'payment', 'payment_confirmed',
      'Payment of ' || public.rupee_text(new.amount_paise) || ' confirmed',
      public.name_of(t.to_user) || ' confirmed it.', jsonb_build_object('payment_id', new.id, 'settlement_id', t.settlement_id));
  end if;
  return new;
end $$;
create trigger settlement_payments_confirmed after update of confirmed_at on public.settlement_payments
  for each row execute function public.trg_payment_confirmed();

-- Receiver rejects (the row is deleted): the payer is told.
create function public.trg_payment_rejected() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.settlement_transactions%rowtype; v_room uuid;
begin
  if old.confirmed_at is null then
    select * into t from public.settlement_transactions where id = old.transaction_id;
    select room_id into v_room from public.monthly_settlements where id = t.settlement_id;
    if v_room is not null then
      perform public.notify(old.marked_by, v_room, 'payment', 'payment_rejected',
        'Payment of ' || public.rupee_text(old.amount_paise) || ' was not confirmed',
        public.name_of(t.to_user) || ' did not receive it. Check and mark it again.', jsonb_build_object('settlement_id', t.settlement_id));
    end if;
  end if;
  return old;
end $$;
create trigger settlement_payments_rejected after delete on public.settlement_payments
  for each row execute function public.trg_payment_rejected();

-- Someone joins: admins are told.
create function public.trg_member_joined() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then
    for a in select user_id from public.room_members where room_id = new.room_id and status = 'active' and role = 'admin' and user_id <> new.user_id loop
      perform public.notify(a.user_id, new.room_id, 'member', 'member_joined',
        public.name_of(new.user_id) || ' joined the room', null, jsonb_build_object('user_id', new.user_id));
    end loop;
  end if;
  return new;
end $$;
create trigger room_members_notify after insert or update of status on public.room_members
  for each row execute function public.trg_member_joined();

-- Leaderboard for one month: facts only, ranked by the app. Empty when the room turned it off.
create function public.room_leaderboard(p_room uuid, p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_start date := date_trunc('month', p_month)::date; v_end date := (date_trunc('month', p_month) + interval '1 month')::date; v_out jsonb;
begin
  perform public.require_user();
  if not public.is_room_member(p_room) then raise exception 'not a member' using errcode = '42501'; end if;
  if not (select leaderboard_enabled from public.rooms where id = p_room) then return '[]'::jsonb; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', m.user_id, 'name', pr.full_name,
      'paid_paise', coalesce(p.paid, 0), 'expense_count', coalesce(p.n, 0), 'share_paise', coalesce(s.share, 0),
      -- share of money this person owed in earlier final settlements that is confirmed paid; null when they never owed
      'paid_back_ratio_pct', t.pct
    ) order by coalesce(p.paid, 0) desc, pr.full_name), '[]')
  into v_out
  from public.room_members m
  join public.profiles pr on pr.id = m.user_id
  left join (
    select paid_by, sum(amount_paise)::bigint as paid, count(*) as n from public.expenses
    where room_id = p_room and deleted_at is null and expense_date >= v_start and expense_date < v_end group by paid_by
  ) p on p.paid_by = m.user_id
  left join (
    select ep.user_id, sum(ep.share_paise)::bigint as share
    from public.expense_participants ep join public.expenses e on e.id = ep.expense_id
    where e.room_id = p_room and e.deleted_at is null and e.expense_date >= v_start and e.expense_date < v_end group by ep.user_id
  ) s on s.user_id = m.user_id
  left join (
    select x.from_user, (100 * sum(x.amount_paise) filter (where x.status = 'confirmed') / sum(x.amount_paise))::int as pct
    from public.settlement_transactions x join public.monthly_settlements ms on ms.id = x.settlement_id
    where ms.room_id = p_room and ms.status <> 'draft' group by x.from_user
  ) t on t.from_user = m.user_id
  where m.room_id = p_room and m.status = 'active';
  return v_out;
end $$;

revoke all on function public.rupee_text(bigint), public.notify(uuid, uuid, text, text, text, text, jsonb), public.name_of(uuid),
  public.trg_settlement_final(), public.trg_payment_marked(), public.trg_payment_confirmed(), public.trg_payment_rejected(), public.trg_member_joined()
  from public, anon, authenticated;
revoke all on function public.room_leaderboard(uuid, date) from public, anon, authenticated;
grant execute on function public.room_leaderboard(uuid, date) to authenticated;
