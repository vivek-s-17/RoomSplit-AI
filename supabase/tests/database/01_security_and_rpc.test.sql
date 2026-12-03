-- pgTAP: RLS, RPC rules, invitations, expenses, storage. Run: npm run db:test
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ------------------------------------------------------------ fixtures
-- alice: admin of room1. bob, carol: members of room1. dave: separate user with room2. erin: no rooms.
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'alice@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'bob@test.local'),
  ('c0000000-0000-0000-0000-000000000003', 'carol@test.local'),
  ('d0000000-0000-0000-0000-000000000004', 'dave@test.local'),
  ('e0000000-0000-0000-0000-000000000005', 'erin@test.local');

create function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
grant execute on function pg_temp.as_user(uuid) to public;

select ok((select count(*) = 5 from public.profiles where id::text ~ '^[a-e]0000000-'), 'profile rows are created for new auth users');

-- ------------------------------------------------------------ rooms and invitations
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select set_config('t.room1', public.create_room('Flat 4B')::text, true);
select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
select set_config('t.room2', public.create_room('Other flat')::text, true);

reset role;
select is((select count(*)::int from public.room_members where room_id = current_setting('t.room1')::uuid and role = 'admin'), 1,
  'creator becomes the room admin');

select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select set_config('t.code', public.create_invitation(current_setting('t.room1')::uuid, null, 72, 2), true);
select ok(length(current_setting('t.code')) = 20, 'invite code has 20 characters');

reset role;
select ok(not exists (select 1 from public.room_invitations where code_hash = convert_to(current_setting('t.code'), 'UTF8')),
  'raw code is not stored');

select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select is(public.redeem_invitation(substr(current_setting('t.code'),1,5) || '-' || lower(substr(current_setting('t.code'),6))),
  current_setting('t.room1')::uuid, 'valid code (any case, dashes) joins the room');
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select is(public.redeem_invitation(current_setting('t.code')), current_setting('t.room1')::uuid, 'second use works (max_uses = 2)');
select pg_temp.as_user('e0000000-0000-0000-0000-000000000005');
select is(public.redeem_invitation(current_setting('t.code')), null::uuid, 'code is rejected after max uses');
select is(public.redeem_invitation('NOTACODE'), null::uuid, 'garbage code is rejected');

reset role;
update public.room_invitations set max_uses = 5, expires_at = now() - interval '1 minute';
select pg_temp.as_user('e0000000-0000-0000-0000-000000000005');
select is(public.redeem_invitation(current_setting('t.code')), null::uuid, 'expired code is rejected');

reset role;
update public.room_invitations set expires_at = now() + interval '1 day', revoked_at = now();
select pg_temp.as_user('e0000000-0000-0000-0000-000000000005');
select is(public.redeem_invitation(current_setting('t.code')), null::uuid, 'revoked code is rejected');

-- throttle: erin already has 4 failed attempts; 6 more reach 10
select public.redeem_invitation('BAD' || g) from generate_series(1, 6) g;
select throws_ok($$select public.redeem_invitation('BAD99')$$, '54000', null, 'redeem is throttled after 10 failures');

reset role;
update public.room_invitations set revoked_at = null;

-- ------------------------------------------------------------ admin-only actions
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.create_invitation(%L)$$, current_setting('t.room1')), '42501', null, 'member cannot create invitations');
select throws_ok(format($$select public.remove_member(%L, 'c0000000-0000-0000-0000-000000000003')$$, current_setting('t.room1')), '42501', null, 'member cannot remove members');
select throws_ok(format($$select public.set_member_role(%L, 'b0000000-0000-0000-0000-000000000002', 'admin')$$, current_setting('t.room1')), '42501', null, 'member cannot promote self');
select is((select count(*)::int from public.room_invitations), 0, 'member cannot read invitations');
select throws_ok($$update public.rooms set created_by = 'b0000000-0000-0000-0000-000000000002'$$, '42501', null, 'created_by is not updatable');
update public.rooms set name = 'Hacked';
reset role;
select is((select name from public.rooms where id = current_setting('t.room1')::uuid), 'Flat 4B', 'member cannot rename the room (RLS filters the row)');
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');

