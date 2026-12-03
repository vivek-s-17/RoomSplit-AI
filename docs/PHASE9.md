# Phase 9: tests, RLS, performance, device testing, error handling

## Automated tests
- `apps/mobile`: vitest, 245 tests (money, UPI, reports, months, leaderboard, image hash, forms).
- `packages/expense-core`: vitest, 127 tests, plus a drift test that fails when `supabase/functions/_shared/expense-core` differs from the package (fix with `node scripts/sync-expense-core.mjs`).
- Database: pgTAP through `npx supabase test db`, 280 assertions in files 01 to 09.
- Type check: `npx tsc --noEmit` in `apps/mobile`.

## RLS and security tests (pgTAP)
- `08_catalog_security`: runs over the whole `public` schema, so a new table or function cannot skip a check.
  - Every table has row level security.
  - `anon` has no rights on tables, views or functions.
  - Signed-in users can write only to a fixed list of tables and columns; everything else goes through RPCs.
  - Every SECURITY DEFINER function pins `search_path`.
  - Internal helpers (`notify`, `write_audit`, `settlement_ledger` and others) are not callable by users.
  - The receipts bucket is private.
- `09_cross_tenant`: a user from another room reads nothing from this room (11 tables), and every room-scoped RPC fails with 42501. A plain member cannot do admin actions.
- Findings: `profile_private.user_id` and `user_preferences.user_id` have column update grants. RLS `with check` stops a change to another user's row, so this is accepted and recorded in the allow-list test.
- A UPI id check bug (regex repetition above Postgres' limit of 255) meant nobody could save a UPI id. Fixed in migration `20261203001100_fix_upi_check.sql`.

## Performance (`npm run db:perf`, rolls back)
Data: 120,000 expenses over 24 months, 6 members, 3 participants per expense.

| Call | Time |
|---|---|
| `room_analytics` (month, trend, suggestions) | 175 to 200 ms |
| `room_leaderboard` | 5 to 8 ms |
| `generate_settlement` (about 5,000 expenses) | 86 to 132 ms |
| Month expense list with participants | about 25 ms |

The list query uses the index only with date literals, not `timestamptz` expressions; the app sends date strings.

## Error handling
- Root `ErrorBoundary` in `app/_layout.tsx`: friendly message and Try again; no technical text shown.
- `ApiError.userMessage` maps database errors to plain sentences.
- Sign-out clears the widget and the whole query cache, so the next user never sees old data.
- Report export failures show a short message.

## Secrets scan
- No keys in app code. `.env` is git-ignored and holds only the Supabase publishable key; `.env.example` exists.
- The only `service_role` mentions are role names in migrations.
- Groq key lives only in Edge Function secrets.

## Dependency audit (`npm audit --omit=dev`)
- 3 moderate findings, all one chain: `minimatch` (ReDoS) via `@expo/fingerprint` via `expo`. It runs in build tooling, not in the app on the phone. The only offered fix is a downgrade to Expo 52, which is rejected. Re-check after the next Expo patch.
- SheetJS is not used (fflate builds the Excel file).

## Android device test checklist (not run: no device in this environment)
Run on a real Android phone with the APK from Phase 10, with two accounts in one room.
1. Sign up, sign in, sign out; sign in as the second user and confirm no old data shows.
2. Create room, invite with code, join from the second phone.
3. Add expense by form; by voice (mic permission, Hindi and English); by receipt (camera, ML Kit text, edit, save). Confirm receipt image is not sent anywhere (check network log).
4. Quick capture and the home widget.
5. Duplicate warning, edit, delete, restore.
6. Analytics: charts draw (Victory/Skia), budgets set by admin, member cannot set.
7. Settlement: generate, finalize, UPI app opens with the right amount, mark sent, confirm, reject.
8. Reports: PDF share, Excel opens, WhatsApp text.
9. Notifications list and unread badge.
10. Offline and airplane mode: friendly errors, no crash. Rotate screen, dark mode, 1.3x font size.
11. Performance feel: scrolling a 500-item list, cold start time.

## Not verified
Everything on the checklist above. Push notifications are not built (needs Firebase). Real Groq calls were not run.
