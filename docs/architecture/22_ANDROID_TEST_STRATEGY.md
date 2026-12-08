# 22 — Android Test Strategy

> **Stack:** `jest` + `jest-expo` + `@testing-library/react-native` + Physical Device QA (Xiaomi Redmi Note 15 Pro 5G)

---

## 1. Test Pyramid

### 1.1 Unit Tests (`__tests__/unit/`)
- **API Client (`src/api/client.ts`):**
  - `ApiError` parsing (`400 validation_error` with `fields`, `402`, `429`, network timeout).
  - Concurrent `401` refresh deduplication (3 parallel calls trigger only 1 `POST /v1/auth/refresh`).
- **Validation & Utils:**
  - Zod schemas matching `memora-api` (password 8..128, deck title 1..120, card fields, text-to-deck 20..5000).
  - `responseMs` clamping (`0..600000`), UUID generation, offline review queue enqueue/dequeue/retry.

### 1.2 Component & Hook Tests (`__tests__/components/`)
- `@testing-library/react-native` for `LoginForm`, `CardFormDialog`, `FlashcardSession`, `QuizSession`, `PremiumGate`.
- Verify Loading, Empty, Error, and Success states for all list/detail screens.
- Verify role guard (`user.role !== 'admin'` hides Admin UI and blocks `(admin)` routes).

### 1.3 Integration & API Contract Tests
- Run against local `memora-api` (`wrangler dev --port 8787`) or staging environment:
  - Auth lifecycle (register -> verify -> login -> `/v1/me` -> refresh -> logout).
  - Cookie persistence across app cold-start (critical if Backend remains cookie-only).
  - Idempotent `POST /v1/reviews` with duplicate `clientReviewId`.

### 1.4 Physical Device QA Checklist (Xiaomi Redmi Note 15 Pro 5G)
- **Hardware & OS:** MIUI / HyperOS background battery optimization vs `AppState` trial heartbeat, back-gesture vs flashcard swipe conflict, soft keyboard covering bottom inputs, notch/cutout & 3-button/gesture navigation bar `SafeArea` insets.
- **Audio:** `expo-speech` English (`en-US` / `en-GB`) voice availability and playback speed/pitch.
- **Payments:** VNPay sandbox checkout flow inside `WebView` / `CustomTabs` and return state refresh.
- **Performance:** Frame rate during flashcard flip/swipe and scrolling 200+ cards in a deck.
