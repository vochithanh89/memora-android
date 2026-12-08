# 04 — Authentication & Authorization

> **Sources:** `memora-api/src/middlewares/auth.ts`, `premium.ts`, `rate-limit.ts`, `src/lib/cookies.ts`, `password.ts`, `tokens.ts`, `src/services/auth.ts`, `google.ts`, `email-auth.ts`, `email-tokens.ts`

---

## 1. Password Hashing (`src/lib/password.ts`)
- **Algorithm:** PBKDF2-SHA256 via Web Crypto (`crypto.subtle`).
- **Parameters:** `100,000` iterations, `16`-byte random salt, `256`-bit derived key.
- **Format:** `pbkdf2$100000$<base64_salt>$<base64_hash>`.
- **Verification:** Constant-time bytewise XOR comparison. Dummy verification runs on missing users or Google-only (`passwordHash === null`) accounts to prevent timing-based email enumeration.

---

## 2. Token Architecture & Storage

### 2.1 Access Token
- **Format:** HS256 JWT (`hono/jwt`), signed with `env.JWT_SECRET`.
- **Payload:** `{ sub: userId, iat, exp }`.
- **TTL:** `900` seconds (15 minutes).
- **Transport:** `httpOnly` cookie named `access_token` (Web) OR `Authorization: Bearer <token>` header (Mobile).

### 2.2 Refresh Token
- **Format:** 32 random bytes base64url-encoded (`generateToken()`).
- **Storage:** Server stores `sha256Hex(token)` in `refresh_tokens.token_hash`.
- **TTL:** `2,592,000` seconds (30 days).
- **Transport:** `httpOnly` cookie named `refresh_token` (Web) OR JSON body `{ refreshToken }` on `/v1/auth/mobile/*` (Mobile).

### 2.3 Cookie Attributes (`src/lib/cookies.ts`)
- `path: '/'`
- `httpOnly: true`
- `sameSite: 'Lax'`
- `secure: env.APP_ENV !== 'development' && env.APP_ENV !== 'test'`
- No `domain` attribute set.

### 2.4 Refresh Token Rotation & Reuse Detection (`rotateRefreshToken`)
1. Atomically updates `refresh_tokens` (`WHERE token_hash = ... AND revoked_at IS NULL AND expires_at > now()`) setting `revoked_at = now(), rotated_at = now()`, then issues a new `(access_token, refresh_token)` pair.
2. **Grace Window (`10,000` ms):** If the token was already rotated within the last 10 seconds (e.g., concurrent tab requests), returns `204` without resetting cookies (`status: 'grace'`).
3. **Reuse Detection:** If rotated > 10 seconds ago, revokes **all** active refresh tokens for that `userId` (`revokeAllSessions`) and returns `401 invalid_refresh_token` + clears cookies.

---

## 3. Google OAuth 2.0 + PKCE Flow (`src/routes/google.ts`, `src/services/google.ts`)
1. `GET /v1/auth/google/start?next=...&tz=...`
   - Validates `next` via `safeNextPath` (must start with `/`, not `//` or `/\`, default `/dashboard`).
   - Generates `state` and PKCE `codeVerifier` (`S256`).
   - Stores `{ state, codeVerifier, next, timezone }` base64-encoded in `oauth_state` cookie (`maxAge: 600`s).
   - Redirects (`302`) to `https://accounts.google.com/o/oauth2/v2/auth` with `redirect_uri = ${APP_URL}/api/v1/auth/google/callback`, `scope = 'openid email profile'`, `prompt = 'select_account'`.
2. `GET /v1/auth/google/callback`
   - Reads and immediately deletes `oauth_state` cookie (`takeOAuthCookie`).
   - Exchanges `code` + `codeVerifier` at `https://oauth2.googleapis.com/token`.
   - Validates `id_token` claims (`iss`, `aud`, `exp`, `sub`, `email`, `email_verified`).
   - Links or creates user:
     - Existing `(google, sub)` link → signs in.
     - Existing user with matching `email`: if `!emailVerifiedAt`, clears `passwordHash`, sets `emailVerifiedAt = now()`, revokes all sessions (prevents pre-account hijacking), then links `oauth_accounts`.
     - New user → creates user with `passwordHash: null`, `emailVerifiedAt: now()`, `abGroup`.
   - Sets `access_token` and `refresh_token` cookies and redirects (`302`) to `${APP_URL}${next}`.

> **Mobile Note:** `redirect_uri` is hardcoded to `${APP_URL}/api/v1/auth/google/callback` and session tokens are returned via `Set-Cookie` on a `302` redirect to `${APP_URL}${next}`. See `11_TECHNICAL_RISKS.md` for mobile OAuth implications.

---

## 4. Email Verification & Password Reset
- **Tokens:** 256-bit random token; DB stores `sha256Hex(token)` in `email_tokens` (`purpose`: `'verify_email' | 'reset_password'`).
- **TTLs:** `verify_email` = 24 hours; `reset_password` = 1 hour.
- **Cooldown:** `60,000` ms (60s) per user per purpose. Creating a new token marks prior unused tokens of the same purpose `used_at = now()`.
- **Effects:**
  - `POST /v1/auth/verify-email`: marks `emailVerifiedAt` and sets session cookies.
  - `POST /v1/auth/reset-password`: updates `passwordHash`, sets `emailVerifiedAt`, revokes all sessions, clears cookies.

---

## 5. Authorization, Roles & Gating

### 5.1 `requireAuth` (`src/middlewares/auth.ts`)
- Reads `Authorization: Bearer <token>` header first if present; otherwise falls back to `access_token` cookie. (If `Authorization` header is present but malformed/invalid, rejects immediately without falling back to cookie.)
- Verifies JWT signature & expiration.
- Queries `users` by `id`. Rejects with `401 unauthorized` if user not found or `lockedAt !== null`.
- **Bootstrap Admin Promotion:** If user's lowercase email is in `env.ADMIN_EMAILS` and `emailVerifiedAt` is set, automatically updates `users.role = 'admin'`.
- Sets `c.var.userId` and `c.var.userRole` (`'user' | 'admin'`).

### 5.2 `requireAdmin`
- Checks `c.var.userRole === 'admin'`; otherwise throws `403 forbidden`.

### 5.3 `requirePremium` (`src/middlewares/premium.ts`)
- Bypassed if `c.var.userRole === 'admin'`.
- Otherwise checks `premiumUntil > now()` OR `trialSecondsLeft > 0` (recording active trial heartbeat up to 60s if last beat was within 120s).
- Rejects with `402 premium_required` if neither active.

### 5.4 Rate Limiting (`src/middlewares/rate-limit.ts`)
- Keyed by `cf-connecting-ip` (fallback `'unknown'`).
- `AUTH_RATE_LIMITER` (`10` req / `60`s): `POST /v1/auth/register`, `POST /v1/auth/login`.
- `EMAIL_RATE_LIMITER` (`5` req / `60`s): `POST /v1/auth/resend-verification`, `POST /v1/auth/forgot-password`.
- Exceeding returns `429 rate_limited`.