-- direct table writes are blocked
select throws_ok(format($$insert into public.expenses (room_id,name,amount_paise,category,paid_by,created_by,expense_date,idempotency_key)
  values (%L,'x',100,'others','b0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000002',current_date,gen_random_uuid())$$, current_setting('t.room1')),
  '42501', null, 'direct insert into expenses is denied');
select throws_ok(format($$insert into public.room_members (room_id,user_id,role) values (%L,'b0000000-0000-0000-0000-000000000002','admin')$$, current_setting('t.room1')),
  '42501', null, 'direct insert into room_members is denied');
select throws_ok($$insert into public.audit_logs (action, entity) values ('x','y')$$, '42501', null, 'audit_logs cannot be written by clients');
select throws_ok($$select code_hash from public.room_invitations$$, '42501', null, 'code_hash column is not readable');

-- ------------------------------------------------------------ isolation
select is((select count(*)::int from public.rooms), 1, 'bob sees only his room');
select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.rooms where id = current_setting('t.room1')::uuid), 0, 'dave cannot see room1');
select is((select count(*)::int from public.room_members where room_id = current_setting('t.room1')::uuid), 0, 'dave cannot see room1 members');
select is((select count(*)::int from public.profiles where id = 'a0000000-0000-0000-0000-000000000001'), 0, 'dave cannot see profile of a stranger');
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.profiles where id = 'a0000000-0000-0000-0000-000000000001'), 1, 'bob sees a roommate profile');
select is((select count(*)::int from public.profile_private), 0, 'private phone rows are own-only');

reset role;
set local role anon;
select throws_ok($$select count(*) from public.rooms$$, '42501', null, 'anon has no access to rooms');
reset role;

-- ------------------------------------------------------------ expenses
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select set_config('t.key1', gen_random_uuid()::text, true);
select set_config('t.exp1', public.save_expense(
  current_setting('t.room1')::uuid, current_setting('t.key1')::uuid, null,
  'Groceries', 10000, 'groceries', 'D-Mart', current_date, 'b0000000-0000-0000-0000-000000000002', null, 'manual',
  array['a0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000002','c0000000-0000-0000-0000-000000000003']::uuid[])::text, true);

select is((select sum(share_paise)::int from public.expense_participants where expense_id = current_setting('t.exp1')::uuid), 10000, 'shares sum to the amount');
select is((select max(share_paise) - min(share_paise) from public.expense_participants where expense_id = current_setting('t.exp1')::uuid), 1::bigint, '10000 / 3 differs by one paise at most');

select is(public.save_expense(current_setting('t.room1')::uuid, current_setting('t.key1')::uuid, null, 'Groceries', 10000, 'groceries', null, current_date,
  'b0000000-0000-0000-0000-000000000002', null, 'manual', array['b0000000-0000-0000-0000-000000000002']::uuid[]),
  current_setting('t.exp1')::uuid, 'duplicate submission returns the same expense');
select is((select count(*)::int from public.expenses), 1, 'duplicate submission does not create a second row');

select throws_ok(format($$select public.save_expense(%L, gen_random_uuid(), null, 'x', 0, 'others', null, current_date, 'b0000000-0000-0000-0000-000000000002', null, 'manual', array['b0000000-0000-0000-0000-000000000002']::uuid[])$$, current_setting('t.room1')),
  '22023', null, 'zero amount is rejected');
select throws_ok(format($$select public.save_expense(%L, gen_random_uuid(), null, 'x', -5, 'others', null, current_date, 'b0000000-0000-0000-0000-000000000002', null, 'manual', array['b0000000-0000-0000-0000-000000000002']::uuid[])$$, current_setting('t.room1')),
  '22023', null, 'negative amount is rejected');
