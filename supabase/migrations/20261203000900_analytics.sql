-- Analytics and budgets (phase 6). All money is summed here, in integer paise. The app only draws it.

-- One call returns everything the analytics screen needs for one month.
create function public.room_analytics(p_room uuid, p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user  uuid := public.require_user();
  v_start date := date_trunc('month', p_month)::date;
  v_end   date := (date_trunc('month', p_month) + interval '1 month')::date;  -- exclusive
  v_out   jsonb;
begin
  if not public.is_room_member(p_room) then
    raise exception 'not a member' using errcode = '42501';
  end if;

  with e as (
    select * from public.expenses where room_id = p_room and deleted_at is null
  ),
  cur as (select * from e where expense_date >= v_start and expense_date < v_end),
  months as (
    select generate_series(v_start - interval '5 months', v_start, interval '1 month')::date as m
  ),
  trend as (
    select m.m, coalesce(sum(e.amount_paise), 0)::bigint as total
    from months m left join e on e.expense_date >= m.m and e.expense_date < (m.m + interval '1 month')::date
    group by m.m order by m.m
  ),
  by_cat as (
    select category, sum(amount_paise)::bigint as paise, count(*) as n from cur group by category
  ),
  paid as (select paid_by as user_id, sum(amount_paise)::bigint as paise from cur group by paid_by),
  share as (
    select p.user_id, sum(p.share_paise)::bigint as paise
    from public.expense_participants p join cur on cur.id = p.expense_id group by p.user_id
  ),
  people as (
    select m.user_id, pr.full_name, coalesce(paid.paise, 0) as paid, coalesce(share.paise, 0) as share
    from public.room_members m
    join public.profiles pr on pr.id = m.user_id
    left join paid on paid.user_id = m.user_id
    left join share on share.user_id = m.user_id
    where m.room_id = p_room and m.status = 'active'
  ),
  prev3 as (
    -- last three full months before the selected one, per category, for budget suggestions
    select category, sum(amount_paise)::bigint as paise
    from e where expense_date >= (v_start - interval '3 months')::date and expense_date < v_start
    group by category
  ),
  bud as (
    select b.id, b.category, b.amount_paise,
           coalesce((select sum(amount_paise) from cur where b.category is null or cur.category = b.category), 0)::bigint as spent
    from public.budgets b where b.room_id = p_room and b.period_month = v_start
  )
  select jsonb_build_object(
    'month', v_start,
    'total_paise', coalesce((select sum(amount_paise) from cur), 0),
    'count', (select count(*) from cur),
    'prev_total_paise', coalesce((select total from trend where m = (v_start - interval '1 month')::date), 0),
    'trend', coalesce((select jsonb_agg(jsonb_build_object('month', m, 'total_paise', total) order by m) from trend), '[]'),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('category', category, 'paise', paise, 'count', n) order by paise desc, category) from by_cat), '[]'),
    'people', coalesce((select jsonb_agg(jsonb_build_object('user_id', user_id, 'name', full_name, 'paid_paise', paid, 'share_paise', share) order by paid desc, full_name) from people), '[]'),
    'biggest', (select jsonb_build_object('id', id, 'name', name, 'amount_paise', amount_paise, 'category', category, 'date', expense_date)
                from cur order by amount_paise desc, id limit 1),
    'budgets', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'category', category, 'amount_paise', amount_paise, 'spent_paise', spent)
                                          order by category nulls first) from bud), '[]'),
    -- suggestion = monthly average of the previous three months, rounded up to the next 100 rupees
    'suggestions', coalesce((select jsonb_agg(jsonb_build_object('category', category,
                     'amount_paise', (ceil(paise / 3.0 / 10000.0) * 10000)::bigint) order by category) from prev3), '[]'),
    'suggestion_total_paise', coalesce((select (ceil(sum(paise) / 3.0 / 10000.0) * 10000)::bigint from prev3), 0),
    'me', v_user
  ) into v_out;
  return v_out;
end $$;

-- Admins set or replace a budget. p_category null means the whole room.
create function public.set_budget(p_room uuid, p_category public.expense_category, p_month date, p_amount_paise bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_month date := date_trunc('month', p_month)::date;
begin
  perform public.require_user();
  if not public.is_room_admin(p_room) then
    raise exception 'admins only' using errcode = '42501';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 10000000000 then
    raise exception 'invalid amount' using errcode = '22023';
  end if;
  insert into public.budgets (room_id, category, period_month, amount_paise)
  values (p_room, p_category, v_month, p_amount_paise)
  on conflict (room_id, category, period_month) do update set amount_paise = excluded.amount_paise;
  perform public.write_audit(p_room, 'budget.set', 'budget', null, '{}');
end $$;

create function public.clear_budget(p_room uuid, p_category public.expense_category, p_month date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_user();
  if not public.is_room_admin(p_room) then
    raise exception 'admins only' using errcode = '42501';
  end if;
  delete from public.budgets
  where room_id = p_room and period_month = date_trunc('month', p_month)::date and category is not distinct from p_category;
  if not found then raise exception 'budget not found' using errcode = 'P0002'; end if;
  perform public.write_audit(p_room, 'budget.clear', 'budget', null, '{}');
end $$;

revoke all on function public.room_analytics(uuid, date), public.set_budget(uuid, public.expense_category, date, bigint),
  public.clear_budget(uuid, public.expense_category, date) from public, anon, authenticated;
grant execute on function public.room_analytics(uuid, date), public.set_budget(uuid, public.expense_category, date, bigint),
  public.clear_budget(uuid, public.expense_category, date) to authenticated;

-- Budgets are written only through the two functions above.
revoke insert, update, delete on public.budgets from authenticated;
drop policy budgets_admin_write on public.budgets;
