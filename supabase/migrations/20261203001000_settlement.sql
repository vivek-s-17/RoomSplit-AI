-- Settlement engine and payment tracking (phase 7). Integer paise only. Clients never write settlement tables.
-- The engine lives in SQL so it reads the ledger and writes the result in one transaction, with no client-supplied totals.

-- Net position per member for one month: what they paid, what they owe, plus recorded adjustments.
create function public.settlement_ledger(p_room uuid, p_month date)
returns table (user_id uuid, paid_paise bigint, owed_paise bigint)
language sql stable security definer set search_path = '' as $$
  with m as (select date_trunc('month', p_month)::date as s, (date_trunc('month', p_month) + interval '1 month')::date as e),
  ex as (
    select e.id, e.paid_by, e.amount_paise from public.expenses e, m
    where e.room_id = p_room and e.deleted_at is null and e.expense_date >= m.s and e.expense_date < m.e
  ),
  paid as (select paid_by as u, sum(amount_paise)::bigint as p from ex group by paid_by),
  owed as (
    select ep.user_id as u, sum(ep.share_paise)::bigint as o
    from public.expense_participants ep join ex on ex.id = ep.expense_id group by ep.user_id
  ),
  adj as (
    select a.user_id as u,
           sum(greatest(a.delta_paise, 0))::bigint as p, sum(greatest(-a.delta_paise, 0))::bigint as o
    from public.settlement_adjustments a
    join public.monthly_settlements s on s.id = a.settlement_id, m
    where s.room_id = p_room and s.period_month = m.s group by a.user_id
  )
  select u, coalesce(sum(p), 0)::bigint, coalesce(sum(o), 0)::bigint
  from (
    select u, p, 0::bigint as o from paid
    union all select u, 0, o from owed
    union all select u, p, o from adj
  ) x group by u
$$;

create function public.settlement_input_hash(p_room uuid, p_month date) returns text
language sql stable security definer set search_path = '' as $$
  select md5(coalesce(string_agg(user_id::text || ':' || paid_paise || ':' || owed_paise, ',' order by user_id), ''))
  from public.settlement_ledger(p_room, p_month)
$$;