select throws_ok(format($$select public.save_expense(%L, gen_random_uuid(), null, 'x', 100, 'others', null, current_date, 'b0000000-0000-0000-0000-000000000002', null, 'manual', array['d0000000-0000-0000-0000-000000000004']::uuid[])$$, current_setting('t.room1')),
  '22023', null, 'participant outside the room is rejected');
select throws_ok(format($$select public.save_expense(%L, gen_random_uuid(), null, 'x', 100, 'others', null, current_date, 'd0000000-0000-0000-0000-000000000004', null, 'manual', array['b0000000-0000-0000-0000-000000000002']::uuid[])$$, current_setting('t.room1')),
  '22023', null, 'payer outside the room is rejected');
select throws_ok(format($$select public.save_expense(%L, gen_random_uuid(), null, 'x', 100, 'others', null, current_date, 'b0000000-0000-0000-0000-000000000002', null, 'manual', array[]::uuid[])$$, current_setting('t.room1')),
  '22023', null, 'empty participant list is rejected');

-- a non-member cannot write into the room, nor read its expenses
select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
select throws_ok(format($$select public.save_expense(%L, gen_random_uuid(), null, 'x', 100, 'others', null, current_date, 'd0000000-0000-0000-0000-000000000004', null, 'manual', array['d0000000-0000-0000-0000-000000000004']::uuid[])$$, current_setting('t.room1')),
  '42501', null, 'outsider cannot add expenses to another room');
select is((select count(*)::int from public.expenses), 0, 'outsider cannot read expenses of another room');
select is((select count(*)::int from public.expense_participants), 0, 'outsider cannot read participants');

-- edit permissions: carol (not creator, not admin) cannot; creator and admin can
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select throws_ok(format($$select public.save_expense(%L, gen_random_uuid(), %L, 'Edited', 20000, 'groceries', null, current_date, 'b0000000-0000-0000-0000-000000000002', null, 'manual', array['b0000000-0000-0000-0000-000000000002']::uuid[])$$, current_setting('t.room1'), current_setting('t.exp1')),
  '42501', null, 'non-creator member cannot edit an expense');
select throws_ok(format($$select public.delete_expense(%L)$$, current_setting('t.exp1')), '42501', null, 'non-creator member cannot delete an expense');

select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select lives_ok(format($$select public.save_expense(%L, gen_random_uuid(), %L, 'Edited', 20000, 'groceries', null, current_date, 'b0000000-0000-0000-0000-000000000002', null, 'manual', array['a0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000002']::uuid[])$$, current_setting('t.room1'), current_setting('t.exp1')),
  'admin can edit any expense');
select is((select sum(share_paise)::int from public.expense_participants where expense_id = current_setting('t.exp1')::uuid), 20000, 'shares are recomputed on edit');
select is((select count(*)::int from public.expense_revisions where expense_id = current_setting('t.exp1')::uuid), 1, 'edit records a revision (admin can read it)');

select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.expense_revisions), 0, 'plain member cannot read revisions');
select lives_ok(format($$select public.delete_expense(%L)$$, current_setting('t.exp1')), 'creator can delete own expense');
select is((select count(*)::int from public.expenses), 0, 'deleted expense is hidden from members');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.expenses), 1, 'deleted expense is still visible to admin');

-- ------------------------------------------------------------ finalized month lock
reset role;
insert into public.monthly_settlements (room_id, period_month, status, total_paise, member_count, input_hash)
values (current_setting('t.room1')::uuid, date_trunc('month', current_date)::date, 'pending', 0, 3, 'x');
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.save_expense(%L, gen_random_uuid(), null, 'late', 100, 'others', null, current_date, 'b0000000-0000-0000-0000-000000000002', null, 'manual', array['b0000000-0000-0000-0000-000000000002']::uuid[])$$, current_setting('t.room1')),
  'P0001', null, 'cannot add an expense to a finalized month');
