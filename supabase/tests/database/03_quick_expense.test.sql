-- pgTAP: auto-save, duplicate detection, undo/restore, payer rejection (phase 5b-2).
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

-- alice (admin) and bob in a room; dave is an outsider
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select set_config('t.room', public.create_room('Flat')::text, true);
select set_config('t.code', public.create_invitation(current_setting('t.room')::uuid), true);
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select public.redeem_invitation(current_setting('t.code'));
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');

create function pg_temp.auto(p_amount bigint, p_name text default 'Groceries', p_merchant text default null,
  p_paid_by uuid default 'a0000000-0000-0000-0000-000000000001', p_source text default 'widget_voice',
  p_hash bigint default null, p_force boolean default false, p_large boolean default false, p_date date default current_date)
returns jsonb language sql as $$
  select public.save_expense_auto(current_setting('t.room')::uuid, gen_random_uuid(), p_name, p_amount, 'groceries', p_merchant,
    p_date, p_paid_by, null, p_source,
    array['a0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000002']::uuid[], p_hash, p_force, p_large)
$$;
grant execute on function pg_temp.auto(bigint, text, text, uuid, text, bigint, boolean, boolean, date) to public;

-- ---- save
select set_config('t.r1', pg_temp.auto(20000)::text, true);
select is(current_setting('t.r1')::jsonb ->> 'status', 'saved', 'clear voice expense saves');
select ok((select auto_saved and source = 'widget_voice' from public.expenses where id = (current_setting('t.r1')::jsonb ->> 'expense_id')::uuid), 'row flagged auto_saved with widget source');
select is((select sum(share_paise) from public.expense_participants where expense_id = (current_setting('t.r1')::jsonb ->> 'expense_id')::uuid), 20000::numeric, 'shares sum to the amount');
select ok((current_setting('t.r1')::jsonb ->> 'undo_until')::timestamptz > now(), 'undo window is in the future');
select ok(exists (select 1 from public.audit_logs where action = 'expense.auto_save'), 'audit row written');

-- ---- idempotent retry
select set_config('t.key', gen_random_uuid()::text, true);
select set_config('t.i1', public.save_expense_auto(current_setting('t.room')::uuid, current_setting('t.key')::uuid, 'Milk', 6000, 'groceries', null, current_date,
  'a0000000-0000-0000-0000-000000000001', null, 'voice', array['a0000000-0000-0000-0000-000000000001']::uuid[])::text, true);
select set_config('t.i2', public.save_expense_auto(current_setting('t.room')::uuid, current_setting('t.key')::uuid, 'Milk', 6000, 'groceries', null, current_date,
  'a0000000-0000-0000-0000-000000000001', null, 'voice', array['a0000000-0000-0000-0000-000000000001']::uuid[])::text, true);
select is(current_setting('t.i2')::jsonb ->> 'expense_id', current_setting('t.i1')::jsonb ->> 'expense_id', 'retry returns the same expense');
select is((select count(*) from public.expenses where name = 'Milk'), 1::bigint, 'retry did not create a second row');

-- ---- duplicates
select is(pg_temp.auto(20000) ->> 'status', 'duplicate', 'same payer, amount, date, name within 24h is flagged');
select is(pg_temp.auto(20000) -> 'match' ->> 'reason', 'same_entry', 'reason names the signal');
select is(pg_temp.auto(20000, p_force => true) ->> 'status', 'saved', 'force_duplicate saves anyway');
select is(pg_temp.auto(20001) ->> 'status', 'saved', 'different amount is not a duplicate');
select is(pg_temp.auto(55000, 'Dinner', 'D-Mart Ltd.') ->> 'status', 'saved', 'first D-Mart expense saves');
select is(pg_temp.auto(55000, 'Weekly shop', 'D Mart ltd') -> 'match' ->> 'reason', 'same_merchant', 'merchant match ignores case and punctuation');

-- photo hash: same photo within 6 bits is a duplicate, 7 bits away is not
select set_config('t.photo', pg_temp.auto(77700, 'Receipt one', null, 'a0000000-0000-0000-0000-000000000001', 'widget_receipt', 1234567890123::bigint)::text, true);
insert into public.expense_receipts (expense_id, storage_path, uploaded_by, image_hash)
values ((current_setting('t.photo')::jsonb ->> 'expense_id')::uuid,
        current_setting('t.room') || '/' || (current_setting('t.photo')::jsonb ->> 'expense_id') || '/p.jpg',
        'a0000000-0000-0000-0000-000000000001', 1234567890123);
