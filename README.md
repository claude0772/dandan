# DanDan – Traffic Ticket Helper（單單）

Self-help tool for contesting a California traffic ticket by Trial by Written Declaration.
One codebase (Expo SDK 58, React Native + web) for the iOS app and the website at ticket.inventharbor.com.

Spec: https://claude.ai/artifact/DmgaHkAEwkJCeoJF1rMTxb

## Status (2026-12-13)

Working, front end only:

- Four languages: English, 繁體中文, 简体中文, Español
- Free ticket check with the blocking rules (not California, misdemeanor/DUI, parking, past due, mandatory appearance)
- Pay-or-contest cost comparison
- Facts questionnaire for five ticket types plus a general one
- Grounds checklist, traffic school question, evidence list
- English statement built only from the user's own answers, editable
- Mailing checklist, envelope cover, new-trial deadline (decision mailing date + 20 calendar days)
- Draft kept in the browser (web only)
- Court forms filled as PDF on the server from the user's answers: TR-205 [New January 1, 1999] with MC-031 pages when the statement is long, and TR-220. Non-English text is refused, blanks the user did not fill stay blank, signature and date are left for the user.

Server (Supabase project `dandan`, ref `gfmdaabezhiuvsxojzop`, region us-west-1):

- `supabase/functions/api` – checkout (Stripe Checkout, $29.99), confirm, status, translate (Anthropic). No accounts: a ticket id plus a secret made on the device identify the purchase; only the secret's hash is stored.
- `supabase/functions/form` – makes TR-205 (+ MC-031) and TR-220 after checking the ticket is paid; answers are used once and not stored. `fill.ts` is the form-filling code, also run by `scripts/test-pdf.mts`. It fetches the blank forms from `https://ticket.inventharbor.com/forms/` and refuses a file whose SHA-256 does not match the list in `index.ts` (update that list when a form in `public/forms/` changes). Limit: 30 forms per ticket.
- `supabase/functions/stripe-webhook` – marks a ticket paid when Stripe reports the payment; signature checked.
- `supabase/migrations/` – tables `tickets` and `stripe_events`, RLS on with no policies (service role only).
- Secrets set in the Supabase dashboard, never in this repo: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`. Optional: `ALLOWED_ORIGINS` (comma-separated, default `https://ticket.inventharbor.com`), `ANTHROPIC_MODEL`.
- The app uses the server only when built with `EXPO_PUBLIC_API_URL=https://gfmdaabezhiuvsxojzop.supabase.co/functions/v1/api`. Without it, payment is simulated and a "Preview build" badge shows.

Automatic translation is switched off in the app (`translationEnabled` in `src/api.ts`, decision of 2026-12-14): users write in English and the form refuses other text. The `translate` server action stays deployed but unused.

Checked so far: both functions answer as expected with no keys set (status, rejected return URL, "not configured"). A real Stripe test payment and a real translation have not been run yet.

Not built yet:

- Hosting for the website and the DNS record for ticket.inventharbor.com
- iOS: in-app purchase, saving the PDF through the share sheet, random ids on native (needs `expo-crypto`), EAS build and submission
- The revised TR-205 that takes effect 2027-01-01 (not published by the courts as of 2026-12-13). `src/pdf.ts` needs a second field map for it.
- Getting a purchase back on another device (the purchase lives in this browser's storage). The buyer's email is stored from Stripe for this.
- Refund requests (web trial), reminder emails, ticket photo reading, photo evidence, intersection diagram tool
- Public pages for SEO (court pages, violation guides), trust pages (about, refund, disclaimer, terms, privacy)
- Outcome reporting

## First-launch intro (iOS and Android, added 2026-12-14)

The first time the app is opened it plays the intro film: `src/Intro.native.tsx` loads https://inventharbor.com/apps/dandan/?app=1&lang=<lang> in a WebView (`react-native-webview`). It ends when the page's Start button is pressed (the page posts `intro-done`), on Skip, or by itself if the page has not loaded in 6 seconds or fails (offline). `dandan.introSeen.v1` in AsyncStorage records that it was shown. The website has no intro: `src/Intro.tsx` renders nothing. The page itself is built in the InventHarbor site repo (`tools/apps/`).

Checked: type-check, lint, web export, iOS JS export. Not yet run on a device.

## Layout

- `App.tsx` – header, language switch, screen switching, draft storage
- `src/screens.tsx` – every screen of the flow
- `src/data.ts` – counties, court facts, questionnaires, grounds, price
- `src/logic.ts` – eligibility check, dates, statement builder
- `src/ui.tsx` – shared components and colours
- `src/api.ts` – calls to the server; `hasBackend` is false in preview builds
- `src/pdf.ts` – asks the server for the filled form and saves it; no blank forms or filling code in the app
- `assets/forms/official/` – forms exactly as downloaded from courts.ca.gov; `public/forms/` – same forms with the edit lock removed so the blanks can be filled (form text unchanged), served by the website for the server to fetch
- `src/i18n/` – `en.json`, `zhHant.json`, `es.json`; `zhHans.json` is generated
- `scripts/gen-zh-hans.mjs` – regenerates Simplified Chinese and checks that all languages have the same keys
- `scripts/make-preview.mjs` – turns `dist/` into `preview/` with relative paths

## Commands

```bash
npm install
npx tsc --noEmit                 # type-check
node scripts/gen-zh-hans.mjs     # after editing zhHant.json
npx expo start --web             # run locally in a browser
npx expo export --platform web   # build the website into dist/
node scripts/make-preview.mjs    # dist/ -> preview/
npx tsx scripts/test-pdf.mts out # fills sample forms into out/ and checks them
```

## Rules the product must keep

- The statement only arranges what the user typed. Never add a fact.
- The user ticks the grounds. The app never recommends one or rates the chances.
- No "AI lawyer", no win rates, no "guaranteed dismissal". Refund wording: "you can ask for the service fee back", never a guarantee.
- The app does not mail or file anything for the user.
- The legal questions (legal document assistant registration, unauthorized practice of law) have not been reviewed by a lawyer.

## Payment (2026-12-15)

- Website: Stripe Checkout, **$27.59** (`PRICE_CENTS` in `supabase/functions/api` and `stripe-webhook`, `WEB_PRICE` in `src/data.ts`).
- iPhone app: the user picks **Apple in-app purchase $29.99** (consumable `com.inventharbor.dandan.ticket`, App Store Connect app 6847709438) or **card on the web $27.59** (Stripe in an in-app browser session; Stripe returns to `/app-return/`, which opens `dandan://pay`).
- The card price is set so it nets $1 more than Apple: Apple keeps 15% of $29.99 → $25.49; Stripe keeps 2.9% + $0.30 of $27.59 → $26.49.
- Apple purchases are checked on the server (`action: 'apple'`, `supabase/functions/api/apple.ts`): the StoreKit 2 JWS must chain to Apple Root CA - G3 and carry the ticket id as `appAccountToken`. Test: `npx tsx scripts/test-apple.mts`.
- Build: `eas.json` production profile (EXPO_PUBLIC_API_URL set), `ascAppId` 6847709438.
