-- Performance check. Run with: npm run db:perf   (rolls back, leaves no data)
-- Seeds 6 members and 120,000 expenses (about 24 months of heavy use) with 3 participants each, then times the heavy reads.
\timing on
begin;
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, 'perf' || g || '@test.local', jsonb_build_object('full_name', 'Perf ' || g)
from generate_series(1, 6) g;

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-000000000001', 'role', 'authenticated')::text, true);
select set_config('perf.room', public.create_room('Perf')::text, true);
reset role;
insert into public.room_members (room_id, user_id, role, status)
select current_setting('perf.room')::uuid, ('00000000-0000-0000-0000-0000000000' || lpad(g::text, 2, '0'))::uuid, 'member', 'active' from generate_series(2, 6) g;

insert into public.expenses (room_id, name, amount_paise, category, expense_date, paid_by, created_by, idempotency_key)
select current_setting('perf.room')::uuid, 'Expense ' || g, 1000 + (g * 37) % 90000,
       (array['groceries','electricity','water','internet','rent','gas','cleaning','furniture','entertainment','others'])[1 + g % 10]::public.expense_category,
       (date_trunc('month', current_date) - interval '23 months')::date + (g % 700),
       ('00000000-0000-0000-0000-0000000000' || lpad((1 + g % 6)::text, 2, '0'))::uuid,
       ('00000000-0000-0000-0000-0000000000' || lpad((1 + g % 6)::text, 2, '0'))::uuid, gen_random_uuid()
from generate_series(1, 120000) g;

-- three distinct participants per expense; shares add up to the amount exactly
insert into public.expense_participants (expense_id, user_id, share_paise)
select e.id, ('00000000-0000-0000-0000-0000000000' || lpad((((e.amount_paise % 6) + u) % 6 + 1)::text, 2, '0'))::uuid,
       e.amount_paise / 3 + case when u = 1 then e.amount_paise % 3 else 0 end
from public.expenses e, generate_series(1, 3) u where e.room_id = current_setting('perf.room')::uuid;
analyze public.expenses; analyze public.expense_participants;

set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-000000000001', 'role', 'authenticated')::text, true);

\echo == room_analytics (one month, includes a 6-month trend and 3-month suggestions)
select length(public.room_analytics(current_setting('perf.room')::uuid, current_date)::text) as bytes;
\echo == room_leaderboard
select length(public.room_leaderboard(current_setting('perf.room')::uuid, current_date)::text) as bytes;
\echo == generate_settlement (one month, about 5000 expenses)
select public.generate_settlement(current_setting('perf.room')::uuid, (current_date - interval '1 month')::date) is not null as ok;
\echo == expenses list for one month with participants, as the app loads it
select count(*) from (
  select e.id, (select count(*) from public.expense_participants p where p.expense_id = e.id)
  from public.expenses e where e.room_id = current_setting('perf.room')::uuid and e.deleted_at is null
    and e.expense_date >= (date_trunc('month', current_date) - interval '1 month')::date and e.expense_date < date_trunc('month', current_date)::date
  order by e.expense_date desc limit 500
) x;
rollback;