select is(pg_temp.auto(88800, 'Other', null, 'a0000000-0000-0000-0000-000000000001', 'widget_receipt', 1234567890123::bigint # 63::bigint) -> 'match' ->> 'reason', 'same_photo', 'photo 6 bits away is the same photo');
select is(pg_temp.auto(88800, 'Other', null, 'a0000000-0000-0000-0000-000000000001', 'widget_receipt', 1234567890123::bigint # 127::bigint) ->> 'status', 'saved', 'photo 7 bits away is different');

-- ---- guards
select is(pg_temp.auto(2000000) ->> 'reason', 'over_limit', 'over the room limit is rejected');
select is(pg_temp.auto(2000000, p_large => true) ->> 'status', 'saved', 'confirmed large amount saves');
select is(pg_temp.auto(1000, 'Old', p_date => current_date - 61) ->> 'reason', 'bad_date', 'date older than 60 days is rejected');
select is(pg_temp.auto(1000, 'Future', p_date => current_date + 3) ->> 'reason', 'bad_date', 'future date is rejected');
select throws_ok($$select pg_temp.auto(1000, 'X', p_source => 'manual')$$, '22023', null, 'manual source not allowed here');
select throws_ok($$select pg_temp.auto(1000, 'X', p_paid_by => 'd0000000-0000-0000-0000-000000000004')$$, '22023', null, 'non-member payer refused');


-- ---- room limit is admin-only
select lives_ok($$update public.rooms set auto_save_limit_paise = 5000000 where id = current_setting('t.room')::uuid$$, 'admin can change the limit');
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
update public.rooms set auto_save_limit_paise = 1 where id = current_setting('t.room')::uuid;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select is((select auto_save_limit_paise from public.rooms where id = current_setting('t.room')::uuid), 5000000::bigint, 'member update changed nothing');

-- ---- outsider and quick-add opt out
select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
select throws_ok(format($$select public.save_expense_auto(%L, gen_random_uuid(), 'x', 100, 'groceries', null, current_date, 'd0000000-0000-0000-0000-000000000004', null, 'voice', array['d0000000-0000-0000-0000-000000000004']::uuid[])$$, current_setting('t.room')),
  '42501', null, 'outsider cannot auto-save');
select throws_ok(format($$select * from public.find_duplicate_expense(%L, 100, current_date, 'd0000000-0000-0000-0000-000000000004', 'x', null, null)$$, current_setting('t.room')),
  '42501', null, 'outsider cannot probe for duplicates');

-- ---- undo, restore, payer rejection (bob is payer on an expense alice auto-saved)
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select set_config('t.bobexp', (pg_temp.auto(31300, 'Bob snacks', null, 'b0000000-0000-0000-0000-000000000002') ->> 'expense_id'), true);
select lives_ok(format($$select public.delete_expense(%L)$$, current_setting('t.bobexp')), 'creator undoes with delete_expense');
select ok((select deleted_at is not null from public.expenses where id = current_setting('t.bobexp')::uuid), 'expense soft-deleted');
select lives_ok(format($$select public.restore_expense(%L)$$, current_setting('t.bobexp')), 'deleter restores within the window');
select ok((select deleted_at is null from public.expenses where id = current_setting('t.bobexp')::uuid), 'expense is back');

select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select lives_ok(format($$select public.reject_auto_expense(%L)$$, current_setting('t.bobexp')), 'named payer can say it was not them');
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select ok((select deleted_at is not null from public.expenses where id = current_setting('t.bobexp')::uuid), 'expense voided by payer');
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.reject_auto_expense(%L)$$, current_setting('t.bobexp')), '42501', null, 'cannot reject twice');
select throws_ok(format($$select public.reject_auto_expense(%L)$$, (current_setting('t.r1')::jsonb ->> 'expense_id')), '42501', null, 'payer cannot reject an expense that is not theirs');

-- a stranger to the deletion cannot restore
select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
select throws_ok(format($$select public.restore_expense(%L)$$, current_setting('t.bobexp')), '42501', null, 'outsider cannot restore');
-- admin can restore anything
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select lives_ok(format($$select public.restore_expense(%L)$$, current_setting('t.bobexp')), 'admin can restore');
-- non-admin who is not the deleter is refused (bob restoring alice-deleted row)
select public.delete_expense(current_setting('t.bobexp')::uuid);
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.restore_expense(%L)$$, current_setting('t.bobexp')), '42501', null, 'member who did not delete it cannot restore');

-- ---- opt out
select lives_ok(format($$select public.set_quick_add(%L, false)$$, current_setting('t.room')), 'member can opt out of quick add');
select is(pg_temp.auto(4000, 'Bob quick', null, 'b0000000-0000-0000-0000-000000000002') ->> 'reason', 'quick_add_disabled', 'opted-out member is rejected');

-- ---- rate limit last: it blocks further auto-saves by alice
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
-- rate limit: 20 auto-saves per hour (alice already made several above)
select lives_ok($$select pg_temp.auto(1100 + g, 'Bulk ' || g) from generate_series(1, 30) g$$, 'bulk loop runs');
select is(pg_temp.auto(9999, 'Too many') ->> 'reason', 'rate_limited', 'more than 20 per hour is rejected');

select * from finish();
rollback;
