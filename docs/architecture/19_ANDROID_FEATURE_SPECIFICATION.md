# 19 — Android Feature Specification

> **Basis:** `05_BACKEND_API_CATALOG.md`, `06_BUSINESS_LOGIC.md`, `07_WEB_USER_FLOWS.md`, `08_ADMIN_FUNCTIONALITY.md`

---

## 1. User Features

### F1. Authentication & Account Recovery
- **Screens & Routes:** `/(auth)/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`
- **APIs:** `POST /v1/auth/login`, `/register`, `/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password`, `/refresh`, `/logout`
- **State & Rules:** `AuthStore`; password `8..128` chars; 60s resend cooldown; sends device `Intl` timezone on register.
- **Errors:** `401 invalid_credentials`, `403 email_not_verified` (inline resend CTA), `403 account_locked`, `409 email_taken`, `429 rate_limited`.
- **Acceptance:** User can register, verify email via token/link, login, persist session across app restart, and logout.

### F2. Onboarding & Placement Test
- **Screens & Routes:** `/(onboarding)/survey`, `/(onboarding)/placement-test`
- **APIs:** `GET/PUT /v1/me/learning-profile`, `POST /v1/me/learning-profile/skip`, `GET/POST /v1/placement-test`, `PATCH /v1/me`, `GET /v1/library/recommended`
- **Rules:** 5-step survey (`ageGroup`, `level`, `goals` + `targetLevel >= level`, `interests`, `dailyMinutes: 5|10|20|30`); placement test has 5 questions/level (`A1..C2`), pass mark `3`.
- **Acceptance:** `needsOnboarding` users are guided through survey or skip, then land on Dashboard.

### F3. Dashboard & Progress Analytics
- **Screens & Routes:** `/(tabs)/index`
- **APIs:** `GET /v1/stats/overview`, `GET /v1/decks?limit=3&sort=updated`, `GET /v1/library/recommended?limit=3`, `GET /v1/reviews/due/count`, `GET /v1/stats/timeline?days=`, `GET /v1/stats/forgetting-curve?days=`
- **Rules:** Overview stats are free; Timeline & Forgetting Curve (7/30/90d) are gated behind `hasPremiumAccess` (`402` -> `PremiumGate`).
- **Acceptance:** Displays streak, accuracy, due badge, recent decks, and native SVG charts for Premium/Trial users.

### F4. Decks, Cards & CSV Import
- **Screens & Routes:** `/(tabs)/decks`, `/decks/[id]`, `/decks/[id]/import`
- **APIs:** `GET/POST /v1/decks`, `GET/PATCH/DELETE /v1/decks/:id`, `GET/POST /v1/decks/:id/cards`, `PATCH/DELETE /v1/cards/:id`, `POST /v1/decks/:id/cards/import`
- **Rules:** Free users (post-trial) capped at `freeDeckLimit` (3) -> `402 free_deck_limit`; duplicate words per deck rejected (`409`); CSV import max 1MB / 2,000 rows with `dryRun: true` preview before commit.
- **Acceptance:** Full CRUD on decks/cards, search/sort/filter, and working CSV/TSV file picker import.

### F5. AI Features (Autofill & Text-to-Deck) — Premium
- **Screens & Routes:** Card modal in `/decks/[id]`, `/decks/from-text`
- **APIs:** `GET /v1/ai/quota`, `POST /v1/ai/autofill`, `POST /v1/ai/text-to-deck`, `POST /v1/decks`, `POST /v1/decks/:id/cards`
- **Rules:** Input text `20..5000` chars -> up to 30 cards; cache hits don't consume `aiDailyLimit`; `429 ai_quota_exceeded`, `503 ai_unavailable`.
- **Acceptance:** User can autofill a word's meaning/IPA/POS/example or extract a deck from pasted text and save.

### F6. Flashcard Study, Daily Review & SM-2
- **Screens & Routes:** `/decks/[id]/study`, `/(tabs)/review`
- **APIs:** `GET /v1/decks/:id/study?mode=due|all`, `GET /v1/reviews/due`, `POST /v1/reviews`
- **Rules:** Tracks `responseMs` (clamped <= 600,000ms), generates UUID `clientReviewId` for idempotency, supports swipe & tap flip, `expo-speech` TTS playback, and offline queue retry.
- **Acceptance:** Reviewing cards updates SM-2 progress on Backend and decrements due count.

### F7. Quiz Mode — Premium
- **Screens & Routes:** `/decks/[id]/quiz`
- **APIs:** `GET /v1/decks/:id/quiz?count=&direction=`, `POST /v1/reviews` (`source: 'quiz'`)
- **Rules:** Requires `>= 2` cards (`400 quiz_not_enough_cards`); supports 10/20 questions and both directions.
- **Acceptance:** User completes MCQ quiz, sees score summary, and can retry wrong answers.

### F8. Curated Library
- **Screens & Routes:** `/(tabs)/library`, `/library/[id]`
- **APIs:** `GET /v1/library?level=&age=&q=`, `GET /v1/library/:id`, `POST /v1/library/:id/add`
- **Rules:** Browsing is free; cloning (`POST .../add`) requires Premium/Trial (`402`).
- **Acceptance:** Filter by CEFR/age, preview words with TTS, and clone deck to user's collection.

### F9. Profile, Voice Settings, Trial & Billing (VNPay)
- **Screens & Routes:** `/(tabs)/profile`, `/settings/voice`, `/pricing`, `/billing-return`
- **APIs:** `PATCH /v1/me`, `POST /v1/me/password`, `POST /v1/me/trial/heartbeat`, `GET /v1/billing/plan`, `POST /v1/billing/checkout`, `GET /v1/billing/vnpay/return`, `GET /v1/settings/public`
- **Rules:** Heartbeat runs every 30s only when `AppState === 'active'`; TTS preferences (`rate`, `pitch`, `voiceIdentifier`) saved in `AsyncStorage`.
- **Acceptance:** User can update profile/password, manage TTS voice, view trial timer, and complete VNPay checkout.

---

## 2. Android Admin Scope (Partial)

| Admin Function | Implement on Android? | Reason | Role | Existing API | Priority |
|---|---|---|---|---|---|
| **Admin Overview KPIs** | **Yes** | Quick health/revenue/learner check on the go | `admin` | `GET /v1/admin/overview` | P1 |
| **User Search & Detail** | **Yes** | Customer support lookup from mobile | `admin` | `GET /v1/admin/users`, `GET /v1/admin/users/:id` | P1 |
| **User Support Actions** (Grant/Revoke Premium, Trial, Lock/Unlock, Verify, Logout) | **Yes** | Urgent user support without opening laptop | `admin` | `POST /v1/admin/users/:id/*` | P1 |
| **Runtime Settings Toggle** (AI switch, Announcement) | **Yes** | Emergency kill-switch & banner updates | `admin` | `GET/PATCH /v1/admin/settings` | P2 |
| **Library Deck/Card CRUD** | **No** | Heavy text/bulk editing better on Web Admin | — | — | Web Only |
| **Word Difficulty Table & AI Logs/Cache** | **No** | Large tabular inspection better on Web Admin | — | — | Web Only |
| **Revenue CSV Export & Audit Logs** | **No** | Reporting/export workflows suited to Desktop | — | — | Web Only |
