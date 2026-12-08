# 17 — Android Authentication Design

> **Basis:** `04_AUTHENTICATION_AUTHORIZATION.md`, `25_MOBILE_AUTHENTICATION_API_CONTRACT.md`

---

## 1. Authentication Mechanism (Implemented on `memora-api`)
- `memora-api` now supports **Bearer Token Authentication** via `Authorization: Bearer <accessToken>` in `requireAuth` while preserving `httpOnly` cookies for Web.
- Mobile-specific JSON endpoints (`/v1/auth/mobile/login`, `/v1/auth/mobile/refresh`, `/v1/auth/mobile/logout`) return and accept `{ accessToken, refreshToken }` in JSON without setting cookies.

---

## 2. Session Storage & Persistence (`expo-secure-store`)
- Store `accessToken` and `refreshToken` in `expo-secure-store` (Android Keystore-backed encryption).
- On app launch: read tokens from `SecureStore`, call `GET /v1/me` with `Authorization: Bearer <accessToken>`. If `401`, client automatically calls `POST /v1/auth/mobile/refresh` with `{ refreshToken }`, saves the rotated pair, and retries `GET /v1/me`.

---

## 3. Auth Flows

### 3.1 Email/Password Login & Register
- **Register:** `POST /v1/auth/register` with `{ email, password, name, timezone }`. Shows "Check your email" screen with 60s cooldown `POST /v1/auth/resend-verification`.
- **Login:** `POST /v1/auth/mobile/login` with `{ email, password }`.
  - `200`: saves `accessToken` + `refreshToken` to `SecureStore`, stores `user` in `AuthStore`, navigates to `/(onboarding)/survey` if `needsOnboarding`, else `/(tabs)`.
  - `403 email_not_verified`: offers inline "Resend verification email" button.
  - `403 account_locked`: shows locked reason screen and blocks access.

### 3.2 Logout
- Reads `refreshToken` from `SecureStore`, calls `POST /v1/auth/mobile/logout` (`{ refreshToken }`), deletes tokens from `SecureStore`, clears React Query cache (`queryClient.clear()`), and navigates to `/(auth)/login`.

### 3.3 Session Restoration & Expiry
- Root `_layout.tsx` triggers `bootstrapSession()` (`GET /v1/me` with transparent `401` -> `POST /v1/auth/mobile/refresh` retry).
- If `401` after refresh or `403 account_locked`: `clearSession()` + `queryClient.clear()` + redirect to `/(auth)/login`.

### 3.4 Google OAuth on Android
- **Deferred (PD-02):** Google Sign-In is not included in Android v1.
