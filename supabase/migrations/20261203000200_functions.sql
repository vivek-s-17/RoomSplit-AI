-- Helpers and RPCs. Every multi-row or role-sensitive write goes through a security definer function
-- that re-checks the caller with auth.uid(). Tables have no direct client write policies for these.

-- ---------------------------------------------------------------- helpers (used by RLS)
create function public.is_room_member(p_room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.room_members m
    join public.rooms r on r.id = m.room_id
    where m.room_id = p_room and m.user_id = (select auth.uid())
      and m.status = 'active' and r.deleted_at is null
  )
$$;

create function public.is_room_admin(p_room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.room_members m
    join public.rooms r on r.id = m.room_id
    where m.room_id = p_room and m.user_id = (select auth.uid())
      and m.status = 'active' and m.role = 'admin' and r.deleted_at is null
  )
$$;

create function public.shares_room_with(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.room_members a
    join public.room_members b on b.room_id = a.room_id
    where a.user_id = (select auth.uid()) and a.status = 'active'
      and b.user_id = p_user and b.status = 'active'
  )
$$;

-- Creator-or-admin, expense not deleted, and its month not finalized.
create function public.can_edit_expense(p_expense uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.expenses e
    where e.id = p_expense and e.deleted_at is null
      and public.is_room_member(e.room_id)
      and (e.created_by = (select auth.uid()) or public.is_room_admin(e.room_id))
      and not exists (
        select 1 from public.monthly_settlements s
        where s.room_id = e.room_id and s.period_month = date_trunc('month', e.expense_date)::date
          and s.status <> 'draft'
      )
  )
$$;

