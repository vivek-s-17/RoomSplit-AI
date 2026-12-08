# RoomSplit AI

An Android app for roommates to track shared expenses and settle up. Add an expense by typing, speaking, or scanning a receipt. The app splits it equally, works out who owes whom each month, and opens a UPI payment link to settle.

Built with React Native and Expo (TypeScript), Supabase (Postgres, Auth, Storage, Edge Functions) and Groq for optional AI parsing of spoken sentences.

How money is handled:
- All amounts are whole paise (integers). No floating point.
- The AI never computes money. It only suggests a category, name or people, and the server does the arithmetic.
- Receipt photos are read on the phone (Google ML Kit). The image is not sent to any AI service.
- Row Level Security on every table. No secret key is shipped in the app.

## What you need

- Node.js 20 or newer and npm
- A free [Supabase](https://supabase.com) account
- A free [Expo](https://expo.dev) account (to build the APK)
- A free [Groq](https://console.groq.com) API key (optional; voice and typed sentences still work without it for simple cases)
- An Android phone to install the APK

## 1. Download the code

```bash
git clone https://github.com/vivek-s-17/RoomSplit-AI.git
cd RoomSplit-AI
npm install
```

The repo is an npm workspace: `apps/mobile` is the app, `packages/expense-core` is the shared parsing and money rules, and `supabase` holds the database migrations and Edge Functions.

## 2. Create your own Supabase project

1. In the Supabase dashboard, create a new project. Note the project reference (the part of the URL before `.supabase.co`).
2. In the project settings, copy the Project URL and the publishable (anon) key. Do not use the service-role key in the app.
3. Install the Supabase CLI (`npm install -g supabase`, or use `npx supabase`), then sign in and link your project:

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
```

4. Create the tables, security rules and storage:

```bash
npx supabase db push
```

5. Deploy the Edge Functions and set the AI key:

```bash
npx supabase functions deploy --yes
npx supabase secrets set GROQ_API_KEY=<your-groq-key>
```

6. Sign-up emails: Supabase's built-in mailer allows only a few emails an hour. For testing, turn off "Confirm email" under Authentication, Providers, Email. For real users, set up a custom SMTP sender and turn it back on.

## 3. Configure the app

```bash
cd apps/mobile
cp .env.example .env
```

Fill in `.env` with your Project URL and publishable key. Never put a service-role or secret key here.

```
EXPO_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=<your-publishable-key>
```

Run the checks:

```bash
npm run typecheck
npm test
```

## 4. Build the Android APK

Receipt scanning, voice input and the home-screen widget use native code, so the app does not run in Expo Go. Build an installable APK with EAS:

```bash
npm install -g eas-cli
eas login
eas init
```

`eas init` replaces the project ID in `app.json` with one for your own Expo account. Then store the two public values for the build (the `.env` file is not uploaded):

```bash
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value "https://<your-project-ref>.supabase.co" --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_KEY --value "<your-publishable-key>" --visibility plaintext
```

Start the build. The free tier queues for around an hour:

```bash
eas build --platform android --profile production-apk
```

When it finishes, EAS prints a link. Open the link on the phone and download the APK, or scan the QR code on the build page. Allow "install unknown apps" for your browser when Android asks.

Changing the Supabase URL or key later needs a new build, because the values are baked in at build time.

## 5. Using the app, step by step

1. **Sign up.** Open the app, tap Register, enter your name, email and password, then sign in.
2. **Create a room.** On Home, tap Create a room and name your flat. You become its admin.
3. **Invite roommates.** Tap Manage on Home, then Create invite code, then Share code. The code is valid for 72 hours and works for up to 5 people. The app shows it only once, so share it straight away.
4. **Join a room.** Your roommate installs the same APK, registers, taps Join with a code, and enters the code.
5. **Add an expense.** Tap Add. Choose one of:
   - Say it: speak a sentence such as "350 rupees groceries". If you name no category it is saved as groceries, and if you name no payer you are recorded as the payer. A larger amount or a missing detail makes the app ask you.
   - Scan: take a photo of a receipt. The text is read on your phone and the total, store and date are filled in.
   - Type: fill in the form yourself. Choose who paid and who shares the cost; the split is equal.
6. **Home screen widget.** Long-press the home screen, add the RoomSplit widget, and tap its mic to add an expense by voice without opening the app. Open the app once after installing so it can pass your sign-in to the widget. If the app has been closed for over an hour the widget opens the app once to refresh it.
7. **Check spending.** Spends lists every expense. Edit or delete one from its page; deleted expenses can be restored. Insights shows totals by category and a monthly budget.
8. **Settle up.** At the end of the month open Settle. The server works out the fewest payments needed. Tap Pay now to open a UPI link, then mark it paid. The person receiving the money confirms it.
9. **Notifications.** The bell on Home shows alerts such as a new settlement or a payment to confirm.

## Project layout

| Path | What it holds |
| --- | --- |
| `apps/mobile` | The Expo app: screens in `src/app`, UI in `src/features` and `src/components`, the Android widget in `modules/roomsplit-widget` |
| `packages/expense-core` | Pure TypeScript for parsing sentences and receipts, categories and split rules, with tests |
| `supabase/migrations` | Database schema, Row Level Security and functions |
| `supabase/functions` | Edge Functions `quick-expense` and `ai-parse-expense` |
| `docs` | Architecture, settlement and build notes |

`supabase/functions/_shared/expense-core` is a copy of `packages/expense-core`. After changing the package, run `npm run sync:core` from the repo root and redeploy the functions.

## Known limits

- The home-screen widget and the iOS Siri shortcut save without opening the app only while the stored sign-in is under an hour old.
- The iOS Siri shortcut (`apps/mobile/modules/roomsplit-widget/ios`) has not been built or tested. iOS builds need a paid Apple Developer account.
- Push notifications (Firebase) and a settlement reminder job are not built yet.
- No licence file is included yet, so the code is viewable but not licensed for reuse.
