# 21 — Android Implementation Roadmap (8 Phases)

> **Rule:** Do NOT start Phase 1 until Pending Decisions (`24_PENDING_DECISIONS.md`) are confirmed.

---

## Phase 1 — Project Foundation
- **Goal:** Working Expo Development Build skeleton running on Xiaomi Redmi Note 15 Pro 5G.
- **Tasks:** Initialize Expo TS project, install aligned dependencies (`npx expo install`), configure Expo Router, NativeWind, `app.config.ts` (env validation), folder structure (`src/`), Design System primitives (`src/components/ui/`), and `src/api/client.ts`.
- **Dependencies:** Confirmed `Application ID`, `API_URL`, and Auth transport decision.
- **Expected Files:** `package.json`, `app.config.ts`, `tailwind.config.js`, `app/_layout.tsx`, `src/theme/*`, `src/components/ui/*`, `src/api/client.ts`.
- **Done Criteria:** Dev Build APK compiles on Windows 11, installs via USB Debugging on Redmi Note 15 Pro 5G, and reaches `GET /v1/health`.
- **Test Cases:** `env.ts` validation tests, `ApiError` normalization tests.
- **Risks:** NativeWind + Reanimated Metro config mismatch; Android USB driver / ADB setup.

## Phase 2 — Authentication & Onboarding
- **Goal:** Complete auth lifecycle, session persistence, route guards, and onboarding.
- **Tasks:** `AuthStore`, Login, Register, Verify Email, Forgot/Reset Password, `401` refresh deduplication, Logout, 5-step Onboarding Survey, Placement Test, Trial Heartbeat (`AppState`-aware).
- **Dependencies:** Phase 1 + Auth transport resolution (Cookie Jar vs Bearer).
- **Expected Files:** `app/(auth)/*`, `app/(onboarding)/*`, `src/api/auth.api.ts`, `me.api.ts`, `placement.api.ts`, `src/stores/auth.store.ts`.
- **Done Criteria:** User can register, verify, login, kill & reopen app with session preserved, complete onboarding/placement, and logout.
- **Test Cases:** Token refresh deduplication unit test, route guard redirect tests.
- **Risks:** OEM cookie-jar eviction if Backend remains cookie-only.

## Phase 3 — Core User Features
- **Goal:** Dashboard, Decks CRUD, Cards CRUD, CSV Import, Library Browse/Clone, Profile & TTS Settings.
- **Tasks:** Bottom tabs (`(tabs)/*`), Deck list (search/sort/pagination), Deck detail + Card CRUD, CSV/TSV file picker (`dryRun` + commit), Library browse + clone, Profile + Password + `expo-speech` Voice Settings.
- **Dependencies:** Phase 2.
- **Expected Files:** `app/(tabs)/*`, `app/decks/[id]/index.tsx`, `import.tsx`, `app/library/[id].tsx`, `app/settings/voice.tsx`, `src/services/tts.service.ts`.
- **Done Criteria:** All CRUD flows, `402 free_deck_limit` handling, and TTS playback work on physical device.
- **Test Cases:** CSV file size/type guard tests, `CardForm` Zod validation tests.
- **Risks:** Large deck list scroll performance (use `FlatList` with `keyExtractor`).

## Phase 4 — Learning & Review (SM-2)
- **Goal:** Flashcard study session, daily due review, Quiz mode, and offline review queue.
- **Tasks:** Swipeable/flippable Flashcard UI (`Reanimated` + `GestureHandler`), `responseMs` timer, UUID `clientReviewId` generation, `POST /v1/reviews`, offline queue persistence & flush, Quiz mode (`/decks/[id]/quiz`).
- **Dependencies:** Phase 3.
- **Expected Files:** `app/decks/[id]/study.tsx`, `quiz.tsx`, `app/(tabs)/review.tsx`, `src/features/study/*`, `src/services/offline-queue.service.ts`.
- **Done Criteria:** Study & Quiz update SM-2 `due_at` and decrement `dueCount`; offline reviews sync cleanly on reconnect without duplicates.
- **Test Cases:** Offline queue deduplication/retry tests, responseMs clamping (`<= 600000`).
- **Risks:** Gesture conflicts between card swipe and Expo Router back-swipe (`gestureEnabled: false`).

## Phase 5 — Advanced Features (AI, Charts & Billing)
- **Goal:** AI Autofill, AI Text-to-Deck, SVG Progress Charts, and VNPay Checkout.
- **Tasks:** AI Autofill inside Card dialog, Text-to-Deck screen (`/decks/from-text`), `GET /v1/ai/quota`, `react-native-svg` Timeline & Forgetting Curve charts, Pricing & VNPay checkout (`WebView` / `CustomTabs` + `/billing-return` + plan polling).
- **Dependencies:** Phase 4 + VNPay mobile return decision.
- **Expected Files:** `app/decks/from-text.tsx`, `app/pricing.tsx`, `app/billing-return.tsx`, `src/features/dashboard/ProgressCharts.tsx`.
- **Done Criteria:** Premium gating (`402`), AI generation, charts, and VNPay sandbox payment succeed end-to-end.
- **Test Cases:** Chart data mapping tests, `402` upgrade flow tests.
- **Risks:** VNPay WebView redirect interception or bank app deep-link switching.

## Phase 6 — Admin Partial
- **Goal:** Mobile admin triage for `user.role === 'admin'`.
- **Tasks:** Admin Overview KPIs, User search & detail, Support actions (grant/revoke premium, trial, lock/unlock, logout-all, verify email), Quick settings (`aiEnabled`, `announcement`).
- **Dependencies:** Phase 2 & 3.
- **Expected Files:** `app/(admin)/*`, `src/api/admin.api.ts`, `src/features/admin/*`.
- **Done Criteria:** Admin can inspect and triage a user from mobile; non-admins are blocked.
- **Test Cases:** Role guard tests (`role !== 'admin'` redirected).
- **Risks:** Accidental destructive action (mitigated via confirmation modal + required `reason`).

## Phase 7 — Testing & Optimization
- **Goal:** Comprehensive verification on Xiaomi Redmi Note 15 Pro 5G.
- **Tasks:** Unit/component tests (`jest-expo`), API contract smoke tests, UI/UX & keyboard/safe-area audit on Redmi Note 15 Pro 5G, memory/FPS profiling during 50+ card study sessions, security audit (no tokens in logs/`AsyncStorage`).
- **Dependencies:** Phases 1–6.
- **Done Criteria:** Zero critical/high bugs, smooth 60fps flashcard animations, all tests passing.

## Phase 8 — APK Release
- **Goal:** Production-ready installable Android APK.
- **Tasks:** Finalize `applicationId`, display name, app icon, adaptive icon, splash screen, `versionCode`/`versionName`, production `EXPO_PUBLIC_API_URL`, release signing keystore, build APK (`eas build --platform android --profile preview` or local Gradle release), write installation & QA guide.
- **Dependencies:** Phase 7 + Production API URL & Branding decisions.
- **Done Criteria:** Signed APK installs cleanly on Redmi Note 15 Pro 5G and passes full smoke test against production API.
