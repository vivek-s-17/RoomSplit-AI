# Phase 8: notifications, leaderboard, reports, sharing

## Notifications (in-app only)
- Migration `20261203001200_notifications_leaderboard.sql`. Rows are written by triggers, so existing RPCs did not change and clients still cannot insert notifications.
  - Settlement made final: every active member. Payment marked: the receiver. Payment confirmed or rejected: the payer. Member joined: room admins.
  - `notify()` skips a user who set `user_preferences.notifications -> group = false`. Groups: `settlement`, `payment`, `member`.
- App: Alerts link on Home with an unread count (polled every 30 s), `/notifications` list, Mark all as read, three switches (stored in `user_preferences`).
- Not done: push delivery. It needs a Firebase project and `google-services.json`, which are still open questions. `push_tokens` is unused. The notify triggers are the place to add a push call later.
- Not done: the automatic draft settlement on the 1st (scheduled job).

## Leaderboard
- `room_leaderboard(room, month)`: per active member paid total, expense count, share, and the share of what they owed in final settlements that is confirmed paid. Returns an empty list when `rooms.leaderboard_enabled` is false. Members only.
- App shows titles on the Insights screen (`lib/leaderboard.ts`): paid the most, added the most expenses, paid back in full. Ties share a title, zero earns nothing. No switch in the app for `leaderboard_enabled` yet (database only).

## Reports and sharing
- `lib/report.ts` (pure, tested): PDF html, Excel workbook, WhatsApp text. All typed text is escaped; the workbook stores strings inline so a name like `=cmd` stays text; amounts are exact decimals from paise.
- Excel is built with fflate (already a dependency): three sheets (Summary, Expenses, Settlement). No SheetJS, which avoids its stale-release and licence concerns noted in ARCHITECTURE.md.
- `lib/shareReport.ts`: PDF through `expo-print` and `expo-sharing`, xlsx written to the cache with `expo-file-system` then shared, WhatsApp through `whatsapp://send?text=` with the system share sheet as fallback. On web the PDF opens the print dialog and the xlsx downloads (preview only).
- The report is arranged from numbers the server already returned for the month (analytics, expenses, settlement transfers).

## Verified and not verified
- pgTAP 239 pass (new `07_notifications_leaderboard`): triggers, opt-out, forged inserts refused, read-only marking, leaderboard values, disabled board, outsider refused.
- vitest 245 pass. In the web preview: unread badge, Alerts list, switch off a group, mark all read, leaderboard titles, Excel download name.
- Not verified: PDF output, share sheet, WhatsApp launch and the Excel file opening in Excel (no device; the file structure is checked only by unzipping it in tests).
