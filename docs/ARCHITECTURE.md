# RoomSplit AI — Phase 1 Architecture (pre-implementation)

Status: draft for approval. No application code exists yet.
Free-tier figures below are from memory and change often. Verify each on the vendor pricing page before relying on it.

## 1. Requirements analysis

### 1.1 Missing requirements (need a decision or default)

| # | Gap | Proposed default |
|---|-----|------------------|
| 1 | UPI deep links need the receiver's VPA. No field exists. | Add optional `upi_id` to `profiles`. Payer cannot start a UPI payment until receiver sets it. |
| 2 | "Custom participants" and "unequal split" are mixed. Spec says equal split only. | v1: equal split among a chosen participant subset per expense. Unequal/percentage splits deferred. |
| 3 | Timezone for "month end". | Room has `timezone` (default `Asia/Kolkata`). Month boundaries use it. |
| 4 | Who triggers settlement? "Automatic" conflicts with "admin generates". | Scheduled job generates a **draft** on the 1st for the previous month. Admin reviews and finalizes (locks). |
| 5 | Edits to expenses after a month is locked. | Blocked. Correction goes through `settlement_adjustments` (admin, reason, audited). |
| 6 | Member leaves with unsettled balance. | Allowed. Status becomes `left`, balances stay in settlements. Admin is warned. |
| 7 | Last admin leaves or is removed. | Blocked until another admin is assigned. Enforced in DB. |
| 8 | Voice language. | English + Hindi-English ("rupees", "rs", "₹", "bucks", "k", "lakh"). |
| 9 | Offline behaviour. | v1 online-only with clear error states. Offline queue deferred. |
| 10 | Duplicate-submission handling. | Client-generated `idempotency_key` per expense, unique per room. |
| 11 | Currency. | INR only; `currency` column exists but constrained to `INR`. |
| 12 | Account deletion (store/privacy requirement). | Anonymize profile, keep ledger rows with a "Deleted user" label. |
| 13 | Invite by email without an email service. | Supabase Auth SMTP is rate-limited. v1: invite link/code shared via native share sheet; email invite only records the address and sends via a free-tier mail API later. |
| 14 | Receipt image retention. | Keep in private bucket, 12 month default, owner/admin delete. |

### 1.2 Edge cases to cover in tests
Paid-by a non-participant. Expense dated in a locked month. Expense edited after settlement draft. Zero-amount or negative expense. Amount over 1 crore. Two admins removing each other concurrently. Invite code reuse after expiry. Member rejoins after leaving. Settlement run twice (double click, cron plus admin). Partial payment that exceeds the transfer. Payment marked paid by the payer but not confirmed by the receiver. Receipt total that does not equal the sum of items. OCR/AI returns malformed JSON.

## 2. Technology decisions

| Area | Choice | Why | Caveat |
|------|--------|-----|--------|
| App | React Native + Expo (dev client, not Expo Go) | Required. ML Kit, speech and Google sign-in need native modules, so Expo Go cannot run them. | Use `expo-dev-client` and EAS Build from day one. |
| Language | TypeScript strict | Required. | |
| Routing | Expo Router | File-based, deep links for invites. | |
| UI | Custom component system on `StyleSheet` + tokens | Needed to avoid a template look; Paper's Material look is hard to escape. | More work than Paper; accepted. |
| Client state | Zustand | Only UI/session state. | |
| Server state | TanStack Query | Cache, retry, invalidation. | |
| Forms | React Hook Form + Zod | Shared Zod schemas with Edge Functions. | |
| Charts | Victory Native XL | Required. | Needs `@shopify/react-native-skia` + Reanimated; check version compatibility with the chosen Expo SDK. |
| Backend | Supabase (Postgres, Auth, Storage, Edge Functions, RLS) | Required. | Free projects pause after inactivity and have no backups. Not suitable for real users long-term. |
| Settlement logic | Pure TypeScript module in `packages/settlement-core`, run in an Edge Function, persisted by one SQL RPC | Deterministic, unit-testable, one source of truth. Server computes; client never supplies totals. | Deno imports the same module. |
| AI | Groq Llama via Edge Function `ai-*` behind a `LLMProvider` interface | Required. Key stays server-side. | Rate limits are per model and change. Cache and cap calls. |
| OCR | Google ML Kit text recognition via a community RN wrapper | On-device; receipt images never leave the phone for OCR. | Wrapper must be checked for maintenance and Expo config-plugin support. Parsing text into items is rule-based, with optional text-only AI cleanup (no image upload). |
| Voice | `expo-speech-recognition` (Android native recognizer) | On-device where the OS supports it. Transcript goes to AI for extraction. | Offline Hindi packs vary by device. |
| Push | Expo Notifications + FCM | Required. | Needs Firebase project and `google-services.json`. |
| Reports | `expo-print` (PDF), SheetJS (xlsx), `expo-sharing` | Required. | SheetJS npm release is stale; use the vendor-hosted build and check licence. |
| Build | EAS Build → APK (`buildType: apk` profile) | Required. | Free plan has a monthly build cap and queue delay. |
| Tests | Vitest (core + RPC), Jest + RNTL (app), pgTAP or SQL scripts for RLS | | |
| Monorepo | npm workspaces: `apps/mobile`, `packages/settlement-core`, `packages/shared` (Zod schemas), `supabase/` | Share logic without a second server. | |

