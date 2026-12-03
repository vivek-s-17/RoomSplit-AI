# Dependencies and toolchain check

Checked 2026-12-03 with `npm view` (version, licence, last-modified). Advisory scan (`npm audit`) runs once the project is scaffolded; it is not done yet. Final versions are set by `npx expo install`, which pins to the Expo SDK.

## Local toolchain

| Tool | Found | Note |
|------|-------|------|
| Node | 24.13.1 | OK |
| npm | 11.13.0 | OK |
| git | 2.53.0 | OK |
| Docker | 29.4.0 | OK for local Supabase |
| Java | 17.0.17 | OK for local Android tooling |
| adb | not found | Install Android platform-tools to sideload and debug on a phone. Not needed for EAS cloud builds. |

## Packages

| Package | Latest | Licence | Last published | Status |
|---------|--------|---------|----------------|--------|
| expo | 58.1.1 | MIT | 2026-12-02 | OK |
| expo-router | 58.0.34 | MIT | 2026-12-02 | OK |
| react-native | 0.88.1 | MIT | 2026-12-02 | Version comes from the Expo SDK, do not pin separately |
| @supabase/supabase-js | 2.120.0 | MIT | 2026-11-30 | OK |
| zustand | 5.1.0 | MIT | 2026-11-06 | OK |
| @tanstack/react-query | 5.108.4 | MIT | 2026-11-23 | OK |
| react-hook-form | 7.92.0 | MIT | 2026-11-21 | OK |
| zod | 4.6.7 | MIT | 2026-10-12 | OK |
| victory-native | 44.0.0 | MIT | 2026-12-01 | OK; needs Skia + Reanimated |
| @shopify/react-native-skia | 2.14.0 | MIT | 2026-11-18 | OK |
| react-native-reanimated | 4.8.0 | MIT | 2026-12-02 | OK |
| expo-speech-recognition | 58.1.2 | MIT | 2026-12-03 | OK |
| @react-native-google-signin/google-signin | 17.0.0 | MIT | 2026-10-29 | OK |
| expo-notifications | 58.1.11 | MIT | 2026-12-02 | OK |
| expo-print / expo-sharing / expo-secure-store / expo-dev-client | 58.x | MIT | 2026-12-02 | OK |
| vitest | 5.1.2 | MIT | 2026-11-30 | OK |
| **@react-native-ml-kit/text-recognition** | 2.0.0 | MIT | **2025-09-01** | **Flag: about 15 months without a release.** Must confirm it builds on the current SDK and New Architecture before relying on it. Fallback: a small local Expo module wrapping ML Kit. |
| **xlsx (SheetJS)** | 0.18.5 on npm | Apache-2.0 | 2026-07-17 | **Flag: the npm copy is the old line.** SheetJS publishes current builds from its own CDN, not npm. Use that build, or swap to `exceljs`. Decide in Phase 8 after an advisory check. |

## npm audit (apps/mobile, 2026-12-03)
3 moderate findings, all one chain: `minimatch` (DoS, GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4) via `@expo/fingerprint` via `expo`. Build-tooling only, not shipped in the APK. npm's suggested fix downgrades Expo to SDK 52, so it is not applied. Re-check when Expo ships a patched `@expo/fingerprint`.

## Open items
1. Re-run `npm audit` at each phase and record changes here.
2. Prove the ML Kit wrapper builds in a dev-client APK during Phase 5 (early spike recommended).
3. Install `adb` if you want to debug on a cable-connected phone.

## Phase 5 status (2026-12-03)
- `npx expo prebuild --platform android` resolves all plugins; the manifest gets RECORD_AUDIO and the speech-service queries. A native Gradle build has NOT been run yet, so `@react-native-ml-kit/text-recognition` is still unproven on this SDK (first real build is Phase 10, or earlier if you want a dev-client APK).
- Groq model id `llama-3.3-70b-versatile` is the function's default and is configurable with the `GROQ_MODEL` secret. It was not called against the real Groq API (no key yet); the provider path was tested against a local mock only.
- Set the key with: `npx supabase secrets set GROQ_API_KEY=...` (cloud) or `supabase/functions/.env` (local, git-ignored).
