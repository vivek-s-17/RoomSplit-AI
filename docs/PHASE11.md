# Phase 11: playful UI refresh

Why: the first version looked serious (serif type, paper colours, thin lists). Goal: easy to scan, friendly, lively.

## What changed
- Theme (`theme/tokens.ts`): violet primary, coral accent, mint for money in, lavender surfaces, dark mode to match. Rounder corners. One bold rounded font instead of the serif.
- Motion (`components/motion.tsx`): `Pressy` squishes on touch and gives a light haptic tick; `Pop` slides lists and cards in one after another. Bars spring to width.
- Shared parts (`components/parts.tsx`): `Card`, coloured `Avatar`, `CategoryBadge` (emoji per category, `lib/categoryStyle.ts`), friendlier `Chip`, `EmptyState` with an emoji. Buttons are pills.
- Navigation (`components/TabBar.tsx`): floating rounded bar, animated active pill, large coral Add button.
- Home: room name with bell and members buttons, a big violet summary card, an owe / owed card, quick actions (Add, Say it, Scan, Insights), category bars with emoji, latest expenses.
- Add: three big tiles (Say it, Scan, Type it); the review variants are small buttons below.
- Spends list, expense form (emoji category chips), settlements (avatars, card per transfer, status emojis).
- New dependency: `expo-haptics` (native, so it needs a new build).

## Checked
- tsc clean, vitest 245 pass, web preview of Home and Add in dark mode.

## Not checked
- Light mode, the other screens in the preview, animation feel and haptics on a real phone. Analytics, Members, Profile and sign-in screens got the new colours and fonts but no layout change.
