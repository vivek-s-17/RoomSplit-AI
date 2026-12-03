-- Row Level Security and grants. Default-deny: tables are not exposed until granted below.
-- Writes that need cross-row checks go through the RPCs in the previous migration.

alter table public.profiles               enable row level security;
alter table public.profile_private        enable row level security;
alter table public.rooms                  enable row level security;
alter table public.room_members           enable row level security;
alter table public.room_invitations       enable row level security;
alter table public.redeem_attempts        enable row level security;
alter table public.expenses               enable row level security;
alter table public.expense_participants   enable row level security;
alter table public.expense_revisions      enable row level security;
alter table public.expense_receipts       enable row level security;
alter table public.expense_items          enable row level security;
alter table public.monthly_settlements    enable row level security;
alter table public.settlement_balances    enable row level security;
alter table public.settlement_transactions enable row level security;
alter table public.settlement_payments    enable row level security;
alter table public.settlement_adjustments enable row level security;
alter table public.notifications          enable row level security;
alter table public.push_tokens            enable row level security;
alter table public.budgets                enable row level security;
alter table public.user_preferences       enable row level security;
alter table public.audit_logs             enable row level security;

-- ---------------------------------------------------------------- profiles
grant select, update (full_name, avatar_path, upi_id) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_room_with(id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select, insert, update on public.profile_private to authenticated;
create policy profile_private_own on public.profile_private for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- rooms and members
grant select, update (name, description, timezone, leaderboard_enabled, status) on public.rooms to authenticated;
create policy rooms_select on public.rooms for select to authenticated using (public.is_room_member(id));
create policy rooms_update_admin on public.rooms for update to authenticated
  using (public.is_room_admin(id)) with check (public.is_room_admin(id));

grant select on public.room_members to authenticated;
create policy room_members_select on public.room_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_room_member(room_id));

-- Invitation rows: admins read metadata only. The code hash is never exposed.
grant select (id, room_id, created_by, email, expires_at, max_uses, use_count, revoked_at, created_at)
  on public.room_invitations to authenticated;
create policy room_invitations_select on public.room_invitations for select to authenticated
  using (public.is_room_admin(room_id));
-- redeem_attempts: no grants, only the security definer RPC touches it.

-- ---------------------------------------------------------------- expenses
grant select on public.expenses, public.expense_participants, public.expense_revisions to authenticated;
create policy expenses_select on public.expenses for select to authenticated
  using (public.is_room_member(room_id) and (deleted_at is null or public.is_room_admin(room_id)));
create policy expense_participants_select on public.expense_participants for select to authenticated
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_room_member(e.room_id)));
create policy expense_revisions_select on public.expense_revisions for select to authenticated
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_room_admin(e.room_id)));

grant select, insert, delete on public.expense_receipts, public.expense_items to authenticated;
create policy expense_receipts_select on public.expense_receipts for select to authenticated
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_room_member(e.room_id)));
create policy expense_receipts_insert on public.expense_receipts for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and public.can_edit_expense(expense_id));
create policy expense_receipts_delete on public.expense_receipts for delete to authenticated
  using (public.can_edit_expense(expense_id));
create policy expense_items_select on public.expense_items for select to authenticated
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_room_member(e.room_id)));
create policy expense_items_insert on public.expense_items for insert to authenticated
  with check (public.can_edit_expense(expense_id));
create policy expense_items_delete on public.expense_items for delete to authenticated
  using (public.can_edit_expense(expense_id));

-- ---------------------------------------------------------------- settlements (read-only for clients)
grant select on public.monthly_settlements, public.settlement_balances, public.settlement_transactions,
  public.settlement_payments, public.settlement_adjustments to authenticated;
create policy settlements_select on public.monthly_settlements for select to authenticated
  using (public.is_room_member(room_id));
create policy settlement_balances_select on public.settlement_balances for select to authenticated
  using (exists (select 1 from public.monthly_settlements s where s.id = settlement_id and public.is_room_member(s.room_id)));
-- A member who has left can still see transfers they are party to.
create policy settlement_tx_select on public.settlement_transactions for select to authenticated
  using (from_user = (select auth.uid()) or to_user = (select auth.uid())
         or exists (select 1 from public.monthly_settlements s where s.id = settlement_id and public.is_room_member(s.room_id)));
create policy settlement_payments_select on public.settlement_payments for select to authenticated
  using (exists (
    select 1 from public.settlement_transactions t
    where t.id = transaction_id and (t.from_user = (select auth.uid()) or t.to_user = (select auth.uid()))));
create policy settlement_adjustments_select on public.settlement_adjustments for select to authenticated
  using (exists (select 1 from public.monthly_settlements s where s.id = settlement_id and public.is_room_member(s.room_id)));

-- ---------------------------------------------------------------- misc
grant select, update (read_at) on public.notifications to authenticated;
create policy notifications_select on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, delete on public.push_tokens to authenticated;
create policy push_tokens_own on public.push_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.budgets to authenticated;
create policy budgets_select on public.budgets for select to authenticated using (public.is_room_member(room_id));
create policy budgets_admin_write on public.budgets for all to authenticated
  using (public.is_room_admin(room_id)) with check (public.is_room_admin(room_id));

grant select, insert, update on public.user_preferences to authenticated;
create policy user_preferences_own on public.user_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Append-only: admins read, nobody writes through the API.
grant select on public.audit_logs to authenticated;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (room_id is not null and public.is_room_admin(room_id));
revoke update, delete, truncate on public.audit_logs from public, anon, authenticated;

-- service_role (Edge Functions) bypasses RLS but still needs table privileges under explicit-grant mode.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
