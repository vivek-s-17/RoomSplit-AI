# Phase 7: settlement, payments, UPI

## Engine
- Lives in SQL, not in a TypeScript package (deviation from section 6 of ARCHITECTURE.md). One transaction reads the ledger and writes the result, so no client or function can send totals. Tested by pgTAP, not vitest.
- Migration `20261203001000_settlement.sql`.
  - `settlement_ledger(room, month)`: per member paid, owed and adjustment deltas for non-deleted expenses in the month. `settlement_input_hash` is an md5 of that ledger.
  - `generate_settlement(room, month)` (admin): refuses future months, empty months and final months. Locks the room row, builds balances, asserts the nets sum to 0 (error `XX001` otherwise, nothing saved), then matches the largest debtor with the largest creditor, ties by user id. At most members - 1 transfers. Re-running replaces the draft and keeps its id.
  - `finalize_settlement(settlement)` (admin): refuses when the ledger hash changed since the draft. Sets `pending` (or `paid` when nobody owes anything). Final months block expense saves, edits and deletes (already enforced in `save_expense`, `delete_expense`, `can_edit_expense`).
- Payments: `mark_payment_sent` (payer only, partial payments allowed, never more than the transfer), `confirm_payment` and `reject_payment` (receiver, or an admin who is not the payer). Transfer and month status roll up in `refresh_settlement_status`: `confirmed` when confirmed payments cover the transfer, month `paid` when all transfers are confirmed, `partially_paid` when some money is confirmed.
- All writes go through these RPCs. Clients still have read-only access to settlement tables.

## Bug found and fixed
- `profiles.upi_id` check used `{2,256}`. Postgres allows at most 255 repetitions, so every update that set a UPI id failed (`invalid repetition count(s)`). Nobody could save a UPI id since Phase 2. Fixed in `20261203001100_fix_upi_check.sql`; tested in `06_settlement`.

## App
- Settle tab: month picker (starts on last month), Prepare settlement, Make final, Prepare again, who pays whom, balances, history of months. Payer panel: Open UPI app, method chips, amount (partial allowed), optional reference, I have paid. Receiver and admins see Confirm and Reject on waiting payments.
- `lib/upi.ts` builds `upi://pay?pa=&pn=&am=&cu=INR&tn=` from integer paise (no floats), validates the id, returns null without a valid id (the app then says to pay another way). The link opens through `Linking.openURL` in try/catch, so no Android `<queries>` entry is needed.
- Tests: pgTAP `06_settlement` (brief example, rounding 100 / 3, permissions, stale draft, locked month, regenerate, payment flow, partial payments, over-payment, reject), vitest `upi.test.ts`. Verified in the web preview with two local users: prepare, finalize, mark paid with reference, confirm, All paid.

## Not done
- Adjustments: the table is read by the engine but there is no RPC or screen to add one. Corrections to a final month are not possible yet.
- Disputes: status `disputed` exists, nothing sets it.
- Notifications on finalize and payment events, and automatic drafts on the 1st (scheduled job): Phase 8.
- Payment proof upload (`proof_path`) has no UI.
- The UPI app launch was not run (no phone). Paying inside GPay, PhonePe or Paytm gives no confirmation to the app; the receiver confirms by hand.
