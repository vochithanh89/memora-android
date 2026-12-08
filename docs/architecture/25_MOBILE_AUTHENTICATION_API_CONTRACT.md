# 25 — Mobile Authentication API Contract

> **Date:** 2026-12-08  
> **Backend Repo:** `memora-api`  
> **Base Prefix:** `/v1`  
> **Note:** All examples use placeholder values only. Never commit real tokens or credentials.

---

## 1. Overview & Transport Rules
- **Mobile Auth:** Uses `Authorization: Bearer <accessToken>` on protected requests and JSON `{ refreshToken }` for refresh/logout.
- **Web Compatibility:** Web routes (`/v1/auth/login`, `/v1/auth/refresh`, `/v1/auth/logout`) continue to use `httpOnly` cookies unchanged.
- **Header Precedence (`src/middlewares/auth.ts`):** If `Authorization` header is present on a request, `requireAuth` validates the Bearer token and **does not** fall back to cookies if it is invalid/expired. If no `Authorization` header is present, it reads the `access_token` cookie.

---

## 2. Mobile Endpoints

### 2.1 `POST /v1/auth/mobile/login`
- **Auth:** None (Rate limited: `AUTH_RATE_LIMITER`, 10 req / 60s per IP)
- **Request Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "email": "learner@example.com",
  "password": "example-password-123"
}
```
- **Success Response (`200 OK`):**
```json
{
  "user": {
    "id": "00000000-0000-0000-0000-000000000000",
    "email": "learner@example.com",
    "name": "Learner Name",
    "timezone": "Asia/Ho_Chi_Minh",
    "level": "B1",
    "dailyNewLimit": 20,
    "role": "user",
    "isPremium": false,
    "premiumUntil": null,
    "trialSecondsLeft": 600,
    "needsOnboarding": true,
    "hasPassword": true,
    "googleLinked": false
  },
  "accessToken": "<jwt-access-token>",
  "refreshToken": "<opaque-refresh-token>",
  "tokenType": "Bearer",
  "expiresIn": 900
}
```
- **Error Responses:**
  - `400 validation_error` — Invalid input (`fields` map included)
  - `401 invalid_credentials` — Wrong password or unknown email
  - `403 email_not_verified` — Email not verified yet
  - `403 account_locked` — Account locked by admin
  - `429 rate_limited` — Too many attempts

---

### 2.2 `POST /v1/auth/mobile/refresh`
- **Auth:** None (validates `refreshToken` in JSON body)
- **Request Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "refreshToken": "<opaque-refresh-token>"
}
```
- **Success Response (`200 OK`):** Rotates the refresh token (revokes old token, issues new pair):
```json
{
  "accessToken": "<new-jwt-access-token>",
  "refreshToken": "<new-opaque-refresh-token>",
  "tokenType": "Bearer",
  "expiresIn": 900
}
```
- **Error Responses:**
  - `400 validation_error` — Missing/malformed `refreshToken`
  - `401 invalid_refresh_token` — Expired, revoked, unknown, or reused token (reuse past 10s grace revokes all user sessions)
  - `403 account_locked` — Account locked by admin

---

### 2.3 `POST /v1/auth/mobile/logout`
- **Auth:** None (validates `refreshToken` in JSON body)
- **Request Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "refreshToken": "<opaque-refresh-token>"
}
```
- **Success Response (`204 No Content`):** Empty body. Revokes **only** the submitted refresh token; other device sessions remain active.

---

## 3. Reused Existing Endpoints for Mobile

| Action | Method & Path | Auth Header | Notes |
|---|---|---|---|
| **Get Current User** | `GET /v1/me` | `Authorization: Bearer <accessToken>` | Returns `200 { user }` (includes `role`, `isPremium`, `needsOnboarding`) |
| **Change Password** | `POST /v1/me/password` | `Authorization: Bearer <accessToken>` | Optional `refreshToken` in body keeps current mobile session while revoking other devices |
| **Register** | `POST /v1/auth/register` | None | Returns `201 { user }`; sends verification email |
| **Verify Email** | `POST /v1/auth/verify-email` | None | Returns `200 { user }` (also sets Web cookies if browser) |
| **Resend Verification** | `POST /v1/auth/resend-verification` | None | Returns `204` |
| **Forgot Password** | `POST /v1/auth/forgot-password` | None | Returns `204` |
| **Reset Password** | `POST /v1/auth/reset-password` | None | Returns `204` & revokes all sessions |

---

## 4. Token Lifecycle & Security
- **Access Token:** HS256 JWT (`{ sub: userId, iat, exp }`), `expiresIn = 900` seconds (15 minutes). Stateless until expiry; `requireAuth` still checks `users.lockedAt` on every request so locked users are blocked immediately.
- **Refresh Token:** 256-bit random base64url string; server stores only `sha256Hex(token)` in `refresh_tokens.token_hash`; TTL = `2,592,000` seconds (30 days).
- **Role Handling:** `requireAuth` resolves `user.role` (`'user' | 'admin'`) from PostgreSQL; `requireAdmin` enforces `role === 'admin'` (`403 forbidden`).