Dependency gate (applies to every package before install): last release date, licence, open security advisories (`npm audit`), Expo SDK compatibility. Result recorded in `docs/DEPENDENCIES.md`.

## 3. Architecture

```mermaid
flowchart LR
  subgraph Phone["Android app (Expo dev client)"]
    UI["Screens (Expo Router)"]
    TQ["TanStack Query"]
    ZS["Zustand (UI state)"]
    OCR["ML Kit OCR (on-device)"]
    STT["Speech recognition"]
    UPI["UPI deep link"]
    UI --> TQ
    UI --> ZS
    UI --> OCR
    UI --> STT
    UI --> UPI
  end

  subgraph SB["Supabase"]
    AUTH["Auth (email, Google)"]
    PG[("Postgres + RLS")]
    ST["Storage (private buckets)"]
    subgraph EF["Edge Functions"]
      F1["settlement-generate"]
      F2["ai-parse-expense"]
      F3["ai-insights"]
      F4["notify-dispatch"]
      F5["invite-redeem"]
    end
    CRON["pg_cron / scheduled invoke"]
  end

  TQ -->|"supabase-js + user JWT"| PG
  TQ --> AUTH
  UI -->|"signed upload"| ST
  TQ -->|"JWT"| EF
  EF -->|"RPC (security definer)"| PG
  F2 -->|"text only"| GROQ["Groq API (Llama)"]
  F3 --> GROQ
  F4 --> EXPO["Expo Push Service → FCM"]
  CRON --> F1
  UPI -.->|"opens"| PAYAPP["GPay / PhonePe / Paytm"]
```

### Layer responsibilities

| Layer | Owns | Does not own |
|-------|------|--------------|
| Postgres | Shape, constraints, RLS, audit triggers (append-only log only), atomic RPCs for multi-row writes | Business rules that change often, AI, formatting |
| Edge Functions | Settlement computation, invite redemption, AI calls, push dispatch, rate limiting, input validation (Zod) | Rendering |
| App | Presentation, form validation (UX only), OCR/voice capture, caching | Authorization, settlement math, secrets |

Rule: anything the client could lie about (totals, roles, who paid) is re-validated server-side or enforced by RLS/constraints.

## 4. Database schema

All money columns are `bigint` paise with `CHECK (>= 0)` unless noted. All tables have `created_at timestamptz default now()`; mutable tables have `updated_at` (trigger). UUID primary keys (`gen_random_uuid()`).

