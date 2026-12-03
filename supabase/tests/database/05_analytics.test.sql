-- pgTAP: analytics and budgets (phase 6). Ground truth is plain SQL over the same rows.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'alice@test.local', '{"full_name":"Alice Test"}'),
  ('b0000000-0000-0000-0000-000000000002', 'bob@test.local', '{"full_name":"Bob Shah"}'),
  ('d0000000-0000-0000-0000-000000000004', 'dave@test.local', '{"full_name":"Dave Out"}');

create function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
grant execute on function pg_temp.as_user(uuid) to public;

select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select set_config('t.room', public.create_room('Flat')::text, true);
select set_config('t.code', public.create_invitation(current_setting('t.room')::uuid), true);
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select public.redeem_invitation(current_setting('t.code'));

-- Seed as the table owner so dates can sit in earlier months.
reset role;
insert into public.expenses (room_id, name, amount_paise, category, expense_date, paid_by, created_by, idempotency_key) values
  (current_setting('t.room')::uuid, 'Veg',   30000, 'groceries',   date_trunc('month', now())::date + 1, 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', gen_random_uuid()),
  (current_setting('t.room')::uuid, 'Power', 90001, 'electricity', date_trunc('month', now())::date + 2, 'b0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', gen_random_uuid()),
  (current_setting('t.room')::uuid, 'Old',   60000, 'groceries',   (date_trunc('month', now()) - interval '1 month')::date + 3, 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', gen_random_uuid()),
  (current_setting('t.room')::uuid, 'Gone',  99999, 'others',      date_trunc('month', now())::date + 1, 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', gen_random_uuid());
update public.expenses set deleted_at = now(), deleted_by = created_by where name = 'Gone';
insert into public.expense_participants (expense_id, user_id, share_paise)
  select id, 'a0000000-0000-0000-0000-000000000001', amount_paise / 2 + amount_paise % 2 from public.expenses where name in ('Veg', 'Power');
insert into public.expense_participants (expense_id, user_id, share_paise)
  select id, 'b0000000-0000-0000-0000-000000000002', amount_paise / 2 from public.expenses where name in ('Veg', 'Power');

select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select set_config('t.a', public.room_analytics(current_setting('t.room')::uuid, now()::date)::text, true);

select is((current_setting('t.a')::jsonb ->> 'total_paise')::bigint, 120001::bigint, 'month total ignores deleted and other months');
select is((current_setting('t.a')::jsonb ->> 'prev_total_paise')::bigint, 60000::bigint, 'previous month total');
select is(jsonb_array_length(current_setting('t.a')::jsonb -> 'trend'), 6, 'six trend months');
select is((current_setting('t.a')::jsonb #>> '{trend,5,total_paise}')::bigint, 120001::bigint, 'last trend point is this month');
select is((current_setting('t.a')::jsonb #>> '{categories,0,category}'), 'electricity', 'top category first');
select is((current_setting('t.a')::jsonb #>> '{biggest,name}'), 'Power', 'biggest expense');
select is(
  (select sum((p ->> 'paid_paise')::bigint)::bigint from jsonb_array_elements(current_setting('t.a')::jsonb -> 'people') p), 120001::bigint,
  'paid by people sums to total');
select is(
  (select sum((p ->> 'share_paise')::bigint)::bigint from jsonb_array_elements(current_setting('t.a')::jsonb -> 'people') p), 120001::bigint,
  'shares sum to total');
-- three previous months hold 60000 groceries: 60000 / 3 = 20000, rounded up to the next 10000 = 20000
select is((current_setting('t.a')::jsonb #>> '{suggestions,0,amount_paise}')::bigint, 20000::bigint, 'suggestion is the 3-month average rounded up to 100 rupees');

-- budgets
select lives_ok(format($$select public.set_budget(%L, 'groceries', now()::date, 50000)$$, current_setting('t.room')), 'admin sets a category budget');
select lives_ok(format($$select public.set_budget(%L, null, now()::date, 200000)$$, current_setting('t.room')), 'admin sets a room budget');
select lives_ok(format($$select public.set_budget(%L, 'groceries', now()::date, 40000)$$, current_setting('t.room')), 'setting again replaces');
select is((select count(*) from public.budgets), 2::bigint, 'two budgets, no duplicate');
select is(
  (select (b ->> 'spent_paise')::bigint from jsonb_array_elements(public.room_analytics(current_setting('t.room')::uuid, now()::date) -> 'budgets') b where b ->> 'category' = 'groceries'),
  30000::bigint, 'category budget spent');
select is(
  (select (b ->> 'spent_paise')::bigint from jsonb_array_elements(public.room_analytics(current_setting('t.room')::uuid, now()::date) -> 'budgets') b where b ->> 'category' is null),
  120001::bigint, 'room budget spent');
select throws_ok(format($$select public.set_budget(%L, 'groceries', now()::date, 0)$$, current_setting('t.room')), '22023', null, 'zero refused');
select throws_ok(format($$insert into public.budgets (room_id, period_month, amount_paise) values (%L, date_trunc('month', now())::date, 5)$$, current_setting('t.room')), '42501', null, 'no direct writes');

-- members read, only admins write, outsiders see nothing
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select lives_ok(format($$select public.room_analytics(%L, now()::date)$$, current_setting('t.room')), 'member reads analytics');
select is((select count(*) from public.budgets), 2::bigint, 'member reads budgets');
select throws_ok(format($$select public.set_budget(%L, 'rent', now()::date, 1000)$$, current_setting('t.room')), '42501', null, 'member cannot set a budget');
select throws_ok(format($$select public.clear_budget(%L, 'groceries', now()::date)$$, current_setting('t.room')), '42501', null, 'member cannot clear a budget');

select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
select throws_ok(format($$select public.room_analytics(%L, now()::date)$$, current_setting('t.room')), '42501', null, 'outsider refused');
select is((select count(*) from public.budgets), 0::bigint, 'outsider reads no budgets');

select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select lives_ok(format($$select public.clear_budget(%L, 'groceries', now()::date)$$, current_setting('t.room')), 'admin clears');
select throws_ok(format($$select public.clear_budget(%L, 'groceries', now()::date)$$, current_setting('t.room')), 'P0002', null, 'clearing a missing budget is reported');

select * from finish();
rollback;
