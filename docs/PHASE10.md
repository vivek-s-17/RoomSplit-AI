# Phase 10: Android build (EAS)

## What is configured
- `apps/mobile/eas.json`: four profiles.
  - `development`: dev client APK, internal.
  - `preview`: release APK for testers, internal.
  - `production`: Android App Bundle (.aab) for Google Play. Version code increments automatically.
  - `production-apk`: same as production but an APK, for installing directly on a phone.
- `apps/mobile/app.json`: package `com.roomsplit.ai`; the storage and overlay permissions are blocked so the APK asks only for what the app uses (camera, microphone, speech recognition, internet).
- `.gitignore` fix: `android/` and `ios/` were ignored everywhere, which would have dropped the home-widget native module (`modules/roomsplit-widget/android`) from the build upload. They are now `/android/` and `/ios/` (top level only). `expo-doctor` passes 19 of 20 checks; the one left is advisory (see Risks).

## Production config
The app reads two public values at build time: `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` (publishable key only). `.env` is git-ignored and is not uploaded to EAS, so set them as EAS environment variables for each environment. The URL must be `https`, so it needs a hosted Supabase project, not the local stack.

Secrets stay out of the app: the Groq key is a Supabase Edge Function secret. Never set a service-role key in EAS.

## Steps to run (need your Expo and Supabase accounts)
1. Create the hosted Supabase project. Link it, push the schema and deploy the functions:
   `npx supabase link --project-ref <ref>`, `npx supabase db push`, `npx supabase functions deploy`, `npx supabase secrets set GROQ_API_KEY=<key>`.
2. In the Supabase dashboard: Auth, set the site URL and add redirect `roomsplit://` for password reset. Confirm the `receipts` bucket is private.
3. From `apps/mobile`: `npx eas-cli login`, then `npx eas-cli init` (links the project).
4. Set the variables:
   `npx eas-cli env:create --name EXPO_PUBLIC_SUPABASE_URL --value <https url> --environment production --visibility plaintext`
   `npx eas-cli env:create --name EXPO_PUBLIC_SUPABASE_KEY --value <publishable key> --environment production --visibility plaintext`
   Repeat for `preview`.
5. Build the APK: `npx eas-cli build --platform android --profile production-apk`. Download the APK from the build page and install it.
6. Run the device checklist in `docs/PHASE9.md` on the installed APK.

## Not done and why
- No build was run: it needs your Expo login and a hosted Supabase project, neither of which exist in this environment.
- No signing keystore yet. On the first build, EAS offers to generate and store one. Keep a backup of it; losing it blocks updates to the same app.
- Push notifications (Firebase and `google-services.json`) are still not built.

## Risks to watch on the first build
- `@react-native-ml-kit/text-recognition` is untested on the New Architecture per React Native Directory. If the receipt scan crashes on device, that is the first place to look.
- The home-widget native module (Kotlin) has never been compiled. A Gradle error in the build log most likely comes from it.
- Skia charts and speech recognition have only been exercised in the web preview.

## Build log
- First builds failed: the EAS upload had no monorepo root (fixed by a git repo at the root), then Skia's C++ compile was killed for memory on the free build machine, even with arm64 only.
- Decision: removed `@shopify/react-native-skia` and `victory-native`. Charts now use the plain bar charts on every platform (`features/Charts.tsx`). Same props, simpler visuals.