```sql
-- Extensions: pgcrypto, pg_cron
create type member_role   as enum ('admin','member');
create type member_status as enum ('active','left','removed');
create type expense_category as enum ('groceries','electricity','water','internet','rent','gas','cleaning','furniture','entertainment','others');
create type settlement_status as enum ('draft','pending','partially_paid','paid','disputed');
create type transfer_status   as enum ('pending','payer_marked','confirmed','rejected');

profiles(
  id uuid pk references auth.users on delete restrict,
  full_name text not null, avatar_path text, upi_id text, deleted_at timestamptz)
  -- email lives in auth.users; phone is in profile_private (own-row only)

rooms(
  id pk, name text not null, description text,
  created_by uuid references profiles, timezone text not null default 'Asia/Kolkata',
  currency text not null default 'INR' check (currency='INR'),
  leaderboard_enabled bool not null default true,
  status text not null default 'active' check (status in ('active','archived')),
  deleted_at timestamptz)

room_members(
  id pk, room_id fk rooms on delete cascade, user_id fk profiles,
  role member_role not null default 'member',
  status member_status not null default 'active',
  joined_at timestamptz not null default now(), left_at timestamptz,
  unique(room_id, user_id))            -- rejoin = update row, history kept in audit_logs
  -- trigger: block change that leaves an active room with zero active admins

room_invitations(
  id pk, room_id fk, created_by fk profiles,
  code_hash bytea not null unique,     -- sha256 of a 128-bit random code; raw code shown once
  email text, expires_at timestamptz not null,
  max_uses int not null default 1, use_count int not null default 0,
  revoked_at timestamptz, check (use_count <= max_uses))

expenses(
  id pk, room_id fk, name text not null, amount_paise bigint not null check (amount_paise > 0),
  category expense_category not null, merchant text, expense_date date not null,
  paid_by uuid not null references profiles, created_by uuid not null references profiles,
  notes text, source text not null check (source in ('manual','voice','receipt')),
  idempotency_key uuid not null, locked_period date,   -- set when month is finalized
  deleted_at timestamptz, deleted_by uuid,
  unique(room_id, idempotency_key))
  index (room_id, expense_date) where deleted_at is null

expense_participants(                  -- who shares this expense, with stored share
  expense_id fk on delete cascade, user_id fk, share_paise bigint not null check (share_paise >= 0),
  primary key(expense_id, user_id))
  -- RPC save_expense enforces: sum(share_paise) = expense.amount_paise, participants are room members

expense_revisions(id, expense_id, changed_by, before jsonb, after jsonb, changed_at)  -- expense history

expense_receipts(id, expense_id fk, storage_path text, ocr_text text, uploaded_by)
expense_items(id, expense_id fk, receipt_id fk null, name text, quantity numeric, price_paise bigint, kind text check (kind in ('item','tax','discount')))

monthly_settlements(
  id pk, room_id fk, period_month date not null check (period_month = date_trunc('month',period_month)),
  status settlement_status not null default 'draft',
  total_paise bigint not null, member_count int not null,
  generated_by uuid, finalized_by uuid, finalized_at timestamptz,
  input_hash text not null,            -- sha256 of canonical inputs, proves determinism
  unique(room_id, period_month))       -- prevents duplicate monthly settlements

settlement_balances(settlement_id fk, user_id fk, paid_paise bigint, owed_paise bigint, net_paise bigint, primary key(settlement_id,user_id))
settlement_transactions(id pk, settlement_id fk, from_user fk, to_user fk, amount_paise bigint check (>0), status transfer_status default 'pending')
settlement_payments(id pk, transaction_id fk, amount_paise bigint check (>0), method text check (method in ('upi','gpay','phonepe','paytm','cash','other')),
  upi_ref text, proof_path text, marked_by fk, confirmed_by fk null, confirmed_at timestamptz null)
settlement_adjustments(id pk, settlement_id fk, user_id fk, delta_paise bigint, reason text not null, created_by fk)   -- auditable corrections, never edits history

notifications(id pk, user_id fk, room_id fk null, type text, title text, body text, data jsonb, read_at timestamptz)
push_tokens(user_id fk, token text unique, platform text)       -- added; needed for push
budgets(id pk, room_id fk, category expense_category null, period_month date, amount_paise bigint, unique(room_id, category, period_month))
user_preferences(user_id pk fk, notif jsonb not null default '{}', theme text default 'system', default_room_id uuid null)
audit_logs(id bigserial pk, room_id null, actor_id, action text, entity text, entity_id uuid, detail jsonb, at timestamptz default now())
  -- INSERT only: no UPDATE/DELETE policy and revoke on role
```

Additional tables beyond the 15 listed: `expense_revisions`, `settlement_balances`, `settlement_adjustments`, `push_tokens`.

### Relationships
`profiles` 1—N `room_members` N—1 `rooms`. `rooms` 1—N `expenses` 1—N `expense_participants`/`expense_items`/`expense_receipts`. `rooms` 1—N `monthly_settlements` (one per month) 1—N `settlement_balances` and `settlement_transactions` 1—N `settlement_payments`. `audit_logs` references room and actor loosely (no cascade) so history survives deletion.

### Deletion rules
Rooms, expenses: soft delete. Profile delete: anonymize, never cascade into ledgers. Child rows of expenses/settlements: cascade from their parent only. Locked-month expenses: no delete.

