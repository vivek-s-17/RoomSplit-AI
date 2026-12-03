# Phase 6: analytics, insights, budgets

## What it is
- Route `/analytics` (Insights link on Home). Month picker, total, insights, 6-month trend bar chart, category donut, paid vs share per person, budgets.
- All money is summed in SQL. The app draws numbers and never adds them.

## Server
- Migration `20261203000900_analytics.sql`.
  - `room_analytics(p_room, p_month)`: one jsonb with total, count, previous month total, 6-month trend, categories, people (paid, share), biggest expense, budgets with spent, suggestions. Members only (`42501` otherwise). Soft-deleted expenses are ignored.
  - `set_budget(p_room, p_category, p_month, p_amount_paise)` and `clear_budget(...)`: admins only. `p_category` null means the whole room. The table `budgets` is read-only to clients now (the old admin write policy is dropped).
  - Suggestion = average of the previous three calendar months, rounded up to the next 100 rupees, per category and for the whole room.
- pgTAP `05_analytics` checks totals, sums, trend, suggestions, budget set/replace/clear and permissions against plain SQL ground truth. `01_security_and_rpc` now sets budgets through the RPC.

## Client
- `packages/expense-core/src/insights.ts`: `budgetStatus` (warn from 80 %, over past 100 %) and `buildInsights` (vs last month, top category, biggest expense, budget warnings). Deterministic text, unit tested.
- Charts: Victory Native XL in `features/Charts.tsx` (Skia). `features/Charts.web.tsx` is a plain-bar fallback so the web preview works; Metro uses it on web only.
- Dependencies added: `victory-native`, `@shopify/react-native-skia`, `react-native-reanimated`, `react-native-worklets`, `react-native-gesture-handler` (versions pinned to what `expo install --check` expects for SDK 58).
- `Button.onPress` now takes no event argument so react-hook-form's `handleSubmit` type-checks.

## Not done or not verified
- Victory/Skia charts have never been rendered: the web preview cannot run Skia without a CanvasKit setup, and there is no device build. Check the Android build first (Skia plus Reanimated need a dev build, not Expo Go).
- Groq insight wording is not built. Insight text is fixed templates. Add it later as text-only rephrasing of these same facts.
- Budgets are per calendar month. Nothing copies a budget into the next month yet.
