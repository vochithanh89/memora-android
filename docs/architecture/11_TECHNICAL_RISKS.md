# 11 — Technical Risks & Mobile Compatibility Analysis

> **Survey Date:** 2026-12-08  
> **Note:** Distinguishes **Actual Codebase Facts/Blockers** from **Recommended Mitigations/Improvements**.

---

## 1. Critical Blockers (Actual Codebase Facts)

### R1. Cookie-Only Authentication (`memora-api/src/middlewares/auth.ts`, `src/routes/auth.ts`)
- **Fact:** `requireAuth` reads `access_token` **strictly from cookies** (`getCookie(c, 'access_token')`), and `POST /v1/auth/refresh` reads `refresh_token` **strictly from cookies**. Neither endpoint accepts `Authorization: Bearer <token>` or a JSON body `{ refreshToken }`, nor do login/refresh responses return tokens in JSON.
- **Mobile Impact:** React Native `fetch` cookie jars on Android (`CookieManager`) can be inconsistent across app restarts, redirects, and `httpOnly` cookies cannot be read by JS for `SecureStore` persistence.
- **Mitigation Options:**
  - *Option A (Recommended if backend bearer support is later approved):* Add optional `Bearer` token header support + JSON token return for mobile clients in `memora-api` (requires explicit backend task).
  - *Option B (Zero backend change):* Use a native cookie-jar / custom fetch client with `credentials: 'include'` and verify `Set-Cookie` persistence across cold starts on Android.

### R2. Google OAuth Hardcoded Web Redirect (`memora-api/src/services/google.ts`, `src/routes/google.ts`)
- **Fact:** `redirect_uri` is hardcoded to `${APP_URL}/api/v1/auth/google/callback`, and `/callback` validates `next` via `safeNextPath` (must start with `/`, rejects `http://` or custom schemes like `memora://`) and sets `httpOnly` cookies on a `302` redirect to `${APP_URL}${next}`.
- **Mobile Impact:** `WebBrowser.openAuthSessionAsync` in Expo expects a redirect back to a custom scheme (`memora://...`) or App Link, and cookies set inside Chrome Custom Tabs are **isolated** from React Native's `fetch` cookie jar.
- **Mitigation:** Without backend support for a mobile deep-link callback or native Google Sign-In ID-token exchange endpoint, Google OAuth on Android will not transfer session cookies back to the RN app.

### R3. VNPay Return URL Hardcoded to Web (`memora-api/src/services/billing.ts`)
- **Fact:** `vnp_ReturnUrl` is hardcoded to `${env.APP_URL}/billing/return`.
- **Mobile Impact:** After paying in Chrome Custom Tabs / WebView, VNPay redirects to the Web URL. If opened in an in-app `WebView` or `CustomTabs` with an App Link / URL interception on `/billing/return`, the mobile app can capture the `vnp_*` query parameters and call `GET /v1/billing/vnpay/return` with its own session, OR rely on VNPay IPN (`GET /v1/billing/vnpay/ipn`) + polling `GET /v1/billing/plan`.

---

## 2. Medium Risks & Platform Differences

### R4. Web Libraries Not Reusable in React Native
- **Fact:** `memora-frontend` uses `window.speechSynthesis`, `localStorage`, `ResizeObserver` + HTML `<svg>`, `document`/`window` events, and `radix-ui` / `sonner` DOM libraries.
- **Mitigation:** Replace with `expo-speech`, `AsyncStorage`/`MMKV`, `react-native-svg` (or `victory-native`), `react-native-gesture-handler` / `reanimated` for flashcard swipes, and RN toast/modal primitives.

### R5. Trial Heartbeat & App Lifecycle
- **Fact:** `POST /v1/me/trial/heartbeat` expects a beat every ~30s (max 120s gap, +60s cap per beat).
- **Mitigation:** Tie heartbeat timer to React Native `AppState` (`'active'` only; pause immediately on `'background'`/`'inactive'`) so users don't burn trial seconds while backgrounded.

### R6. File Upload / CSV Import
- **Fact:** `POST /v1/decks/:id/cards/import` expects `{ csv: string, dryRun: boolean }` JSON (not `multipart/form-data`).
- **Mitigation:** Use `expo-document-picker` + `expo-file-system` (`readAsStringAsync`) to read `.csv`/`.tsv`/`.txt` up to 1MB and send as JSON string.

### R7. Offline & Sync
- **Fact:** `POST /v1/reviews` already supports idempotency via `clientReviewId` (UUID), which makes offline review queuing safe to implement on mobile.
- **Mitigation (Improvement):** Queue `POST /v1/reviews` payloads in local SQLite/MMKV when offline and flush on reconnect.

### R8. Deep Linking & Email Verification / Password Reset
- **Fact:** Emails sent by Resend link to `${APP_URL}/verify-email?token=...` and `${APP_URL}/reset-password?token=...`.
- **Mitigation:** Configure Android App Links (`assetlinks.json` on `APP_URL`) or allow users to paste the token / open in browser.

### R9. Push Notifications
- **Fact:** Backend has no push notification service, device token table, or Cloudflare Cron triggers (`scheduled` handler is absent).
- **Mitigation (Improvement):** Use local scheduled notifications (`expo-notifications`) on Android for daily study reminders based on `dueCount`, requiring zero backend changes.
