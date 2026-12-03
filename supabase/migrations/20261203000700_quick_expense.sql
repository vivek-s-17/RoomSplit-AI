-- Hands-free expense entry (design: docs/HANDSFREE.md, phase 5b-2).
-- Adds auto-save with duplicate detection, undo/restore, payer rejection and a per-room limit.
-- Money stays integer paise. Every function re-checks auth.uid() like the existing RPCs.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------- columns
alter table public.expenses drop constraint expenses_source_check;
alter table public.expenses add constraint expenses_source_check
  check (source in ('manual','voice','receipt','widget_voice','widget_receipt'));
alter table public.expenses add column auto_saved boolean not null default false;
create index expenses_auto_saved_idx on public.expenses (created_by, created_at) where auto_saved;

-- 64-bit difference hash of the receipt photo, computed on the phone. Compared by Hamming distance.
alter table public.expense_receipts add column image_hash bigint;

alter table public.rooms add column auto_save_limit_paise bigint not null default 1000000
  check (auto_save_limit_paise > 0 and auto_save_limit_paise <= 10000000000);   -- default 10,000 rupees
grant update (auto_save_limit_paise) on public.rooms to authenticated;          -- rooms_update_admin still limits this to admins

alter table public.room_members add column quick_add_enabled boolean not null default true;

-- ---------------------------------------------------------------- helpers
create function public.normalize_text(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]+', '', 'g')
$$;