### RLS model
Helper functions (`security definer`, `stable`, `set search_path=''`): `is_room_member(room_id)`, `is_room_admin(room_id)`.
- `profiles`: own row read/write; read of co-members' name/avatar via a view exposing only safe columns.
- `rooms`, `expenses`, `expense_*`, `monthly_settlements`, `settlement_*`: SELECT if `is_room_member`. INSERT/UPDATE/DELETE on expenses: creator or admin, and only while `locked_period is null`.
- Settlement tables: **no client write policy**. Writes only by Edge Function using the service role through RPCs. Payment rows: payer can insert "marked"; only receiver (or admin) can confirm.
- `room_members`: admin-only writes; user may update own row to `left`.
- `room_invitations`: admin-only select/insert; redemption only via `invite-redeem` function (no direct select of hashes).
- `audit_logs`: admin select, no client write.
- Storage: private buckets; path `receipts/{room_id}/{expense_id}/...`; policy checks room membership from path; avatars public-read only if you approve, otherwise signed URLs.

## 5. Auth and authorization flows

**Email sign-up:** app → `supabase.auth.signUp` → profile row via DB trigger on `auth.users` (minimal: copies id, email, name) → email confirmation → session stored with `expo-secure-store` adapter, auto-refresh.
**Google:** `@react-native-google-signin/google-signin` → ID token → `signInWithIdToken`. Requires a Google Cloud OAuth client (Android SHA-1 for the EAS keystore).
**Reset:** `resetPasswordForEmail` with a deep link → app route `reset-password` → `updateUser`.
**Route protection:** Expo Router group `(auth)` vs `(app)`; redirect on missing/expired session. Real enforcement is RLS; route guard is UX only.
**Join room:** user enters code or opens link → `invite-redeem` Edge Function hashes the code, checks not expired/revoked/used up, inserts membership and increments `use_count` in one transaction, writes audit log, queues notification.
**Admin action** (remove member, promote, finalize): client calls RPC/function → RLS and role check in DB → audit log row.

## 6. Monthly settlement algorithm

All values are integer paise. No floats anywhere in `settlement-core`.

**Share storage (at expense write, `save_expense` RPC):**
For expense of amount `A` and participant set `P` (n = |P|): `base = floor(A / n)`, `r = A − base·n`. Sort participants by `sha256(expense_id ‖ user_id)` and give the first `r` one extra paise. Store in `expense_participants.share_paise`. Sum equals `A` exactly. The hash ordering spreads leftover paise fairly across expenses and is reproducible.

**Generation (`settlement-generate`, for room R and month M in room timezone):**
1. Lock: `select … for update` on the room row; abort if a non-draft settlement for (R, M) exists (unique constraint is the second guard).
2. Load active (not soft-deleted) expenses with `expense_date` in M. Participation is exactly what each expense lists, so mid-month joiners and leavers, and excluded members, are handled with no special cases.
3. For each member u: `paid[u] = Σ amount where paid_by = u`; `owed[u] = Σ share_paise for u`; `net[u] = paid[u] − owed[u]`. Include `settlement_adjustments` deltas in `net`.
4. Assert `Σ net = 0` and `Σ paid = Σ owed`. If not, abort and log (never persist).
5. Debtors = net < 0, creditors = net > 0. Sort each by amount descending, ties by `user_id` ascending. Repeatedly match the largest debtor with the largest creditor: `t = min(|debt|, credit)`, emit transfer, reduce both. Produces at most n−1 transfers. Deterministic.
6. Persist in one RPC transaction: settlement (status `draft`), balances, transactions, `input_hash`. Finalize sets `pending`, stamps `locked_period` on included expenses, writes audit log, sends notifications.
7. Status roll-up: `paid` when all transfers `confirmed`; `partially_paid` when some are; `disputed` when an admin flags one.

**Worked example from the brief:** paid {Vivek 300000, Rahul 150000, Arun 0}, total 450000, shares 150000 each → nets {+150000, 0, −150000} → one transfer Arun→Vivek ₹1,500.00.

**Tests (core, table-driven + property tests):** 2/3/5 members; unequal payers; multiple expenses; decimals (₹0.01 splits like 1 paise among 3); rounding (100 paise / 3); excluded participants; join and leave mid-month; payer not a participant; empty month; Σnet=0 for random inputs; same input → same hash and same transfers; re-run idempotency.

**Payments:** UPI deep link `upi://pay?pa=<vpa>&pn=<name>&am=<amount>&cu=INR&tn=<note>` opened via `Linking`. Needs an Android `<queries>` entry (config plugin) for package visibility. Payer taps "I paid" (optional proof upload). Receiver confirms. No auto-confirmation.

## 7. Roadmap

