-- pgTAP: settlement engine and payment tracking (phase 7).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'alice@test.local', '{"full_name":"Alice Test"}'),
  ('b0000000-0000-0000-0000-000000000002', 'bob@test.local', '{"full_name":"Bob Shah"}'),
  ('c0000000-0000-0000-0000-000000000003', 'carol@test.local', '{"full_name":"Carol Rao"}'),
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
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select set_config('t.code', public.create_invitation(current_setting('t.room')::uuid), true);
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select public.redeem_invitation(current_setting('t.code'));

-- Seed as owner so dates can sit in the previous month. Alice paid 3000, Bob 1500, Carol 0, three equal shares of 1500.
reset role;
select set_config('t.month', (date_trunc('month', now()) - interval '1 month')::date::text, true);
insert into public.expenses (room_id, name, amount_paise, category, expense_date, paid_by, created_by, idempotency_key) values
  (current_setting('t.room')::uuid, 'Rent',  300000, 'rent',      current_setting('t.month')::date + 2, 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', gen_random_uuid()),
  (current_setting('t.room')::uuid, 'Food',  150000, 'groceries', current_setting('t.month')::date + 3, 'b0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', gen_random_uuid());
insert into public.expense_participants (expense_id, user_id, share_paise)
  select e.id, u, e.amount_paise / 3 from public.expenses e, unnest(array['a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000003']::uuid[]) u;

-- UPI ids can be saved (the first version of the check rejected every value)
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select lives_ok($$update public.profiles set upi_id = 'alice@okbank' where id = 'a0000000-0000-0000-0000-000000000001'$$, 'a valid UPI id is saved');
select throws_ok($$update public.profiles set upi_id = 'not a upi id' where id = 'a0000000-0000-0000-0000-000000000001'$$, '23514', null, 'a bad UPI id is refused');

-- permissions
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.generate_settlement(%L, %L)$$, current_setting('t.room'), current_setting('t.month')), '42501', null, 'member cannot generate');
select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
select throws_ok(format($$select public.generate_settlement(%L, %L)$$, current_setting('t.room'), current_setting('t.month')), '42501', null, 'outsider cannot generate');

select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select throws_ok(format($$select public.generate_settlement(%L, (current_date + interval '40 days')::date)$$, current_setting('t.room')), '22023', null, 'future month refused');
select throws_ok(format($$select public.generate_settlement(%L, (current_date - interval '3 years')::date)$$, current_setting('t.room')), '22023', null, 'empty month refused');

select set_config('t.s', public.generate_settlement(current_setting('t.room')::uuid, current_setting('t.month')::date)::text, true);
select is((select status::text from public.monthly_settlements where id = current_setting('t.s')::uuid), 'draft', 'starts as draft');
select is((select total_paise from public.monthly_settlements where id = current_setting('t.s')::uuid), 450000::bigint, 'total');
select is((select sum(net_paise)::bigint from public.settlement_balances where settlement_id = current_setting('t.s')::uuid), 0::bigint, 'nets sum to zero');
select is((select count(*) from public.settlement_transactions where settlement_id = current_setting('t.s')::uuid), 1::bigint, 'brief example: one transfer');
select results_eq(
  format($$select from_user, to_user, amount_paise from public.settlement_transactions where settlement_id = %L$$, current_setting('t.s')),
  $$values ('c0000000-0000-0000-0000-000000000003'::uuid, 'a0000000-0000-0000-0000-000000000001'::uuid, 150000::bigint)$$,
  'Carol pays Alice 1500');

-- re-run replaces the draft, same id, same result
select is(public.generate_settlement(current_setting('t.room')::uuid, current_setting('t.month')::date)::text, current_setting('t.s'), 'regenerate keeps the draft id');
select is((select count(*) from public.settlement_transactions where settlement_id = current_setting('t.s')::uuid), 1::bigint, 'no duplicate transfers after re-run');

-- payments are closed until finalized
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select throws_ok(format($$select public.mark_payment_sent(%L, 150000, 'upi')$$, (select id::text from public.settlement_transactions where settlement_id = current_setting('t.s')::uuid)),
  'P0001', null, 'no payments on a draft');

-- stale draft cannot be finalized
reset role;
insert into public.expenses (room_id, name, amount_paise, category, expense_date, paid_by, created_by, idempotency_key)
  values (current_setting('t.room')::uuid, 'Late', 10000, 'others', current_setting('t.month')::date + 4, 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', gen_random_uuid());
insert into public.expense_participants (expense_id, user_id, share_paise) select id, 'a0000000-0000-0000-0000-000000000001', 10000 from public.expenses where name = 'Late';
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.finalize_settlement(%L)$$, current_setting('t.s')), '42501', null, 'member cannot finalize');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select throws_ok(format($$select public.finalize_settlement(%L)$$, current_setting('t.s')), 'P0001', null, 'out-of-date draft refused');
-- remove the late expense again and finalize
reset role;
delete from public.expenses where name = 'Late';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select lives_ok(format($$select public.finalize_settlement(%L)$$, current_setting('t.s')), 'admin finalizes');
select is((select status::text from public.monthly_settlements where id = current_setting('t.s')::uuid), 'pending', 'pending after finalize');
select throws_ok(format($$select public.finalize_settlement(%L)$$, current_setting('t.s')), 'P0001', null, 'cannot finalize twice');
select throws_ok(format($$select public.generate_settlement(%L, %L)$$, current_setting('t.room'), current_setting('t.month')), 'P0001', null, 'final month cannot be regenerated');

