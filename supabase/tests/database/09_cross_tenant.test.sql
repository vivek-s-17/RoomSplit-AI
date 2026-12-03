-- pgTAP: a signed-in user from another room can read nothing and change nothing in this room.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'alice@test.local', '{"full_name":"Alice Test"}'),
  ('b0000000-0000-0000-0000-000000000002', 'bob@test.local', '{"full_name":"Bob Shah"}'),
  ('e0000000-0000-0000-0000-000000000005', 'eve@test.local', '{"full_name":"Eve Other"}');

create function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
grant execute on function pg_temp.as_user(uuid) to public;

-- Returns the SQLSTATE a statement fails with, or 'ok'.
create function pg_temp.code_of(q text) returns text language plpgsql as $$
begin execute q; return 'ok'; exception when others then return sqlstate; end $$;
grant execute on function pg_temp.code_of(text) to public;

-- Room A: Alice (admin) and Bob. Room B: Eve alone.
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select set_config('t.a', public.create_room('Room A')::text, true);
select set_config('t.code', public.create_invitation(current_setting('t.a')::uuid), true);
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select public.redeem_invitation(current_setting('t.code'));
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select public.add_member_alias(current_setting('t.a')::uuid, 'Ali');
select public.set_budget(current_setting('t.a')::uuid, 'rent', current_date, 100000);
select set_config('t.exp', public.save_expense(current_setting('t.a')::uuid, gen_random_uuid(), null, 'Groceries', 20000, 'groceries', null, current_date,
  'a0000000-0000-0000-0000-000000000001', null, 'voice', array['a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002']::uuid[])::text, true);
select set_config('t.s', public.generate_settlement(current_setting('t.a')::uuid, current_date)::text, true);
select pg_temp.as_user('e0000000-0000-0000-0000-000000000005');
select set_config('t.b', public.create_room('Room B')::text, true);

-- Eve reads none of Room A's data.
select is((select count(*) from public.expenses where room_id = current_setting('t.a')::uuid), 0::bigint, 'expenses hidden');
select is((select count(*) from public.expense_participants), 0::bigint, 'participants hidden');
select is((select count(*) from public.room_members where room_id = current_setting('t.a')::uuid), 0::bigint, 'members hidden');
select is((select count(*) from public.rooms where id = current_setting('t.a')::uuid), 0::bigint, 'room hidden');
select is((select count(*) from public.budgets), 0::bigint, 'budgets hidden');
select is((select count(*) from public.member_aliases), 0::bigint, 'nicknames hidden');
select is((select count(*) from public.monthly_settlements), 0::bigint, 'settlements hidden');
select is((select count(*) from public.settlement_balances), 0::bigint, 'balances hidden');
select is((select count(*) from public.settlement_transactions), 0::bigint, 'transfers hidden');
select is((select count(*) from public.audit_logs where room_id = current_setting('t.a')::uuid), 0::bigint, 'audit log hidden');
select is((select count(*) from public.room_invitations), 0::bigint, 'invitations hidden');

-- Eve cannot call any room-scoped function on Room A. Each must fail with 42501 (not a member or not an admin).
select is(pg_temp.code_of(format($$select public.room_analytics(%L, current_date)$$, current_setting('t.a'))), '42501', 'analytics');
select is(pg_temp.code_of(format($$select public.room_leaderboard(%L, current_date)$$, current_setting('t.a'))), '42501', 'leaderboard');
select is(pg_temp.code_of(format($$select public.create_invitation(%L)$$, current_setting('t.a'))), '42501', 'create invitation');
select is(pg_temp.code_of(format($$select public.set_member_role(%L, 'b0000000-0000-0000-0000-000000000002', 'admin')$$, current_setting('t.a'))), '42501', 'set role');
select is(pg_temp.code_of(format($$select public.remove_member(%L, 'b0000000-0000-0000-0000-000000000002')$$, current_setting('t.a'))), '42501', 'remove member');
select is(pg_temp.code_of(format($$select public.set_budget(%L, 'rent', current_date, 5)$$, current_setting('t.a'))), '42501', 'set budget');
select is(pg_temp.code_of(format($$select public.clear_budget(%L, 'rent', current_date)$$, current_setting('t.a'))), '42501', 'clear budget');
select is(pg_temp.code_of(format($$select public.generate_settlement(%L, current_date)$$, current_setting('t.a'))), '42501', 'generate settlement');
select is(pg_temp.code_of(format($$select public.finalize_settlement(%L)$$, current_setting('t.s'))), '42501', 'finalize settlement');
select is(pg_temp.code_of(format($$select public.add_member_alias(%L, 'Hacker')$$, current_setting('t.a'))), '42501', 'add nickname');
select is(pg_temp.code_of(format($$select public.delete_expense(%L)$$, current_setting('t.exp'))), '42501', 'delete expense');
select is(pg_temp.code_of(format($$select public.save_expense(%L, gen_random_uuid(), null, 'X', 100, 'others', null, current_date, 'e0000000-0000-0000-0000-000000000005', null, 'voice', array['e0000000-0000-0000-0000-000000000005']::uuid[])$$, current_setting('t.a'))), '42501', 'save expense');
select is(pg_temp.code_of(format($$select public.save_expense_auto(%L, gen_random_uuid(), 'X', 100, 'others', null, current_date, 'e0000000-0000-0000-0000-000000000005', null, 'voice', array['e0000000-0000-0000-0000-000000000005']::uuid[])$$, current_setting('t.a'))), '42501', 'auto save');
select is(pg_temp.code_of(format($$select public.find_duplicate_expense(%L, 20000, current_date, 'a0000000-0000-0000-0000-000000000001', 'Groceries', null, null)$$, current_setting('t.a'))), '42501', 'duplicate probe');
select ok(pg_temp.code_of(format($$select public.restore_expense(%L)$$, current_setting('t.exp'))) in ('42501', 'P0002'), 'restore expense is refused (not found counts: the expense is not deleted)');
select is(pg_temp.code_of(format($$select public.reject_auto_expense(%L)$$, current_setting('t.exp'))), '42501', 'reject auto expense');

-- Eve cannot move her own data into Room A by writing tables directly.
select is(pg_temp.code_of(format($$insert into public.expense_items (expense_id, name, quantity, price_paise, kind) values (%L, 'x', 1, 100, 'item')$$, current_setting('t.exp'))), '42501', 'no items on a foreign expense');
select is(pg_temp.code_of($$update public.rooms set name = 'pwned'$$), 'ok', 'update runs but touches only her own room');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select is((select name from public.rooms where id = current_setting('t.a')::uuid), 'Room A', 'Room A name unchanged');

-- A member (Bob) cannot do admin things.
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select is(pg_temp.code_of(format($$select public.create_invitation(%L)$$, current_setting('t.a'))), '42501', 'member cannot invite');
select is(pg_temp.code_of(format($$select public.generate_settlement(%L, current_date)$$, current_setting('t.a'))), '42501', 'member cannot generate');
select is(pg_temp.code_of(format($$select public.remove_member(%L, 'a0000000-0000-0000-0000-000000000001')$$, current_setting('t.a'))), '42501', 'member cannot remove the admin');

select * from finish();
rollback;
