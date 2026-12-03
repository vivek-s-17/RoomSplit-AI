-- pgTAP: notifications and leaderboard (phase 8).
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
-- Carol turns off settlement notifications before she joins.
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select lives_ok($$insert into public.user_preferences (user_id, notifications) values ('c0000000-0000-0000-0000-000000000003', '{"settlement": false}')$$, 'user stores a preference');
select public.redeem_invitation(current_setting('t.code'));

-- joins
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select is((select count(*) from public.notifications where type = 'member_joined'), 2::bigint, 'admin is told about both joins');
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select is((select count(*) from public.notifications), 0::bigint, 'a plain member sees none of the admin notices');
select throws_ok($$insert into public.notifications (user_id, type, title) values ('b0000000-0000-0000-0000-000000000002', 'x', 'forged')$$, '42501', null, 'clients cannot create notifications');

-- ledger as in 06: Alice paid 3000, Bob 1500, equal shares of 1500
reset role;
select set_config('t.month', (date_trunc('month', now()) - interval '1 month')::date::text, true);
insert into public.expenses (room_id, name, amount_paise, category, expense_date, paid_by, created_by, idempotency_key) values
  (current_setting('t.room')::uuid, 'Rent', 300000, 'rent',      current_setting('t.month')::date + 2, 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', gen_random_uuid()),
  (current_setting('t.room')::uuid, 'Food', 150000, 'groceries', current_setting('t.month')::date + 3, 'b0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', gen_random_uuid());
insert into public.expense_participants (expense_id, user_id, share_paise)
  select e.id, u, e.amount_paise / 3 from public.expenses e, unnest(array['a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000003']::uuid[]) u;

-- leaderboard before any settlement
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select set_config('t.lb', public.room_leaderboard(current_setting('t.room')::uuid, current_setting('t.month')::date)::text, true);
select is(jsonb_array_length(current_setting('t.lb')::jsonb), 3, 'three members listed');
select is(current_setting('t.lb')::jsonb #>> '{0,name}', 'Alice Test', 'top payer first');
select is((current_setting('t.lb')::jsonb #>> '{0,paid_paise}')::bigint, 300000::bigint, 'paid total');
select is((current_setting('t.lb')::jsonb #>> '{1,expense_count}')::bigint, 1::bigint, 'expense count');
select is(current_setting('t.lb')::jsonb #>> '{2,paid_back_ratio_pct}', null, 'nothing owed yet, no ratio');
select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
select throws_ok(format($$select public.room_leaderboard(%L, %L)$$, current_setting('t.room'), current_setting('t.month')), '42501', null, 'outsider refused');

-- finalize: settlement notices go to everyone who has not opted out
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select set_config('t.s', public.generate_settlement(current_setting('t.room')::uuid, current_setting('t.month')::date)::text, true);
select is((select count(*) from public.notifications where type = 'settlement_final'), 0::bigint, 'a draft sends nothing');
select public.finalize_settlement(current_setting('t.s')::uuid);
select is((select count(*) from public.notifications where type = 'settlement_final'), 1::bigint, 'alice got the settlement notice');
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select is((select count(*) from public.notifications where type = 'settlement_final'), 1::bigint, 'bob got it');
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select is((select count(*) from public.notifications where type = 'settlement_final'), 0::bigint, 'carol opted out, got nothing');

-- payments
select set_config('t.tx', (select id::text from public.settlement_transactions where settlement_id = current_setting('t.s')::uuid), true);
select set_config('t.p1', public.mark_payment_sent(current_setting('t.tx')::uuid, 100000, 'upi')::text, true);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select is((select count(*) from public.notifications where type = 'payment_marked'), 1::bigint, 'receiver is asked to confirm');
select is((select body from public.notifications where type = 'payment_marked'), 'Confirm it when the money arrives.', 'body');
select is((select title from public.notifications where type = 'payment_marked'), 'Carol Rao says they paid ₹1000.00', 'title uses the amount');
select public.reject_payment(current_setting('t.p1')::uuid);
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select is((select count(*) from public.notifications where type = 'payment_rejected'), 1::bigint, 'payer hears about the rejection');
select set_config('t.p2', public.mark_payment_sent(current_setting('t.tx')::uuid, 150000, 'cash')::text, true);
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.confirm_payment(current_setting('t.p2')::uuid);
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select is((select count(*) from public.notifications where type = 'payment_confirmed'), 1::bigint, 'payer hears about the confirmation');

-- read marking is own-only and only read_at
select lives_ok($$update public.notifications set read_at = now() where read_at is null$$, 'user marks own notifications read');
select is((select count(*) from public.notifications where read_at is null), 0::bigint, 'all read');
select throws_ok($$update public.notifications set title = 'edited'$$, '42501', null, 'title cannot be edited');

-- leaderboard after the settlement is paid
select set_config('t.lb', public.room_leaderboard(current_setting('t.room')::uuid, current_setting('t.month')::date)::text, true);
select is(
  (select (e ->> 'paid_back_ratio_pct')::int from jsonb_array_elements(current_setting('t.lb')::jsonb) e where e ->> 'name' = 'Carol Rao'),
  100, 'debtor has paid back in full');

-- the room can switch it off
reset role;
update public.rooms set leaderboard_enabled = false where id = current_setting('t.room')::uuid;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select is(jsonb_array_length(public.room_leaderboard(current_setting('t.room')::uuid, current_setting('t.month')::date)), 0, 'disabled room returns an empty board');

select * from finish();
rollback;
