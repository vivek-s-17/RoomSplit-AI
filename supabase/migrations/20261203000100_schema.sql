-- RoomSplit AI: core schema.
-- Money is integer paise. Soft delete where history matters. RLS is enabled in a later migration;
-- no table is exposed to API roles until it is explicitly granted there.

create type public.member_role      as enum ('admin', 'member');
create type public.member_status    as enum ('active', 'left', 'removed');
create type public.expense_category as enum
  ('groceries','electricity','water','internet','rent','gas','cleaning','furniture','entertainment','others');
create type public.settlement_status as enum ('draft','pending','partially_paid','paid','disputed');
create type public.transfer_status   as enum ('pending','payer_marked','confirmed','rejected');

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------- profiles
-- Email lives in auth.users. Phone is private and kept in profile_private.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete restrict,
  full_name   text not null check (char_length(full_name) between 1 and 100),
  avatar_path text,
  upi_id      text check (upi_id is null or upi_id ~ '^[A-Za-z0-9.\-_]{2,256}@[A-Za-z0-9]{2,64}$'),
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.profile_private (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  phone      text check (phone is null or phone ~ '^\+?[0-9 ()\-]{7,20}$'),
  updated_at timestamptz not null default now()
);
create trigger profile_private_updated before update on public.profile_private
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- rooms
create table public.rooms (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (char_length(name) between 1 and 80),
  description         text check (char_length(description) <= 500),
  created_by          uuid not null references public.profiles (id) on delete restrict,
  timezone            text not null default 'Asia/Kolkata',
  currency            text not null default 'INR' check (currency = 'INR'),
  leaderboard_enabled boolean not null default true,
  status              text not null default 'active' check (status in ('active','archived')),
  deleted_at          timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create trigger rooms_updated before update on public.rooms
  for each row execute function public.set_updated_at();

create table public.room_members (
  id        uuid primary key default gen_random_uuid(),
  room_id   uuid not null references public.rooms (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete restrict,
  role      public.member_role   not null default 'member',
  status    public.member_status not null default 'active',
  joined_at timestamptz not null default now(),
  left_at   timestamptz,
  unique (room_id, user_id)
);
create index room_members_user_idx on public.room_members (user_id) where status = 'active';

-- A room must always keep at least one active admin.
create function public.guard_last_admin() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.role = 'admin' and old.status = 'active'
     and (tg_op = 'DELETE' or new.role <> 'admin' or new.status <> 'active') then
    if not exists (
      select 1 from public.room_members m
      where m.room_id = old.room_id and m.id <> old.id and m.role = 'admin' and m.status = 'active'
    ) then
      raise exception 'room must keep at least one active admin' using errcode = 'P0001';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger room_members_last_admin before update or delete on public.room_members
  for each row execute function public.guard_last_admin();

create table public.room_invitations (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete restrict,
  code_hash  bytea not null unique,            -- sha256 of the code; the raw code is shown once
  email      text,
  expires_at timestamptz not null,
  max_uses   int not null default 1 check (max_uses between 1 and 50),
  use_count  int not null default 0,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (use_count <= max_uses)
);
create index room_invitations_room_idx on public.room_invitations (room_id);

create table public.redeem_attempts (
  id      bigserial primary key,
  user_id uuid not null,
  at      timestamptz not null default now()
);
create index redeem_attempts_idx on public.redeem_attempts (user_id, at desc);

-- ---------------------------------------------------------------- expenses
create table public.expenses (
  id              uuid primary key default gen_random_uuid(),
  room_id         uuid not null references public.rooms (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 120),
  amount_paise    bigint not null check (amount_paise > 0 and amount_paise <= 10000000000),
  category        public.expense_category not null,
  merchant        text check (char_length(merchant) <= 120),
  expense_date    date not null,
  paid_by         uuid not null references public.profiles (id) on delete restrict,
  created_by      uuid not null references public.profiles (id) on delete restrict,
  notes           text check (char_length(notes) <= 1000),
  source          text not null default 'manual' check (source in ('manual','voice','receipt')),
  idempotency_key uuid not null,
  deleted_at      timestamptz,
  deleted_by      uuid references public.profiles (id) on delete restrict,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (room_id, idempotency_key)
);
create index expenses_room_date_idx on public.expenses (room_id, expense_date) where deleted_at is null;
create index expenses_paid_by_idx on public.expenses (paid_by);
create trigger expenses_updated before update on public.expenses
  for each row execute function public.set_updated_at();

-- Stored share per participant; the shares of an expense always sum to its amount.
create table public.expense_participants (
  expense_id  uuid not null references public.expenses (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete restrict,
  share_paise bigint not null check (share_paise >= 0),
  primary key (expense_id, user_id)
);
create index expense_participants_user_idx on public.expense_participants (user_id);

create table public.expense_revisions (
  id         bigserial primary key,
  expense_id uuid not null references public.expenses (id) on delete cascade,
  changed_by uuid not null references public.profiles (id) on delete restrict,
  before     jsonb not null,
  after      jsonb not null,
  changed_at timestamptz not null default now()
);
create index expense_revisions_expense_idx on public.expense_revisions (expense_id);

create table public.expense_receipts (
  id           uuid primary key default gen_random_uuid(),
  expense_id   uuid not null references public.expenses (id) on delete cascade,
  storage_path text not null,
  ocr_text     text,
  uploaded_by  uuid not null references public.profiles (id) on delete restrict,
  created_at   timestamptz not null default now()
);
create index expense_receipts_expense_idx on public.expense_receipts (expense_id);

create table public.expense_items (
  id          uuid primary key default gen_random_uuid(),
  expense_id  uuid not null references public.expenses (id) on delete cascade,
  receipt_id  uuid references public.expense_receipts (id) on delete set null,
  name        text not null check (char_length(name) between 1 and 200),
  quantity    numeric(12,3) not null default 1 check (quantity > 0),
  price_paise bigint not null,
  kind        text not null default 'item' check (kind in ('item','tax','discount'))
);
create index expense_items_expense_idx on public.expense_items (expense_id);

-- ---------------------------------------------------------------- settlements
-- Written only by server-side code (service role / security definer RPCs). Clients can only read.
create table public.monthly_settlements (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms (id) on delete cascade,
  period_month date not null check (period_month = date_trunc('month', period_month)::date),
  status       public.settlement_status not null default 'draft',
  total_paise  bigint not null check (total_paise >= 0),
  member_count int not null check (member_count > 0),
  input_hash   text not null,
  generated_by uuid references public.profiles (id) on delete restrict,
  finalized_by uuid references public.profiles (id) on delete restrict,
  finalized_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (room_id, period_month)
);
create trigger monthly_settlements_updated before update on public.monthly_settlements
  for each row execute function public.set_updated_at();

create table public.settlement_balances (
  settlement_id uuid not null references public.monthly_settlements (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete restrict,
  paid_paise    bigint not null check (paid_paise >= 0),
  owed_paise    bigint not null check (owed_paise >= 0),
  net_paise     bigint not null,
  primary key (settlement_id, user_id),
  check (net_paise = paid_paise - owed_paise)
);

create table public.settlement_transactions (
  id            uuid primary key default gen_random_uuid(),
  settlement_id uuid not null references public.monthly_settlements (id) on delete cascade,
  from_user     uuid not null references public.profiles (id) on delete restrict,
  to_user       uuid not null references public.profiles (id) on delete restrict,
  amount_paise  bigint not null check (amount_paise > 0),
  status        public.transfer_status not null default 'pending',
  created_at    timestamptz not null default now(),
  check (from_user <> to_user)
);
create index settlement_tx_settlement_idx on public.settlement_transactions (settlement_id);

create table public.settlement_payments (
  id             uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.settlement_transactions (id) on delete cascade,
  amount_paise   bigint not null check (amount_paise > 0),
  method         text not null check (method in ('upi','gpay','phonepe','paytm','cash','other')),
  upi_ref        text,
  proof_path     text,
  marked_by      uuid not null references public.profiles (id) on delete restrict,
  confirmed_by   uuid references public.profiles (id) on delete restrict,
  confirmed_at   timestamptz,
  created_at     timestamptz not null default now()
);
create index settlement_payments_tx_idx on public.settlement_payments (transaction_id);

create table public.settlement_adjustments (
  id            uuid primary key default gen_random_uuid(),
  settlement_id uuid not null references public.monthly_settlements (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete restrict,
  delta_paise   bigint not null check (delta_paise <> 0),
  reason        text not null check (char_length(reason) between 3 and 500),
  created_by    uuid not null references public.profiles (id) on delete restrict,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------- misc
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  room_id    uuid references public.rooms (id) on delete cascade,
  type       text not null,
  title      text not null,
  body       text,
  data       jsonb not null default '{}',
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.push_tokens (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  token      text not null unique,
  platform   text not null default 'android',
  created_at timestamptz not null default now(),
  primary key (user_id, token)
);

create table public.budgets (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms (id) on delete cascade,
  category     public.expense_category,         -- null = whole-room budget
  period_month date not null check (period_month = date_trunc('month', period_month)::date),
  amount_paise bigint not null check (amount_paise > 0),
  created_at   timestamptz not null default now(),
  unique nulls not distinct (room_id, category, period_month)
);

create table public.user_preferences (
  user_id         uuid primary key references public.profiles (id) on delete cascade,
  notifications   jsonb not null default '{}',
  theme           text not null default 'system' check (theme in ('system','light','dark')),
  default_room_id uuid references public.rooms (id) on delete set null,
  updated_at      timestamptz not null default now()
);
create trigger user_preferences_updated before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- Append-only. Actor and room are kept as plain ids so history survives deletions.
create table public.audit_logs (
  id        bigserial primary key,
  room_id   uuid,
  actor_id  uuid,
  action    text not null,
  entity    text not null,
  entity_id uuid,
  detail    jsonb not null default '{}',
  at        timestamptz not null default now()
);
create index audit_logs_room_idx on public.audit_logs (room_id, at desc);

-- Create the profile row when an auth user is created.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), nullif(split_part(new.email, '@', 1), ''), 'User'), 100)
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
