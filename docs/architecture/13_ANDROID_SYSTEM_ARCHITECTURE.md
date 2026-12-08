# 13 — Android System Architecture (`MEMORA-ANDROID`)

> **Date:** 2026-12-08  
> **Basis:** Verified `docs/architecture/00`–`12` (`ANALYSIS_MANIFEST.md`). Zero source re-scan performed.  
> **Platform:** React Native + Expo (Expo Development Build) + Expo Router + NativeWind + TypeScript

---

## 1. Architecture Assessment (Reuse vs Adjust vs Exclude)

| Category | Scope | Decision |
|---|---|---|
| **Direct Reuse on Android** | Auth (email/password, register, verify, reset), Onboarding survey, Placement Test, Dashboard Overview, Decks CRUD, Cards CRUD, CSV/TSV Import, Flashcard Study (SM-2), Daily Due Review, Quiz Mode, Library Browse & Clone, AI Autofill, AI Text-to-Deck, Timeline & Forgetting Curve, Profile & Trial Heartbeat | **Implement** against existing `/v1/*` endpoints |
| **Adjust UX for Mobile** | Flashcard study (native gesture swipe + `expo-speech` TTS), Charts (`react-native-svg` instead of HTML SVG/`ResizeObserver`), Trial Heartbeat (`AppState`-aware pause on background), CSV Import (`expo-document-picker` + `expo-file-system`), VNPay Checkout (Custom Tabs / in-app WebView + return URL/IPN polling) | **Adapt UI/native layer** while keeping Backend contract identical |
| **Needs Verification / Decision** | Cookie-only auth persistence in RN (`httpOnly` cookies vs Bearer), Google OAuth redirect (`APP_URL` hardcoded), Production API Base URL | **Pending Decision** (`24_PENDING_DECISIONS.md`) |
| **Exclude from Mobile (Web Admin Only)** | Admin Library CRUD, Word difficulty bulk table, Revenue CSV export, AI cache/logs tables, System diagnostics, Audit logs | **Keep on Web Admin** |

---

## 2. Application Architecture

### 2.1 App Entry Point & Provider Tree
- **Entry:** `expo-router/entry` (`app/_layout.tsx`).
- **Root Providers (`src/providers/AppProviders.tsx`):**
  1. `GestureHandlerRootView` (gestures & bottom sheets)
  2. `SafeAreaProvider` (edge-to-edge Android insets)
  3. `QueryClientProvider` (`@tanstack/react-query` for server state, caching, retries, focus refetch)
  4. `AuthProvider` (session bootstrap, user state, 401 refresh handling, trial heartbeat controller)
  5. `ThemeProvider` (Light/Dark theme tokens via NativeWind `colorScheme`)
  6. `ToastProvider` (global non-blocking notifications)

### 2.2 State Management Strategy
| State Type | Solution | Responsibility |
|---|---|---|
| **Server State** | `@tanstack/react-query` | Decks, cards, library, stats, billing plan, admin queries, optimistic updates & cache invalidation |
| **Auth & Global UI State** | `zustand` | Current `User`, `isAuthenticated`, `isBootstrapping`, `dueCount`, active trial countdown, TTS voice preferences |
| **Local Persistent Storage** | `expo-secure-store` + `@react-native-async-storage/async-storage` | `SecureStore`: sensitive auth/session metadata; `AsyncStorage`: non-sensitive preferences (TTS voice/rate/pitch, theme, offline review queue) |
| **Form State** | `react-hook-form` + `zod` (`@hookform/resolvers`) | Schema-validated forms matching `memora-api` constraints |

### 2.3 User Role Handling
- `user.role` (`'user' | 'admin'`) comes from `GET /v1/me`.
- Admin routes live under `app/(admin)/` and are guarded by `useAuthStore((s) => s.user?.role === 'admin')`.
- Non-admin users never see Admin entry points in Profile/Settings and are redirected back to `/(tabs)` if navigating to an admin route.

### 2.4 Error Handling, Loading & Logging
- **API Errors:** Normalized into `ApiError(status, code, message, fields)` and mapped to Vietnamese UI messages (reusing `memora-frontend/src/lib/errors.ts` mapping). `402` (`premium_required` / `free_deck_limit`) triggers an upgrade modal/toast linking to `/pricing`.
- **Loading States:** Skeleton placeholders for lists/cards, inline spinners for mutations, and a dedicated splash/bootstrap gate while resolving initial session.
- **Logging:** Structured logger utility (`src/utils/logger.ts`) enabled in `__DEV__`, stripping PII/tokens in production.

### 2.5 Environment Configuration
- Managed via `app.config.ts` + `EXPO_PUBLIC_*` variables (`EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_APP_ENV`, `EXPO_PUBLIC_WEB_APP_URL`).
- Validated at startup with Zod (`src/constants/env.ts`) so missing `API_URL` fails fast in development.
