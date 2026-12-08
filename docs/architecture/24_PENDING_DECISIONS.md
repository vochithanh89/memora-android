# 24 — Pending Decisions & Verification Items

> **Status:** Must be reviewed and confirmed by the user before starting Phase 1 implementation.

---

### PD-01: Authentication Transport (`httpOnly` Cookies vs Bearer Token) — **RESOLVED**
- **Decision (2026-12-08):** Approved Option B. `memora-api` now supports `Authorization: Bearer <jwt>` and `/v1/auth/mobile/*` JSON endpoints; Android stores tokens in `expo-secure-store`; Web continues using `httpOnly` cookies.

### PD-02: Google OAuth on Android — **RESOLVED**
- **Decision (2026-12-08):** Approved Option A. Google Sign-In is deferred on Android v1; launch with email/password auth.

### PD-03: VNPay Checkout Handling on Mobile
- **Fact:** `vnp_ReturnUrl` is hardcoded to `${APP_URL}/billing/return`.
- **Options:**
  1. **Option A (Recommended — Zero Backend Change):** Open `paymentUrl` in an in-app `react-native-webview`, intercept navigation to `${APP_URL}/billing/return?...`, extract `vnp_*` query params, and call `GET /v1/billing/vnpay/return` from the app's authenticated API client (plus poll `GET /v1/billing/plan` as fallback).
  2. **Option B:** Open external browser (`expo-web-browser`) and rely on VNPay IPN + manual "Refresh Plan" / polling when returning to the app.

### PD-04: API Base URLs (Development & Production) — **PARTIALLY VERIFIED**
- **Verified (`memora-api/wrangler.jsonc`, `package.json`):**
  - `wrangler.jsonc` comment notes production worker URL `https://api.memora-2ba.workers.dev` (not yet live-verified).
  - Local dev runs via `wrangler dev --port 8787` (`http://localhost:8787`, or `adb reverse tcp:8787 tcp:8787` / PC LAN IP for Redmi Note 15 Pro 5G).
- **Remaining:** Confirm with user whether `https://api.memora-2ba.workers.dev` is the final production API base URL for Android.

### PD-05: App Identity & Branding — **PARTIALLY RESOLVED**
- **Resolved:** Android `applicationId` = `com.memora.app`.
- **Remaining:** Display Name (`MEMORA` recommended) and final App Icon / Splash Screen PNG assets.

### PD-06: Offline Policy, Storage & Notification Permissions
- **Options (Recommended defaults):**
  - **Offline Policy:** Queue `POST /v1/reviews` locally and cache last-fetched decks/cards via React Query persistence; full offline deck creation is out of scope.
  - **Storage Permission:** Use Android scoped Storage Access Framework via `expo-document-picker` (no broad `READ_EXTERNAL_STORAGE` permission needed).
  - **Notifications:** Local daily study reminder via `expo-notifications` (opt-in on Android 13+ `POST_NOTIFICATIONS`), no backend push server needed.

### PD-07: Admin Android Scope Approval
- **Recommended:** Approve the subset in `19_ANDROID_FEATURE_SPECIFICATION.md` §2 (Overview KPIs, User Search/Detail/Support Actions, Quick Settings toggle) and keep heavy tables/CRUD on Web Admin.