-- month is locked for expenses
select throws_ok(
  format($$select public.save_expense(%L, gen_random_uuid(), null, 'Late', 5000, 'others', null, %L::date, 'a0000000-0000-0000-0000-000000000001', null, 'voice', array['a0000000-0000-0000-0000-000000000001']::uuid[])$$,
    current_setting('t.room'), (current_setting('t.month')::date + 6)::text), 'P0001', null, 'expense in a final month refused');

-- payments
select set_config('t.tx', (select id::text from public.settlement_transactions where settlement_id = current_setting('t.s')::uuid), true);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select throws_ok(format($$select public.mark_payment_sent(%L, 100, 'upi')$$, current_setting('t.tx')), '42501', null, 'only the payer marks a payment');
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select throws_ok(format($$select public.mark_payment_sent(%L, 0, 'upi')$$, current_setting('t.tx')), '22023', null, 'zero refused');
select throws_ok(format($$select public.mark_payment_sent(%L, 100, 'bitcoin')$$, current_setting('t.tx')), '22023', null, 'unknown method refused');
select throws_ok(format($$select public.mark_payment_sent(%L, 150001, 'upi')$$, current_setting('t.tx')), '22023', null, 'more than owed refused');
select set_config('t.p1', public.mark_payment_sent(current_setting('t.tx')::uuid, 100000, 'upi', 'REF123')::text, true);
select is((select status::text from public.settlement_transactions where id = current_setting('t.tx')::uuid), 'payer_marked', 'marked, awaiting confirmation');
select throws_ok(format($$select public.mark_payment_sent(%L, 50001, 'cash')$$, current_setting('t.tx')), '22023', null, 'second part cannot push the total over');
select throws_ok(format($$select public.confirm_payment(%L)$$, current_setting('t.p1')), '42501', null, 'payer cannot confirm own payment');

select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.confirm_payment(%L)$$, current_setting('t.p1')), '42501', null, 'a bystander cannot confirm');
select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
select is((select count(*) from public.settlement_payments), 0::bigint, 'outsider sees no payments');

-- receiver rejects the first mark, payer marks again, receiver confirms in two parts
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select lives_ok(format($$select public.reject_payment(%L)$$, current_setting('t.p1')), 'receiver rejects');
select is((select status::text from public.settlement_transactions where id = current_setting('t.tx')::uuid), 'pending', 'back to pending after reject');
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select set_config('t.p2', public.mark_payment_sent(current_setting('t.tx')::uuid, 100000, 'cash')::text, true);
select set_config('t.p3', public.mark_payment_sent(current_setting('t.tx')::uuid, 50000, 'gpay', 'G456')::text, true);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select lives_ok(format($$select public.confirm_payment(%L)$$, current_setting('t.p2')), 'receiver confirms the first part');
select is((select status::text from public.settlement_transactions where id = current_setting('t.tx')::uuid), 'payer_marked', 'second part still waiting');
select is((select status::text from public.monthly_settlements where id = current_setting('t.s')::uuid), 'partially_paid', 'month partially paid');
select throws_ok(format($$select public.confirm_payment(%L)$$, current_setting('t.p2')), 'P0001', null, 'cannot confirm twice');
select lives_ok(format($$select public.confirm_payment(%L)$$, current_setting('t.p3')), 'receiver confirms the rest');
select is((select status::text from public.settlement_transactions where id = current_setting('t.tx')::uuid), 'confirmed', 'transfer confirmed');
select is((select status::text from public.monthly_settlements where id = current_setting('t.s')::uuid), 'paid', 'month paid');
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select throws_ok(format($$select public.mark_payment_sent(%L, 1, 'upi')$$, current_setting('t.tx')), 'P0001', null, 'no payments after paid');

-- rounding: 100 paise over three people (34, 33, 33), paid by Bob, two months back
reset role;
select set_config('t.m2', (date_trunc('month', now()) - interval '2 months')::date::text, true);
insert into public.expenses (room_id, name, amount_paise, category, expense_date, paid_by, created_by, idempotency_key)
  values (current_setting('t.room')::uuid, 'Tiny', 100, 'others', current_setting('t.m2')::date + 1, 'b0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', gen_random_uuid());
insert into public.expense_participants (expense_id, user_id, share_paise)
  select e.id, v.u, v.s from public.expenses e, (values ('a0000000-0000-0000-0000-000000000001'::uuid, 34), ('b0000000-0000-0000-0000-000000000002'::uuid, 33), ('c0000000-0000-0000-0000-000000000003'::uuid, 33)) v(u, s) where e.name = 'Tiny';
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select set_config('t.s2', public.generate_settlement(current_setting('t.room')::uuid, current_setting('t.m2')::date)::text, true);
select is((select count(*) from public.settlement_transactions where settlement_id = current_setting('t.s2')::uuid), 2::bigint, 'two debtors, two transfers');
select is((select sum(amount_paise)::bigint from public.settlement_transactions where settlement_id = current_setting('t.s2')::uuid), 67::bigint, 'transfers add up to what the payer is owed');
select is((select sum(net_paise)::bigint from public.settlement_balances where settlement_id = current_setting('t.s2')::uuid), 0::bigint, 'rounding case balances');
select is((select count(*) from public.monthly_settlements where room_id = current_setting('t.room')::uuid), 2::bigint, 'history keeps both months');


select * from finish();
rollback;