select throws_ok($$insert into public.monthly_settlements (room_id,period_month,total_paise,member_count,input_hash) values (gen_random_uuid(),'2020-01-01',0,1,'x')$$,
  '42501', null, 'clients cannot write settlements');

-- ------------------------------------------------------------ audit and budgets
select is((select count(*)::int from public.audit_logs), 0, 'plain member cannot read audit logs');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select ok((select count(*) >= 5 from public.audit_logs where room_id = current_setting('t.room1')::uuid), 'admin reads audit logs');
select throws_ok($$delete from public.audit_logs$$, '42501', null, 'audit logs cannot be deleted');
select lives_ok(format($$select public.set_budget(%L,'groceries',current_date,500000)$$, current_setting('t.room1')), 'admin can set a budget');
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.set_budget(%L,'water',current_date,1000)$$, current_setting('t.room1')),
  '42501', null, 'member cannot set a budget');

-- ------------------------------------------------------------ membership changes
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select throws_ok(format($$select public.leave_room(%L)$$, current_setting('t.room1')), 'P0001', null, 'last admin cannot leave');
select lives_ok(format($$select public.set_member_role(%L,'b0000000-0000-0000-0000-000000000002','admin')$$, current_setting('t.room1')), 'admin can assign another admin');
select lives_ok(format($$select public.leave_room(%L)$$, current_setting('t.room1')), 'admin can leave once another admin exists');
select is((select count(*)::int from public.rooms), 0, 'a member who left loses room access');
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select lives_ok(format($$select public.remove_member(%L,'c0000000-0000-0000-0000-000000000003')$$, current_setting('t.room1')), 'admin can remove a member');
select pg_temp.as_user('c0000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.expenses), 0, 'removed member loses expense access');

-- ------------------------------------------------------------ rounding property
reset role;
select ok((
  select bool_and(s.total = a and s.mx - s.mn <= 1)
  from generate_series(1, 7) n,
       lateral (select a from unnest(array[1, 2, 99, 100, 101, 12345, 999999, 10000000000]::bigint[]) a) amts,
       lateral (select sum(share_paise) as total, max(share_paise) as mx, min(share_paise) as mn
                from public.compute_shares(gen_random_uuid(), amts.a, array(select gen_random_uuid() from generate_series(1, n)))) s
), 'compute_shares: exact sum and spread <= 1 paise for 1..7 participants');

-- ------------------------------------------------------------ storage
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');  -- bob is now room1 admin
select lives_ok(format($$insert into storage.objects (bucket_id, name, owner_id) values ('receipts', %L, 'b0000000-0000-0000-0000-000000000002')$$,
  current_setting('t.room1') || '/' || current_setting('t.exp1') || '/r.jpg'), 'member can upload a receipt into the room folder');
select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
select throws_ok(format($$insert into storage.objects (bucket_id, name, owner_id) values ('receipts', %L, 'd0000000-0000-0000-0000-000000000004')$$,
  current_setting('t.room1') || '/' || current_setting('t.exp1') || '/evil.jpg'), '42501', null, 'outsider cannot upload into another room folder');
select is((select count(*)::int from storage.objects where bucket_id = 'receipts'), 0, 'outsider cannot list another room''s receipts');
select throws_ok($$insert into storage.objects (bucket_id, name, owner_id) values ('receipts', 'not-a-uuid/x.jpg', 'd0000000-0000-0000-0000-000000000004')$$,
  '42501', null, 'malformed path scope is denied, not an error leak');
select lives_ok($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', 'd0000000-0000-0000-0000-000000000004/a.png', 'd0000000-0000-0000-0000-000000000004')$$, 'user can write own avatar folder');
select throws_ok($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', 'a0000000-0000-0000-0000-000000000001/a.png', 'd0000000-0000-0000-0000-000000000004')$$,
  '42501', null, 'user cannot write another user''s avatar folder');

select * from finish();
rollback;
