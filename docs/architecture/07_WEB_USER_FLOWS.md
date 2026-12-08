# 07 — Web User Flows & Cross-Check

> **Source:** `d:\memora\memora-frontend\src\`  
> **Verification Status:** All 22 user pages and 12 admin pages are implemented and wired to live `memora-api` endpoints. No stub/dead pages found.

---

## 1. Web Frontend Communication Pattern
- **SSR (`src/middleware.ts`, `src/lib/server-fetch.ts`):** Uses Cloudflare Service Binding `env.API.fetch` (or `API_DEV_URL` locally). `middleware.ts` resolves session (`GET /v1/me`), handles transparent `401` refresh (`POST /v1/auth/refresh` + `Set-Cookie` forwarding), fetches `dueCount`, and enforces auth/admin/onboarding redirects.
- **Client Islands (`src/pages/api/[...path].ts`, `src/lib/api.ts`):** Calls same-origin `/api/v1/*` proxy, deduplicating concurrent `401` refreshes via a shared promise.

---

## 2. User Flows & Web-vs-Backend Cross-Check

| Feature / Flow | Web Route & Islands | Backend API(s) Called | Cross-Check Result |
|---|---|---|---|
| **Landing** | `/` (`index.astro`) | `GET /v1/health/db`, `GET /v1/settings/public` | Match |
| **Register & Verify** | `/register`, `/verify-email` (`RegisterForm`, `VerifyEmail`) | `POST /v1/auth/register`, `POST /v1/auth/resend-verification`, `POST /v1/auth/verify-email` | Match |
| **Login & Google OAuth** | `/login` (`LoginForm`) | `POST /v1/auth/login`, `GET /v1/auth/google/start` | Match |
| **Password Reset** | `/forgot-password`, `/reset-password` | `POST /v1/auth/forgot-password`, `POST /v1/auth/reset-password` | Match |
| **Onboarding** | `/onboarding` (`OnboardingSurvey`) | `GET/PUT /v1/me/learning-profile`, `POST /v1/me/learning-profile/skip`, `GET /v1/library/recommended` | Match |
| **Placement Test** | `/placement-test` (`PlacementTest`) | `GET/POST /v1/placement-test`, `PATCH /v1/me` | Match |
| **Dashboard & Charts** | `/dashboard` (`ProgressCharts`) | `GET /v1/stats/overview`, `GET /v1/decks`, `GET /v1/library/recommended`, `GET /v1/stats/timeline`, `GET /v1/stats/forgetting-curve` | Match |
| **Decks List & Create** | `/decks` (`DeckFormDialog`) | `GET /v1/decks`, `POST /v1/decks`, `GET /v1/settings/public` | Match |
| **Text-to-Deck (AI)** | `/decks/from-text` (`TextToDeck`) | `GET /v1/ai/quota`, `POST /v1/ai/text-to-deck`, `POST /v1/decks`, `POST /v1/decks/:id/cards` | Match *(Web omits `language` on `POST /v1/decks`, uses backend default `'en'`)* |
| **Deck Detail & Cards** | `/decks/[id]` (`CardTable`, `CardFormDialog`, `DeleteDeckButton`) | `GET/PATCH/DELETE /v1/decks/:id`, `GET/POST /v1/decks/:id/cards`, `PATCH/DELETE /v1/cards/:id`, `POST /v1/ai/autofill` | Match |
| **CSV/TSV Import** | `/decks/[id]/import` (`CardImport`) | `POST /v1/decks/:id/cards/import` (`dryRun: true` then `false`) | Match |
| **Flashcard Study** | `/decks/[id]/study`, `/review` (`FlashcardSession`, `VoiceSettings`) | `GET /v1/decks/:id/study`, `GET /v1/reviews/due`, `POST /v1/reviews` | Match |
| **Quiz Mode** | `/decks/[id]/quiz` (`QuizSession`) | `GET /v1/decks/:id/quiz`, `POST /v1/reviews` (`source: 'quiz'`) | Match |
| **Library Browse & Clone** | `/library`, `/library/[id]` (`AddLibraryDeckButton`) | `GET /v1/library`, `GET /v1/library/:id`, `POST /v1/library/:id/add` | Match |
| **Profile & Settings** | `/profile` (`ProfileForm`, `PasswordForm`, `VoiceSettings`, `LogoutButton`) | `PATCH /v1/me`, `POST /v1/me/password`, `POST /v1/auth/logout`, `GET /v1/stats/overview` | Match *(VoiceSettings is Web `localStorage` + `speechSynthesis` only)* |
| **Pricing & VNPay** | `/pricing`, `/billing/return` (`CheckoutButton`) | `GET /v1/billing/plan`, `POST /v1/billing/checkout`, `GET /v1/billing/vnpay/return` | Match |
| **Trial Heartbeat** | `AppLayout.astro` (`TrialBanner`) | `POST /v1/me/trial/heartbeat` (every 30s while visible) | Match |

---

## 3. Web-Only Features (No Backend Equivalent)
1. **Text-to-Speech (`src/lib/tts.ts`, `VoiceSettings.tsx`):** Uses browser `window.speechSynthesis` and stores voice/rate/pitch preferences in `localStorage` (`memora:voice`).
2. **Dark Mode Tokens:** Defined in `global.css`, `next-themes` installed, but `BaseLayout.astro` explicitly locks light mode (`<Toaster theme="light" />`).
3. **Custom SVG Charts (`ProgressCharts.tsx`, `BarChart.astro`):** Hand-rolled SVG + HTML charts using `ResizeObserver`.