-- Admin prepares (or re-prepares) the draft for a month. Re-running replaces the draft and never touches a final one.
create function public.generate_settlement(p_room uuid, p_month date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_month  date := date_trunc('month', p_month)::date;
  v_id     uuid;
  v_status public.settlement_status;
  v_total  bigint;
  v_count  int;
  d        record;
  c        record;
  t        bigint;
begin
  perform public.require_user();
  if not public.is_room_admin(p_room) then raise exception 'admins only' using errcode = '42501'; end if;
  if v_month > date_trunc('month', current_date)::date then raise exception 'month has not started' using errcode = '22023'; end if;

  perform 1 from public.rooms where id = p_room for update;  -- serialises double clicks and the scheduled run

  select id, status into v_id, v_status from public.monthly_settlements where room_id = p_room and period_month = v_month;
  if found and v_status <> 'draft' then raise exception 'month is finalized' using errcode = 'P0001'; end if;

  drop table if exists pg_temp._bal;
  create temp table _bal (user_id uuid primary key, paid bigint not null, owed bigint not null, net bigint not null);
  insert into _bal select l.user_id, l.paid_paise, l.owed_paise, l.paid_paise - l.owed_paise from public.settlement_ledger(p_room, v_month) l;

  select count(*), coalesce(sum(paid), 0) into v_count, v_total from _bal;
  if v_count = 0 then raise exception 'no expenses in that month' using errcode = '22023'; end if;
  if (select sum(net) from _bal) <> 0 or (select sum(paid) from _bal) <> (select sum(owed) from _bal) then
    raise exception 'ledger does not balance' using errcode = 'XX001';  -- never persist a wrong settlement
  end if;

  if v_id is null then
    insert into public.monthly_settlements (room_id, period_month, status, total_paise, member_count, input_hash, generated_by)
    values (p_room, v_month, 'draft', v_total, v_count, public.settlement_input_hash(p_room, v_month), (select auth.uid()))
    returning id into v_id;
  else
    delete from public.settlement_transactions where settlement_id = v_id;
    delete from public.settlement_balances where settlement_id = v_id;
    update public.monthly_settlements set total_paise = v_total, member_count = v_count,
      input_hash = public.settlement_input_hash(p_room, v_month), generated_by = (select auth.uid()) where id = v_id;
  end if;

  insert into public.settlement_balances (settlement_id, user_id, paid_paise, owed_paise, net_paise)
  select v_id, user_id, paid, owed, net from _bal;

  -- Largest debtor pays largest creditor. Ties by user id. At most members - 1 transfers.
  loop
    select user_id, -net as amt into d from _bal where net < 0 order by net asc, user_id asc limit 1;
    exit when not found;
    select user_id, net as amt into c from _bal where net > 0 order by net desc, user_id asc limit 1;
    exit when not found;
    t := least(d.amt, c.amt);
    insert into public.settlement_transactions (settlement_id, from_user, to_user, amount_paise) values (v_id, d.user_id, c.user_id, t);
    update _bal set net = net + t where user_id = d.user_id;
    update _bal set net = net - t where user_id = c.user_id;
  end loop;

  perform public.write_audit(p_room, 'settlement.generate', 'settlement', v_id, jsonb_build_object('month', v_month));
  return v_id;
end $$;

-- Admin locks the month. Refused when expenses changed since the draft was made.
create function public.finalize_settlement(p_settlement uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.monthly_settlements%rowtype;
begin
  perform public.require_user();
  select * into s from public.monthly_settlements where id = p_settlement for update;
  if not found or not public.is_room_admin(s.room_id) then raise exception 'admins only' using errcode = '42501'; end if;
  if s.status <> 'draft' then raise exception 'already finalized' using errcode = 'P0001'; end if;
  if s.input_hash <> public.settlement_input_hash(s.room_id, s.period_month) then
    raise exception 'settlement is out of date, prepare it again' using errcode = 'P0001';
  end if;
  update public.monthly_settlements
  set status = case when exists (select 1 from public.settlement_transactions where settlement_id = s.id) then 'pending'::public.settlement_status else 'paid' end,
      finalized_by = (select auth.uid()), finalized_at = now()
  where id = s.id;
  perform public.write_audit(s.room_id, 'settlement.finalize', 'settlement', s.id, '{}');
end $$;

-- Internal: recompute one transfer's status from its payments, then the month's status from its transfers.
create function public.refresh_settlement_status(p_transaction uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.settlement_transactions%rowtype; v_conf bigint; v_open int; v_all int; v_done int; v_any bigint;
begin
  select * into t from public.settlement_transactions where id = p_transaction;
  select coalesce(sum(amount_paise) filter (where confirmed_at is not null), 0),
         count(*) filter (where confirmed_at is null)
  into v_conf, v_open from public.settlement_payments where transaction_id = p_transaction;
  update public.settlement_transactions set status =
    case when v_conf >= t.amount_paise then 'confirmed' when v_open > 0 then 'payer_marked' else 'pending' end::public.transfer_status
  where id = p_transaction;

  select count(*), count(*) filter (where status = 'confirmed') into v_all, v_done
  from public.settlement_transactions where settlement_id = t.settlement_id;
  select coalesce(sum(p.amount_paise), 0) into v_any from public.settlement_payments p
  join public.settlement_transactions x on x.id = p.transaction_id where x.settlement_id = t.settlement_id and p.confirmed_at is not null;
  update public.monthly_settlements set status =
    case when v_done = v_all then 'paid' when v_any > 0 then 'partially_paid' else 'pending' end::public.settlement_status
  where id = t.settlement_id and status <> 'draft' and status <> 'disputed';
end $$;

-- The payer says they sent money (all or part of a transfer). Nothing is confirmed until the receiver agrees.
create function public.mark_payment_sent(p_transaction uuid, p_amount_paise bigint, p_method text, p_upi_ref text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.settlement_transactions%rowtype; s public.monthly_settlements%rowtype; v_id uuid; v_ref text := nullif(btrim(p_upi_ref), '');
begin
  perform public.require_user();
  select * into t from public.settlement_transactions where id = p_transaction for update;
  if not found then raise exception 'transfer not found' using errcode = 'P0002'; end if;
  select * into s from public.monthly_settlements where id = t.settlement_id;
  if t.from_user <> (select auth.uid()) or not public.is_room_member(s.room_id) then raise exception 'not your payment' using errcode = '42501'; end if;
  if s.status in ('draft', 'paid') then raise exception 'settlement is not open for payments' using errcode = 'P0001'; end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'invalid amount' using errcode = '22023'; end if;
  if p_method not in ('upi', 'gpay', 'phonepe', 'paytm', 'cash', 'other') then raise exception 'invalid method' using errcode = '22023'; end if;
  if v_ref is not null and char_length(v_ref) > 64 then raise exception 'reference too long' using errcode = '22023'; end if;
  if p_amount_paise + coalesce((select sum(amount_paise) from public.settlement_payments where transaction_id = t.id), 0) > t.amount_paise then
    raise exception 'payments exceed the amount owed' using errcode = '22023';
  end if;
  insert into public.settlement_payments (transaction_id, amount_paise, method, upi_ref, marked_by)
  values (t.id, p_amount_paise, p_method, v_ref, (select auth.uid())) returning id into v_id;
  perform public.refresh_settlement_status(t.id);
  perform public.write_audit(s.room_id, 'payment.mark', 'payment', v_id, '{}');
  return v_id;
end $$;

-- The receiver (or an admin who is not the payer) confirms or rejects a marked payment.
create function public.confirm_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.settlement_payments%rowtype; t public.settlement_transactions%rowtype; s public.monthly_settlements%rowtype; v_me uuid;
begin
  v_me := public.require_user();
  select * into p from public.settlement_payments where id = p_payment for update;
  if not found then raise exception 'payment not found' using errcode = 'P0002'; end if;
  select * into t from public.settlement_transactions where id = p.transaction_id;
  select * into s from public.monthly_settlements where id = t.settlement_id;
  if v_me = t.from_user or not (v_me = t.to_user or public.is_room_admin(s.room_id)) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p.confirmed_at is not null then raise exception 'already confirmed' using errcode = 'P0001'; end if;
  update public.settlement_payments set confirmed_by = v_me, confirmed_at = now() where id = p.id;
  perform public.refresh_settlement_status(t.id);
  perform public.write_audit(s.room_id, 'payment.confirm', 'payment', p.id, '{}');
end $$;

create function public.reject_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.settlement_payments%rowtype; t public.settlement_transactions%rowtype; s public.monthly_settlements%rowtype; v_me uuid;
begin
  v_me := public.require_user();
  select * into p from public.settlement_payments where id = p_payment for update;
  if not found then raise exception 'payment not found' using errcode = 'P0002'; end if;
  select * into t from public.settlement_transactions where id = p.transaction_id;
  select * into s from public.monthly_settlements where id = t.settlement_id;
  if v_me = t.from_user or not (v_me = t.to_user or public.is_room_admin(s.room_id)) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p.confirmed_at is not null then raise exception 'already confirmed' using errcode = 'P0001'; end if;
  delete from public.settlement_payments where id = p.id;
  perform public.refresh_settlement_status(t.id);
  perform public.write_audit(s.room_id, 'payment.reject', 'payment', p.id, '{}');
end $$;

revoke all on function public.settlement_ledger(uuid, date), public.settlement_input_hash(uuid, date), public.refresh_settlement_status(uuid) from public, anon, authenticated;
revoke all on function public.generate_settlement(uuid, date), public.finalize_settlement(uuid),
  public.mark_payment_sent(uuid, bigint, text, text), public.confirm_payment(uuid), public.reject_payment(uuid) from public, anon, authenticated;
grant execute on function public.generate_settlement(uuid, date), public.finalize_settlement(uuid),
  public.mark_payment_sent(uuid, bigint, text, text), public.confirm_payment(uuid), public.reject_payment(uuid) to authenticated;
