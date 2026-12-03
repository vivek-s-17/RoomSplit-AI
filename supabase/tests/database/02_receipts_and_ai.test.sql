-- pgTAP: receipt/item permissions and the AI rate limit.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'alice@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'bob@test.local'),
  ('d0000000-0000-0000-0000-000000000004', 'dave@test.local');

create function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
grant execute on function pg_temp.as_user(uuid) to public;

-- room with alice (admin) and bob (member); bob adds an expense
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select set_config('t.room', public.create_room('Flat')::text, true);
select set_config('t.code', public.create_invitation(current_setting('t.room')::uuid), true);
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select public.redeem_invitation(current_setting('t.code'));
select set_config('t.exp', public.save_expense(current_setting('t.room')::uuid, gen_random_uuid(), null, 'Rice', 45000, 'groceries', 'D Mart',
  current_date, 'b0000000-0000-0000-0000-000000000002', null, 'receipt', array['b0000000-0000-0000-0000-000000000002']::uuid[])::text, true);

-- creator can attach receipt and items
select lives_ok(format($$insert into public.expense_receipts (expense_id, storage_path, ocr_text, uploaded_by) values (%L, 'p/%s/x.jpg', 'text', 'b0000000-0000-0000-0000-000000000002')$$, current_setting('t.exp'), current_setting('t.exp')),
  'creator can attach a receipt');
select throws_ok(format($$insert into public.expense_receipts (expense_id, storage_path, uploaded_by) values (%L, 'other-room/x.jpg', 'b0000000-0000-0000-0000-000000000002')$$, current_setting('t.exp')),
  '23514', null, 'receipt path outside its own expense folder is rejected');
select lives_ok(format($$insert into public.expense_items (expense_id, name, quantity, price_paise, kind) values (%L, 'Basmati', 1, 45000, 'item')$$, current_setting('t.exp')),
  'creator can attach items');
select is((select count(*)::int from public.expense_items), 1, 'member reads items');

-- uploaded_by must be the caller
select throws_ok(format($$insert into public.expense_receipts (expense_id, storage_path, uploaded_by) values (%L, 'p/y.jpg', 'a0000000-0000-0000-0000-000000000001')$$, current_setting('t.exp')),
  '42501', null, 'cannot attach a receipt in another user''s name');

-- outsider cannot read or write
select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.expense_receipts), 0, 'outsider cannot read receipts');
select is((select count(*)::int from public.expense_items), 0, 'outsider cannot read items');
select throws_ok(format($$insert into public.expense_items (expense_id, name, price_paise) values (%L, 'x', 1)$$, current_setting('t.exp')),
  '42501', null, 'outsider cannot add items');

-- admin can edit another member's expense items; a plain member who is not the creator cannot
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select lives_ok(format($$insert into public.expense_items (expense_id, name, price_paise) values (%L, 'Extra', 100)$$, current_setting('t.exp')),
  'admin can add items to a member''s expense');

-- ai_usage is not reachable directly
select throws_ok($$select * from public.ai_usage$$, '42501', null, 'ai_usage has no client access');

-- rate limit: 3 allowed, 4th refused
select is(public.ai_rate_check(3), true, 'call 1 allowed');
select is(public.ai_rate_check(3), true, 'call 2 allowed');
select is(public.ai_rate_check(3), true, 'call 3 allowed');
select is(public.ai_rate_check(3), false, 'call 4 refused');
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select is(public.ai_rate_check(3), true, 'limit is per user');

select * from finish();
rollback;
