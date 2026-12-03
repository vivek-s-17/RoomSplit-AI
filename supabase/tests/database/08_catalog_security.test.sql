-- pgTAP: security checks over the whole public schema, so a new table or function cannot silently skip them.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- 1. Row level security is on for every table.
select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  '', 'every public table has row level security');

-- 2. The anonymous role has no rights on any public table or sequence.
select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'v')
     and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert')
          or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'))),
  '', 'anon cannot touch any table');

-- 3. Signed-in users may write only to this fixed list. Everything else goes through RPCs.
select is(
  (select coalesce(string_agg(t.table_name || ':' || t.privilege_type, ', ' order by t.table_name, t.privilege_type), '')
   from information_schema.role_table_grants t
   where t.table_schema = 'public' and t.grantee = 'authenticated' and t.privilege_type in ('INSERT', 'UPDATE', 'DELETE')),
  'expense_items:DELETE, expense_items:INSERT, expense_receipts:DELETE, expense_receipts:INSERT, profile_private:INSERT, profile_private:UPDATE, push_tokens:DELETE, push_tokens:INSERT, user_preferences:INSERT, user_preferences:UPDATE',
  'authenticated table writes are exactly the allow-list (each has a row level security policy, tested in 01 and 02)');

-- 4. Column level update grants are limited to the columns users may change.
select is(
  (select coalesce(string_agg(table_name || '.' || column_name, ', ' order by table_name, column_name), '')
   from information_schema.column_privileges
   where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'UPDATE'),
  'notifications.read_at, profile_private.phone, profile_private.updated_at, profile_private.user_id, profiles.avatar_path, profiles.full_name, profiles.upi_id, rooms.auto_save_limit_paise, rooms.description, rooms.leaderboard_enabled, rooms.name, rooms.status, rooms.timezone, user_preferences.default_room_id, user_preferences.notifications, user_preferences.theme, user_preferences.updated_at, user_preferences.user_id',
  'authenticated column updates are exactly the allow-list');

-- 5. Every SECURITY DEFINER function pins its search path.
select is(
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%')),
  '', 'every security definer function sets search_path');

-- 6. The anonymous role cannot run any function in public.
select is(
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')),
  '', 'anon cannot execute any public function');

-- 7. Internal helpers stay internal.
select is(
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('notify', 'name_of', 'rupee_text', 'write_audit', 'settlement_ledger', 'settlement_input_hash', 'refresh_settlement_status')
     and has_function_privilege('authenticated', p.oid, 'execute')),
  '', 'internal helpers are not callable by users');

-- find_duplicate_expense is callable on purpose: it checks room membership itself (tested in 03).

-- 8. Stored receipts bucket is private.
select is((select public from storage.buckets where id = 'receipts'), false, 'receipts bucket is private');

select * from finish();
rollback;