-- Internal audit writer. Not callable by clients.
create function public.write_audit(p_room uuid, p_action text, p_entity text, p_entity_id uuid, p_detail jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (room_id, actor_id, action, entity, entity_id, detail)
  values (p_room, (select auth.uid()), p_action, p_entity, p_entity_id, coalesce(p_detail, '{}'));
$$;

create function public.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  return v;
end $$;

-- ---------------------------------------------------------------- rooms
create function public.create_room(p_name text, p_description text default null, p_timezone text default 'Asia/Kolkata')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_room uuid;
begin
  if not exists (select 1 from pg_timezone_names where name = p_timezone) then
    raise exception 'invalid timezone' using errcode = '22023';
  end if;
  insert into public.rooms (name, description, created_by, timezone)
  values (p_name, p_description, v_user, p_timezone) returning id into v_room;
  insert into public.room_members (room_id, user_id, role) values (v_room, v_user, 'admin');
  perform public.write_audit(v_room, 'room.create', 'room', v_room, jsonb_build_object('name', p_name));
  return v_room;
end $$;

create function public.leave_room(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := public.require_user();
begin
  update public.room_members set status = 'left', left_at = now()
  where room_id = p_room and user_id = v_user and status = 'active';
  if not found then raise exception 'not a member' using errcode = '42501'; end if;
  perform public.write_audit(p_room, 'member.leave', 'room_member', v_user, '{}');
end $$;

create function public.remove_member(p_room uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_user();
  if not public.is_room_admin(p_room) then raise exception 'admin only' using errcode = '42501'; end if;
  update public.room_members set status = 'removed', left_at = now()
  where room_id = p_room and user_id = p_user and status = 'active';
  if not found then raise exception 'member not found' using errcode = 'P0002'; end if;
  perform public.write_audit(p_room, 'member.remove', 'room_member', p_user, '{}');
end $$;

create function public.set_member_role(p_room uuid, p_user uuid, p_role public.member_role) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_user();
  if not public.is_room_admin(p_room) then raise exception 'admin only' using errcode = '42501'; end if;
  update public.room_members set role = p_role
  where room_id = p_room and user_id = p_user and status = 'active';
  if not found then raise exception 'member not found' using errcode = 'P0002'; end if;
  perform public.write_audit(p_room, 'member.role', 'room_member', p_user, jsonb_build_object('role', p_role));
end $$;

-- ---------------------------------------------------------------- invitations
-- Code: 20 chars from a 32-symbol alphabet (100 bits), shown once, stored only as sha256.
create function public.create_invitation(
  p_room uuid, p_email text default null, p_ttl_hours int default 72, p_max_uses int default 1
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_user  uuid := public.require_user();
  v_alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(20);
  v_code  text := '';
  v_id    uuid;
  i int;
begin
  if not public.is_room_admin(p_room) then raise exception 'admin only' using errcode = '42501'; end if;
  if p_ttl_hours not between 1 and 720 then raise exception 'ttl out of range' using errcode = '22023'; end if;
  for i in 0..19 loop
    v_code := v_code || substr(v_alpha, (get_byte(v_bytes, i) & 31) + 1, 1);
  end loop;
  insert into public.room_invitations (room_id, created_by, code_hash, email, expires_at, max_uses)
  values (p_room, v_user, sha256(convert_to(v_code, 'UTF8')), lower(p_email),
          now() + make_interval(hours => p_ttl_hours), p_max_uses)
  returning id into v_id;
  perform public.write_audit(p_room, 'invite.create', 'room_invitation', v_id, jsonb_build_object('email', p_email));
  return v_code;
end $$;

create function public.revoke_invitation(p_invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_room uuid;
begin
  perform public.require_user();
  select room_id into v_room from public.room_invitations where id = p_invitation;
  if v_room is null or not public.is_room_admin(v_room) then raise exception 'admin only' using errcode = '42501'; end if;
  update public.room_invitations set revoked_at = now() where id = p_invitation and revoked_at is null;
  perform public.write_audit(v_room, 'invite.revoke', 'room_invitation', p_invitation, '{}');
end $$;

-- Returns the room id on success, NULL for any invalid/expired/used/revoked code (one generic outcome).
-- Raises only when the caller is throttled (10 failed attempts in 15 minutes).
create function public.redeem_invitation(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_norm text := upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g'));
  v_inv  public.room_invitations;
begin
  if (select count(*) from public.redeem_attempts where user_id = v_user and at > now() - interval '15 minutes') >= 10 then
    raise exception 'too many attempts, try later' using errcode = '54000';
  end if;
  insert into public.redeem_attempts (user_id) values (v_user);

  select * into v_inv from public.room_invitations
  where code_hash = sha256(convert_to(v_norm, 'UTF8'))
  for update;

  if not found or v_inv.revoked_at is not null or v_inv.expires_at <= now() or v_inv.use_count >= v_inv.max_uses
     or not exists (select 1 from public.rooms r where r.id = v_inv.room_id and r.deleted_at is null and r.status = 'active') then
    return null;  -- not an exception: a raise would roll back the attempt row that drives the throttle
  end if;

  if v_inv.email is not null and lower((select email from auth.users where id = v_user)) is distinct from v_inv.email then
    return null;
  end if;

  if exists (select 1 from public.room_members where room_id = v_inv.room_id and user_id = v_user and status = 'active') then
    return v_inv.room_id;  -- already a member: no use consumed
  end if;

  insert into public.room_members (room_id, user_id, role, status, joined_at, left_at)
  values (v_inv.room_id, v_user, 'member', 'active', now(), null)
  on conflict (room_id, user_id) do update
    set status = 'active', role = 'member', joined_at = now(), left_at = null;

  update public.room_invitations set use_count = use_count + 1 where id = v_inv.id;
  delete from public.redeem_attempts where user_id = v_user;
  perform public.write_audit(v_inv.room_id, 'member.join', 'room_member', v_user, jsonb_build_object('invitation', v_inv.id));
  return v_inv.room_id;
end $$;

-- ---------------------------------------------------------------- expenses
-- Equal split of p_amount across p_participants. Leftover paise go to the participants whose
-- sha256(expense_id || user_id) sorts first, which is reproducible and spreads rounding fairly.
create function public.compute_shares(p_expense uuid, p_amount bigint, p_participants uuid[])
returns table (user_id uuid, share_paise bigint) language sql immutable set search_path = '' as $$
  with p as (
    select u, row_number() over (order by sha256(convert_to(p_expense::text || u::text, 'UTF8'))) as rn
    from unnest(p_participants) as u
  ), n as (select count(*)::bigint as c from p)
  select p.u, (p_amount / n.c) + case when p.rn <= (p_amount % n.c) then 1 else 0 end
  from p, n
$$;

-- Insert (p_expense null) or update an expense. Returns the expense id.
create function public.save_expense(
  p_room uuid, p_idempotency_key uuid, p_expense uuid,
  p_name text, p_amount_paise bigint, p_category public.expense_category, p_merchant text,
  p_date date, p_paid_by uuid, p_notes text, p_source text, p_participants uuid[]
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_id   uuid;
  v_old  public.expenses;
  v_parts uuid[];
begin
  if not public.is_room_member(p_room) then raise exception 'not a member' using errcode = '42501'; end if;
  v_parts := array(select distinct u from unnest(p_participants) u);
  if coalesce(array_length(v_parts, 1), 0) = 0 then raise exception 'at least one participant required' using errcode = '22023'; end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'amount must be positive' using errcode = '22023'; end if;

  if (select count(*) from public.room_members
      where room_id = p_room and status = 'active' and user_id = any (v_parts || p_paid_by))
     <> (select count(distinct u) from unnest(v_parts || p_paid_by) u) then
    raise exception 'payer and participants must be active room members' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.monthly_settlements s
    where s.room_id = p_room and s.period_month = date_trunc('month', p_date)::date and s.status <> 'draft'
  ) then
    raise exception 'month is finalized' using errcode = 'P0001';
  end if;

  if p_expense is null then
    select id into v_id from public.expenses where room_id = p_room and idempotency_key = p_idempotency_key;
    if v_id is not null then return v_id; end if;  -- duplicate submission
    insert into public.expenses (room_id, name, amount_paise, category, merchant, expense_date, paid_by, created_by, notes, source, idempotency_key)
    values (p_room, p_name, p_amount_paise, p_category, p_merchant, p_date, p_paid_by, v_user, p_notes, coalesce(p_source, 'manual'), p_idempotency_key)
    returning id into v_id;
    perform public.write_audit(p_room, 'expense.create', 'expense', v_id, jsonb_build_object('amount_paise', p_amount_paise));
  else
    select * into v_old from public.expenses where id = p_expense and room_id = p_room for update;
    if not found or v_old.deleted_at is not null then raise exception 'expense not found' using errcode = 'P0002'; end if;
    if not public.can_edit_expense(p_expense) then raise exception 'not allowed' using errcode = '42501'; end if;
    v_id := p_expense;
    insert into public.expense_revisions (expense_id, changed_by, before, after)
    values (v_id, v_user, to_jsonb(v_old) || jsonb_build_object('participants',
              (select coalesce(jsonb_agg(jsonb_build_object('user_id', ep.user_id, 'share_paise', ep.share_paise)), '[]') from public.expense_participants ep where ep.expense_id = v_id)),
            jsonb_build_object('name', p_name, 'amount_paise', p_amount_paise, 'category', p_category, 'merchant', p_merchant,
                               'expense_date', p_date, 'paid_by', p_paid_by, 'notes', p_notes, 'participants', to_jsonb(v_parts)));
    update public.expenses set name = p_name, amount_paise = p_amount_paise, category = p_category, merchant = p_merchant,
           expense_date = p_date, paid_by = p_paid_by, notes = p_notes
    where id = v_id;
    delete from public.expense_participants where expense_id = v_id;
    perform public.write_audit(p_room, 'expense.update', 'expense', v_id, jsonb_build_object('amount_paise', p_amount_paise));
  end if;

  insert into public.expense_participants (expense_id, user_id, share_paise)
  select v_id, s.user_id, s.share_paise from public.compute_shares(v_id, p_amount_paise, v_parts) s;
  return v_id;
end $$;

create function public.delete_expense(p_expense uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := public.require_user(); v_room uuid;
begin
  if not public.can_edit_expense(p_expense) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.expenses set deleted_at = now(), deleted_by = v_user where id = p_expense returning room_id into v_room;
  perform public.write_audit(v_room, 'expense.delete', 'expense', p_expense, '{}');
end $$;

-- ---------------------------------------------------------------- privileges
-- Helpers used inside RLS policies must be callable by API roles; internal ones are not.
revoke all on function
  public.is_room_member(uuid), public.is_room_admin(uuid), public.shares_room_with(uuid), public.can_edit_expense(uuid),
  public.write_audit(uuid, text, text, uuid, jsonb), public.require_user(), public.set_updated_at(),
  public.guard_last_admin(), public.handle_new_user(), public.compute_shares(uuid, bigint, uuid[]),
  public.create_room(text, text, text), public.leave_room(uuid), public.remove_member(uuid, uuid),
  public.set_member_role(uuid, uuid, public.member_role), public.create_invitation(uuid, text, int, int),
  public.revoke_invitation(uuid), public.redeem_invitation(text),
  public.save_expense(uuid, uuid, uuid, text, bigint, public.expense_category, text, date, uuid, text, text, uuid[]),
  public.delete_expense(uuid)
from public, anon, authenticated;

grant execute on function
  public.is_room_member(uuid), public.is_room_admin(uuid), public.shares_room_with(uuid), public.can_edit_expense(uuid),
  public.create_room(text, text, text), public.leave_room(uuid), public.remove_member(uuid, uuid),
  public.set_member_role(uuid, uuid, public.member_role), public.create_invitation(uuid, text, int, int),
  public.revoke_invitation(uuid), public.redeem_invitation(text),
  public.save_expense(uuid, uuid, uuid, text, bigint, public.expense_category, text, date, uuid, text, text, uuid[]),
  public.delete_expense(uuid)
to authenticated;
