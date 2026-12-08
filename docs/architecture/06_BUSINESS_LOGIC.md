# 06 — Business Logic

> **Sources:** `memora-api/src/srs/*`, `src/services/*`, `src/lib/csv.ts`, `src/lib/vnpay.ts`

---

## 1. Spaced Repetition (SM-2 + AI Word Difficulty)
- **Active Algorithm:** SM-2 (`algorithm = 'sm2'`). HLR was cancelled.
- **Initial Ease Factor (`initialState(difficulty)`):**
  - Default `EF = 2.5`, `intervalDays = 0`, `repetitions = 0`.
  - If `word_difficulty.score` (`1..10`) exists: `EF₀ = clamp(2.5 - 0.1 * (difficulty - 5), 2.0, 2.9)` (rounded to 2 decimals).
- **Quality Rating (`gradeFromReview(recalled, responseMs)`):**
  - `responseMs` is clamped to `<= 600,000` ms (10 minutes).
  - `recalled === false` → `q = 1`
  - `recalled === true && responseMs < 3000` → `q = 5`
  - `recalled === true && responseMs < 8000` → `q = 4`
  - `recalled === true && responseMs >= 8000` → `q = 3`
- **SM-2 Transition (`nextSm2`):**
  - `EF' = max(1.3, EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))`
  - If `q < 3`: `intervalDays = 0`, `repetitions = 0` (card lapses; `due_at = reviewedAt + 10 minutes`).
  - If `q >= 3`: `repetitions += 1`, `intervalDays = (1 if rep==1, 6 if rep==2, round(intervalDays * EF'))`.
  - When `intervalDays > 0`: `due_at = startOfLocalDay(reviewedAt, user.timezone, intervalDays)` (00:00:00 in user's IANA timezone).
- **Card Status & Recall Probability:**
  - `new`: never reviewed (`streak === null`).
  - `learning`: `streak === 0`.
  - `mastered`: `streak >= 1`.
  - `recallProbability`: `0.9 ^ (deltaDays / max(intervalDays, 10/1440))` for SM-2.
- **Study Queue & Idempotency:**
  - `GET /v1/decks/:id/study?mode=due` returns due cards (`dueAt <= now()`) plus new cards up to `user.dailyNewLimit - newCardsIntroducedToday`.
  - `POST /v1/reviews` uses `clientReviewId` (UUID) for idempotency (`ON CONFLICT DO NOTHING` on `review_logs`) and `FOR UPDATE` row lock on `study_progress`.

---

## 2. Freemium, Trial & Premium Rules
- **Runtime Defaults (`app_settings`):** `freeDeckLimit = 3`, `trialMinutes = 10`, `premiumPriceVnd = 99000`, `premiumDays = 30`, `aiDailyLimit = 50`.
- **Free Tier:**
  - Can create up to `freeDeckLimit` decks (`402 free_deck_limit` when exceeded after trial ends).
  - Unlimited flashcard study, due reviews, placement test, and basic overview stats.
- **Trial:**
  - Measured in **active usage seconds** (`trialUsedSeconds`), not wall-clock time.
  - Heartbeat (`POST /v1/me/trial/heartbeat`) and `requirePremium` add `min(60, elapsed)` seconds if `trialBeatAt` was within the last 120 seconds.
- **Premium-Gated Features (`402 premium_required`):**
  - Quiz mode (`GET /v1/decks/:id/quiz`)
  - Adding curated Library decks (`POST /v1/library/:id/add`)
  - AI Autofill & AI Text-to-Deck (`POST /v1/ai/autofill`, `/v1/ai/text-to-deck`)
  - Timeline & Forgetting Curve analytics (`GET /v1/stats/timeline`, `/v1/stats/forgetting-curve`)
  - Admins bypass `requirePremium`.

---

## 3. Onboarding & Placement Test
- **Onboarding (`learner_profiles`):**
  - `needsOnboarding = true` until user submits `PUT /v1/me/learning-profile` or `POST /v1/me/learning-profile/skip`.
  - Captures `level` (`A1..C2`), `targetLevel (>= level)`, `goals`, `interests`, `dailyMinutes` (`5 | 10 | 20 | 30` -> updates `users.dailyNewLimit`), and `ageGroup` (`kids | teens | adults`).
- **Placement Test:**
  - 5 questions per CEFR level (`A1..C2`, up to 30 total), 4 options each, sourced from published `library_cards` (excluding idioms/phrases).
  - Pass mark: `3` correct per level. User's level is the highest level where that level and all preceding levels meet the pass mark (minimum `A1`).

---

## 4. Decks, Cards, CSV Import & Library
- **Word Normalization:** `trim().replace(/\s+/g, ' ').toLowerCase()`. Unique per `(deck_id, word_normalized)`.
- **CSV/TSV Import:** Max `1,000,000` chars, max `2,000` rows, UTF-8 BOM stripped, supports dry-run preview (`dryRun: true`) and commit (`dryRun: false`).
- **Library Cloning:** One-click clone per `(user_id, source_library_deck_id)`. Re-adding returns the existing deck with `alreadyAdded: true`.
- **Background Difficulty Scoring:** Adding cards, importing cards, or cloning a library deck triggers `scoreDeckInBackground` via `ctx.waitUntil` (batches of 40 words to Gemini, cached in `word_difficulty`, does not consume user AI quota).

---

## 5. AI Features & Quotas
- **Tasks:** `autofill` (single word -> Vietnamese meaning, IPA, POS, example) and `text_to_deck` (20..5000 chars -> Vietnamese title + up to 30 cards).
- **Caching:** Keyed by `sha256Hex("${task}\n${LLM_MODEL}\n${input}")` in `ai_cache`. Cache hits are free and do **not** decrement `aiDailyLimit`.
- **Daily Quota:** Counts `ai_generation_logs` where `status = 'success'` and `task IN ('autofill', 'text_to_deck')` since local midnight in user's timezone.

---

## 6. Billing (VNPay)
- Price and duration (`days`) are snapshotted into `payments` when `POST /v1/billing/checkout` is called.
- Checkout URL expires in 15 minutes (GMT+7). Pending payments > 15 min old are treated as `expired` in admin reporting.
- Both IPN (`GET /v1/billing/vnpay/ipn`) and Return (`GET /v1/billing/vnpay/return`) verify HMAC-SHA512 signature and atomically transition `status = 'pending'` -> `'paid' | 'failed'` inside a transaction to prevent double-crediting.
- On `'paid'`, extends `users.premiumUntil` from `greatest(coalesce(premium_until, now()), now()) + days`.
