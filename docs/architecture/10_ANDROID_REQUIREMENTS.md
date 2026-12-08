# 10 — Android Requirements (`MEMORA-ANDROID`)

> **Platform:** Expo + Expo Development Build + Expo Router + NativeWind + TypeScript  
> **Target Device:** Xiaomi Redmi Note 15 Pro 5G (Android, USB Debugging) on Windows 11 host  
> **Artifact:** Installable Android APK (Google Play deferred)  
> **Constraint:** Reuse existing `memora-api` endpoints and business rules without altering Web or Backend logic.

---

## 1. Non-Functional & Architecture Requirements
1. **Expo Development Build:** Must use `expo-dev-client` (not Expo Go) to support native modules (SecureStore, native TTS, deep links, custom auth/payment browser tabs).
2. **Navigation:** File-based routing via **Expo Router** with auth/onboarding/admin route guards mirroring `memora-frontend/src/middleware.ts`.
3. **Styling:** **NativeWind** (Tailwind utility classes), matching MEMORA's light theme palette and typography.
4. **API Client:** Typed `fetch` wrapper against `memora-api` (`/v1/*` or Web proxy `/api/v1/*`), handling `401` refresh deduplication, Vietnamese error mapping (`ApiError`), and `402` upgrade prompts.
5. **Native TTS:** Use `expo-speech` (replaces Web `window.speechSynthesis`), storing local voice preferences in `AsyncStorage` / `MMKV`.
6. **Timezone:** Send device IANA timezone (`Intl.DateTimeFormat().resolvedOptions().timeZone`) on registration and profile sync.

---

## 2. Functional Scope — Learner App

### Phase A: Auth, Onboarding & Core Shell
- **Auth Screens:** Login, Register, Verify Email (deep-link token handling + resend with 60s cooldown), Forgot Password, Reset Password.
- **Google OAuth:** Open system auth session (`expo-web-browser` / `WebBrowser.openAuthSessionAsync`), subject to cookie/redirect resolution (see `11_TECHNICAL_RISKS.md`).
- **Onboarding Wizard:** 5-step learner profile survey (`PUT /v1/me/learning-profile` / `skip`) + inline Placement Test (`GET/POST /v1/placement-test`).
- **Global Trial Banner:** Active heartbeat (`POST /v1/me/trial/heartbeat` every 30s while app is in foreground) + announcement banner (`GET /v1/settings/public`).

### Phase B: Decks, Cards & Library
- **Dashboard:** Overview stats (`GET /v1/stats/overview`), recent decks, recommended library decks, and due review badge (`GET /v1/reviews/due/count`).
- **Decks:** List (`GET /v1/decks` with search, sort, pagination), Create/Edit (`POST/PATCH /v1/decks`), Delete (`DELETE /v1/decks/:id`).
- **Deck Detail & Cards:** List cards (`GET /v1/decks/:id/cards`), Add/Edit/Delete card (`POST /v1/decks/:id/cards`, `PATCH/DELETE /v1/cards/:id`), AI Autofill (`POST /v1/ai/autofill`), native TTS playback.
- **AI Text-to-Deck (Premium):** `GET /v1/ai/quota`, `POST /v1/ai/text-to-deck`, review & edit extracted cards, save as deck.
- **CSV/TSV Import:** File picker (`expo-document-picker`) or paste -> `POST /v1/decks/:id/cards/import` (`dryRun: true` preview -> `dryRun: false` commit).
- **Library:** Browse by CEFR level & age group (`GET /v1/library`), view deck (`GET /v1/library/:id`), one-tap clone (`POST /v1/library/:id/add`, Premium).

### Phase C: Study, Quiz, Analytics & Billing
- **Flashcard Study & Daily Review:** `GET /v1/decks/:id/study` and `GET /v1/reviews/due`. Swipeable/flippable card UI, response-time measurement, idempotent `clientReviewId` (`expo-crypto` UUID) sent to `POST /v1/reviews`, TTS autoplay option.
- **Quiz Mode (Premium):** `GET /v1/decks/:id/quiz`, 4-option MCQ (`word_to_meaning` / `meaning_to_word`), submits to `POST /v1/reviews` (`source: 'quiz'`).
- **Progress Charts (Premium):** `GET /v1/stats/timeline`, `GET /v1/stats/forgetting-curve` rendered with RN-compatible SVG/charting (`react-native-svg` / `victory-native`).
- **Profile & Pricing / VNPay:** Profile edit (`PATCH /v1/me`), Password change (`POST /v1/me/password`), Voice settings (`expo-speech`), Plan & Payment history (`GET /v1/billing/plan`), VNPay checkout (`POST /v1/billing/checkout` -> in-app browser + return deep link -> `GET /v1/billing/vnpay/return`).

---

## 3. Functional Scope — Android Admin (Subset)
- **Role Guard:** Only visible when `user.role === 'admin'`.
- **Included:**
  1. **Overview KPIs:** `GET /v1/admin/overview` (users, active learners, revenue, AI today).
  2. **User Triage & Support:** `GET /v1/admin/users`, `GET /v1/admin/users/:id`, grant/revoke premium, adjust trial, lock/unlock, force logout, manual email verify.
  3. **Quick Settings:** `GET/PATCH /v1/admin/settings` (AI kill-switch, global announcement).
- **Excluded (Web Admin Only):** Library CRUD, Word difficulty bulk table, Revenue CSV export, AI cache/logs tables, System diagnostics, Audit logs.