| Phase | Scope | Exit check |
|-------|-------|-----------|
| 1 | This document, plus `DEPENDENCIES.md` with verified versions and licences | You approve |
| 2 | Design system: tokens (colour, type, spacing), light/dark, navigation shell, core components, static screen designs | You approve the look on a device |
| 3 | Supabase project, migrations, RLS, storage policies, seed script, RLS test suite | All RLS tests pass against local Supabase (Docker) |
| 4 | Auth, profile, rooms, invites, manual expenses | Two real accounts share a room on a phone |
| 5 | Voice, receipt OCR, AI categorization, confirmation forms | Extraction tests on a fixture set; fallback works with AI disabled |
| 6 | Dashboard, charts, filters, insights, budgets | Numbers match SQL ground truth |
| 7 | Settlement core + function, history, payments, UPI | Full test matrix green |
| 8 | Notifications, leaderboard, PDF/Excel, share | Verified on device |
| 9 | Security and performance pass, error states, device testing | Checklist signed off |
| 10 | EAS APK, install on physical phone, production config | APK installs and runs end to end |

Per-phase working rule: implement, run the tests and commands, show the evidence, stop for sign-off.

## 8. Free-tier limits and likely costs (verify before use)

| Service | Free-tier constraint to check | Likely paid trigger |
|---------|------------------------------|--------------------|
| Supabase Free | ~500 MB DB, ~1 GB storage, limited egress, ~50k MAU, limited function invocations, **project pauses after about a week of inactivity, no automatic backups**, small number of free projects | Real users: Pro plan for backups and no pausing |
| Edge Functions | Execution time and memory caps; cold starts | Heavy AI or report workloads |
| Groq | Free tier with per-model request/token rate limits; models are deprecated periodically | Production volume or SLA |
| EAS Build | Limited builds per month on free plan, slower queue | Frequent releases |
| Firebase FCM | Free | None expected |
| Google ML Kit | On-device, free | None |
| Google sign-in | Free | None |
| Transactional email | Supabase default SMTP is heavily rate-limited | Any real signup volume needs a custom SMTP provider |
| Google Play | Not needed for a sideloaded APK | One-time developer fee if published |
| UPI | Deep links are free; they give no payment confirmation | A payment-gateway integration (fees) for auto-verification |

Not permanently free: Supabase, Groq and EAS limits can change at any time.

## 9. Security checklist (carried into every phase)
RLS on every table, tested with two-user and cross-room scripts. Service-role key only in Edge Function secrets. Groq key only in function secrets. Hashed invite codes with expiry, use count and revocation. Zod validation on every function input. Per-user rate limits on AI and invite endpoints (table-backed counters). Signed, short-lived URLs for receipts. Receipt images are never sent to Groq. Only OCR text or the voice transcript is. AI output validated against a schema and shown for confirmation before any save. Audit log is append-only. `npm audit` in CI. Secrets only in `.env`/EAS secrets, git-ignored.

## 10. Decisions needed before Phase 2
1. Custom UI system instead of React Native Paper (recommended), or Paper?
2. Supabase local (Docker) for dev plus one cloud project, or cloud only?
3. Do you have, or will you create, a Firebase project and Google Cloud OAuth client? Needed for push and Google sign-in.
4. Settlement is a draft on the 1st with admin finalize (recommended), or fully automatic?
5. Is Hindi-English voice input required in v1, or English only?

## 11. Phase 3 changes to the design (implemented in `supabase/migrations`)

- `profiles` no longer stores email (it stays in `auth.users`). Phone moved to a new `profile_private` table so roommates cannot read it. Column grants limit what clients can update.
- `expenses.locked_period` was dropped. A month is locked when a non-draft `monthly_settlements` row exists for it; `save_expense`, `delete_expense` and `can_edit_expense` check that.
- New table `redeem_attempts` backs invite throttling (10 failed redemptions per 15 minutes).
- Invite codes are 20 characters from a 32-symbol alphabet (100 bits), stored only as sha256. Redeeming returns NULL for every failure so a caller cannot tell "expired" from "wrong".
- Clients never write `room_members`, `expenses`, `expense_participants`, invitations or settlements directly. They call RPCs: `create_room`, `leave_room`, `remove_member`, `set_member_role`, `create_invitation`, `revoke_invitation`, `redeem_invitation`, `save_expense`, `delete_expense`. Each re-checks `auth.uid()`.
- Settlement persistence and payment RPCs (`persist_settlement`, `mark_payment_sent`, `confirm_payment`) are Phase 7.
- Explicit-grant mode is on (`auto_expose_new_tables: false`): a new table is invisible to the API until granted.
- Storage buckets `receipts`, `payment-proofs`, `avatars` are private, with size and MIME limits.