-- First probable duplicate in the room, or no row. Three signals:
--   1. same amount, date and payer, created in the last 24 hours, name similarity above 0.8
--   2. same amount, date and merchant (normalised)
--   3. receipt photo hash within Hamming distance 6
create function public.find_duplicate_expense(
  p_room uuid, p_amount_paise bigint, p_date date, p_paid_by uuid, p_name text, p_merchant text, p_image_hash bigint
) returns table (expense_id uuid, name text, amount_paise bigint, expense_date date, reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_user();
  if not public.is_room_member(p_room) then raise exception 'not a member' using errcode = '42501'; end if;
  return query
  select e.id, e.name, e.amount_paise, e.expense_date,
         case
           when p_image_hash is not null and exists (
             select 1 from public.expense_receipts r
             where r.expense_id = e.id and r.image_hash is not null
               and bit_count((r.image_hash # p_image_hash)::bit(64)) <= 6) then 'same_photo'
           when e.amount_paise = p_amount_paise and e.expense_date = p_date
                and public.normalize_text(p_merchant) <> '' and public.normalize_text(e.merchant) = public.normalize_text(p_merchant) then 'same_merchant'
           else 'same_entry'
         end
  from public.expenses e
  where e.room_id = p_room and e.deleted_at is null
    and (
      (p_image_hash is not null and exists (
        select 1 from public.expense_receipts r
        where r.expense_id = e.id and r.image_hash is not null
          and bit_count((r.image_hash # p_image_hash)::bit(64)) <= 6))
      or (e.amount_paise = p_amount_paise and e.expense_date = p_date and (
        (public.normalize_text(p_merchant) <> '' and public.normalize_text(e.merchant) = public.normalize_text(p_merchant))
        or (e.paid_by = p_paid_by and e.created_at > now() - interval '24 hours'
            and extensions.similarity(lower(e.name), lower(p_name)) > 0.8)))
    )
  order by e.created_at desc
  limit 1;
end $$;

-- ---------------------------------------------------------------- auto save
-- Returns one of
--   {status:'saved', expense_id, undo_until}
--   {status:'duplicate', match:{expense_id, name, amount_paise, expense_date, reason}}
--   {status:'rejected', reason:'over_limit' | 'rate_limited' | 'quick_add_disabled' | 'bad_date'}
-- Validation of payer and participants is done by save_expense. Never calls AI.
create function public.save_expense_auto(
  p_room uuid, p_idempotency_key uuid, p_name text, p_amount_paise bigint, p_category public.expense_category,
  p_merchant text, p_date date, p_paid_by uuid, p_notes text, p_source text, p_participants uuid[],
  p_image_hash bigint default null, p_force_duplicate boolean default false, p_confirmed_large boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user  uuid := public.require_user();
  v_id    uuid;
  v_limit bigint;
  v_tz    text;
  v_today date;
  v_dup   record;
  c_window constant interval := interval '10 seconds';
begin
  if not public.is_room_member(p_room) then raise exception 'not a member' using errcode = '42501'; end if;
  if p_source is null or p_source not in ('voice','receipt','widget_voice','widget_receipt') then
    raise exception 'invalid source' using errcode = '22023';
  end if;

  select e.id into v_id from public.expenses e where e.room_id = p_room and e.idempotency_key = p_idempotency_key;
  if v_id is not null then   -- retry of a capture that already saved
    return jsonb_build_object('status', 'saved', 'expense_id', v_id,
      'undo_until', (select e.created_at + c_window from public.expenses e where e.id = v_id));
  end if;

  select r.auto_save_limit_paise, r.timezone into v_limit, v_tz
  from public.rooms r where r.id = p_room and r.deleted_at is null and r.status = 'active';
  if not found then raise exception 'room not found' using errcode = 'P0002'; end if;

  if not exists (select 1 from public.room_members m
                 where m.room_id = p_room and m.user_id = v_user and m.status = 'active' and m.quick_add_enabled) then
    return jsonb_build_object('status', 'rejected', 'reason', 'quick_add_disabled');
  end if;

  if (select count(*) from public.expenses e where e.created_by = v_user and e.auto_saved and e.created_at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('status', 'rejected', 'reason', 'rate_limited');
  end if;

  v_today := (now() at time zone v_tz)::date;
  if p_date is null or p_date > v_today + 1 or p_date < v_today - 60 then
    return jsonb_build_object('status', 'rejected', 'reason', 'bad_date');
  end if;

  if p_amount_paise > v_limit and not p_confirmed_large then
    return jsonb_build_object('status', 'rejected', 'reason', 'over_limit');
  end if;

  if not p_force_duplicate then
    select * into v_dup from public.find_duplicate_expense(p_room, p_amount_paise, p_date, p_paid_by, p_name, p_merchant, p_image_hash);
    if found then
      return jsonb_build_object('status', 'duplicate', 'match', to_jsonb(v_dup));
    end if;
  end if;

  v_id := public.save_expense(p_room, p_idempotency_key, null, p_name, p_amount_paise, p_category, p_merchant,
                              p_date, p_paid_by, p_notes, p_source, p_participants);
  update public.expenses set auto_saved = true where id = v_id;
  perform public.write_audit(p_room, 'expense.auto_save', 'expense', v_id,
                             jsonb_build_object('source', p_source, 'amount_paise', p_amount_paise, 'forced_duplicate', p_force_duplicate));
  return jsonb_build_object('status', 'saved', 'expense_id', v_id, 'undo_until', now() + c_window);
end $$;

-- ---------------------------------------------------------------- undo support
-- Undo itself is delete_expense (soft delete). Restore reverses it: by whoever deleted it within
-- 10 minutes, or by a room admin at any time. Finalized months stay locked.
create function public.restore_expense(p_expense uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_e    public.expenses;
begin
  select * into v_e from public.expenses where id = p_expense and deleted_at is not null for update;
  if not found then raise exception 'expense not found' using errcode = 'P0002'; end if;
  if not public.is_room_member(v_e.room_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if not (public.is_room_admin(v_e.room_id)
          or (v_e.deleted_by = v_user and v_e.deleted_at > now() - interval '10 minutes')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.monthly_settlements s
             where s.room_id = v_e.room_id and s.period_month = date_trunc('month', v_e.expense_date)::date and s.status <> 'draft') then
    raise exception 'month is finalized' using errcode = 'P0001';
  end if;
  update public.expenses set deleted_at = null, deleted_by = null where id = p_expense;
  perform public.write_audit(v_e.room_id, 'expense.restore', 'expense', p_expense, '{}');
end $$;

-- "That was not me": the named payer voids an auto-saved expense someone else entered for them.
create function public.reject_auto_expense(p_expense uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_room uuid;
begin
  update public.expenses e set deleted_at = now(), deleted_by = v_user
  where e.id = p_expense and e.deleted_at is null and e.auto_saved and e.paid_by = v_user and e.created_by <> v_user
    and public.is_room_member(e.room_id)
    and not exists (select 1 from public.monthly_settlements s
                    where s.room_id = e.room_id and s.period_month = date_trunc('month', e.expense_date)::date and s.status <> 'draft')
  returning e.room_id into v_room;
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
  perform public.write_audit(v_room, 'expense.rejected_by_payer', 'expense', p_expense, '{}');
end $$;

-- Per-person opt out of quick add in one room.
create function public.set_quick_add(p_room uuid, p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := public.require_user();
begin
  update public.room_members set quick_add_enabled = p_enabled
  where room_id = p_room and user_id = v_user and status = 'active';
  if not found then raise exception 'not a member' using errcode = '42501'; end if;
end $$;

-- ---------------------------------------------------------------- privileges
revoke all on function
  public.normalize_text(text),
  public.find_duplicate_expense(uuid, bigint, date, uuid, text, text, bigint),
  public.save_expense_auto(uuid, uuid, text, bigint, public.expense_category, text, date, uuid, text, text, uuid[], bigint, boolean, boolean),
  public.restore_expense(uuid), public.reject_auto_expense(uuid), public.set_quick_add(uuid, boolean)
from public, anon, authenticated;

grant execute on function
  public.find_duplicate_expense(uuid, bigint, date, uuid, text, text, bigint),
  public.save_expense_auto(uuid, uuid, text, bigint, public.expense_category, text, date, uuid, text, text, uuid[], bigint, boolean, boolean),
  public.restore_expense(uuid), public.reject_auto_expense(uuid), public.set_quick_add(uuid, boolean)
to authenticated;
