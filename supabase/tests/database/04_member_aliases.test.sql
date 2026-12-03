-- pgTAP: member nicknames (phase 5b-6).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'alice@test.local', '{"full_name":"Alice Test"}'),
  ('b0000000-0000-0000-0000-000000000002', 'bob@test.local', '{"full_name":"Robert Shah"}'),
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

-- bob adds nicknames, including one in another script
select lives_ok(format($$select public.add_member_alias(%L, 'Bobby')$$, current_setting('t.room')), 'member adds a nickname');
select lives_ok(format($$select public.add_member_alias(%L, 'बॉब')$$, current_setting('t.room')), 'nickname in another script');
select is((select count(*) from public.member_aliases), 2::bigint, 'both stored');

-- rules
select throws_ok(format($$select public.add_member_alias(%L, 'bobby')$$, current_setting('t.room')), '23505', null, 'same nickname twice in a room is refused, any case');
select throws_ok(format($$select public.add_member_alias(%L, 'Alice')$$, current_setting('t.room')), '23505', null, 'cannot take another member''s first name');
select throws_ok(format($$select public.add_member_alias(%L, 'alice test')$$, current_setting('t.room')), '23505', null, 'cannot take another member''s full name');
select throws_ok(format($$select public.add_member_alias(%L, 'x')$$, current_setting('t.room')), '22023', null, 'too short');
select throws_ok(format($$select public.add_member_alias(%L, %L)$$, current_setting('t.room'), repeat('a', 41)), '22023', null, 'too long');
select throws_ok(format($$select public.add_member_alias(%L, E'bad\nname')$$, current_setting('t.room')), '22023', null, 'control characters refused');
select lives_ok(format($$select public.add_member_alias(%L, 'Rob')$$, current_setting('t.room')), 'third nickname');
select lives_ok(format($$select public.add_member_alias(%L, 'Robbie')$$, current_setting('t.room')), 'fourth');
select lives_ok(format($$select public.add_member_alias(%L, 'Bobster')$$, current_setting('t.room')), 'fifth');
select throws_ok(format($$select public.add_member_alias(%L, 'Sixth')$$, current_setting('t.room')), 'P0001', null, 'at most five nicknames');

-- no direct writes
select throws_ok(format($$insert into public.member_aliases (room_id, user_id, alias) values (%L, 'b0000000-0000-0000-0000-000000000002', 'Sneaky')$$, current_setting('t.room')),
  '42501', null, 'table writes are not granted');

-- alice can read her room's nicknames, dave cannot
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select is((select count(*) from public.member_aliases), 5::bigint, 'room member reads nicknames');
select lives_ok(format($$select public.add_member_alias(%L, 'Ali')$$, current_setting('t.room')), 'alice adds her own');
select throws_ok(format($$select public.add_member_alias(%L, 'Robert')$$, current_setting('t.room')), '23505', null, 'alice cannot take a word of bob''s name');

select pg_temp.as_user('d0000000-0000-0000-0000-000000000004');
select is((select count(*) from public.member_aliases), 0::bigint, 'outsider reads nothing');
select throws_ok(format($$select public.add_member_alias(%L, 'Hacker')$$, current_setting('t.room')), '42501', null, 'outsider cannot add');

-- removal is own-only
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select throws_ok(format($$select public.remove_member_alias(%L, 'Bobby')$$, current_setting('t.room')), 'P0002', null, 'cannot remove someone else''s nickname');
select pg_temp.as_user('b0000000-0000-0000-0000-000000000002');
select lives_ok(format($$select public.remove_member_alias(%L, 'BOBBY')$$, current_setting('t.room')), 'owner removes, any case');
select lives_ok(format($$select public.add_member_alias(%L, 'Sixth')$$, current_setting('t.room')), 'room for another after removal');

select * from finish();
rollback;
