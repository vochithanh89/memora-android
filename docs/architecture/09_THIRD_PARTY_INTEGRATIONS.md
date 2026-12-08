# 09 — Third-Party Integrations

> **Sources:** `memora-api/src/ai/llm-client.ts`, `src/lib/vnpay.ts`, `src/lib/email.ts`, `src/services/google.ts`, `memora-api/wrangler.jsonc`

---

## 1. Google Gemini API (AI)
- **Usage:** `autofill`, `text_to_deck`, and background `difficulty` scoring (`word_difficulty`).
- **Endpoint:** `https://generativelanguage.googleapis.com/v1beta/models/{LLM_MODEL}:generateContent`
- **Model:** `gemini-3.5-flash-lite` (configured in `wrangler.jsonc` `LLM_MODEL`).
- **Auth:** `x-goog-api-key: env.LLM_API_KEY` (Worker secret).
- **Behavior:** Structured JSON output (`responseMimeType: 'application/json'`, `responseSchema`), retries on 429/5xx/network errors (500ms, 1500ms) + 1 retry on JSON/Zod validation failure.

## 2. VNPay Payment Gateway (v2.1.0)
- **Usage:** Premium subscription checkout (VND).
- **Sandbox URL:** `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html` (`VNPAY_PAYMENT_URL`).
- **Secrets:** `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`.
- **Signing:** HMAC-SHA512 over sorted `vnp_*` query parameters (PHP `urlencode` style).
- **Callbacks:**
  - Server-to-server IPN: `GET /v1/billing/vnpay/ipn`
  - Browser Return URL: `${APP_URL}/billing/return` -> frontend calls `GET /v1/billing/vnpay/return`.

## 3. Resend Email API
- **Usage:** Email verification (`verify_email`, 24h TTL) and password reset (`reset_password`, 1h TTL).
- **Endpoint:** `https://api.resend.com/emails`
- **Config:** `RESEND_API_KEY` (secret), `EMAIL_FROM`.
- **Dev Fallback:** Logs email payload to console when `APP_ENV === 'development'` or `RESEND_API_KEY` is unset.

## 4. Google OAuth 2.0 / OpenID Connect
- **Usage:** One-click Sign in with Google.
- **Endpoints:** `https://accounts.google.com/o/oauth2/v2/auth`, `https://oauth2.googleapis.com/token`.
- **Config:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- **Flow:** Authorization Code + PKCE (`S256`), `redirect_uri = ${APP_URL}/api/v1/auth/google/callback`.

## 5. Cloudflare Platform Services
- **Hyperdrive:** Connection pooling to PostgreSQL (`HYPERDRIVE` binding).
- **Rate Limiting:** `AUTH_RATE_LIMITER` (10 req/60s) and `EMAIL_RATE_LIMITER` (5 req/60s) per `cf-connecting-ip`.
- **Service Bindings:** `memora-frontend` binds directly to `memora-api` (`API` -> `api`).
