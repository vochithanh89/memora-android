# 12 — Source Analysis Index

> **Survey Date:** 2026-12-08  
> **Rule:** Do not re-read files listed as `Verified` unless their commit SHA or working tree changes.

---

## 1. `memora-api` (`main` @ `e89e1351bfd4e2fedc1e5e4aee65ada322316e96`)

| File Path | Scope Analyzed | Status |
|---|---|---|
| `package.json`, `wrangler.jsonc` | Dependencies, Cloudflare bindings (Hyperdrive, Rate Limiters), env vars | Verified |
| `src/env.ts`, `src/app.ts`, `src/index.ts` | Worker entrypoint, Hono app setup, `/v1` route mounting | Verified |
| `src/db/schema.ts`, `src/db/client.ts` | All 19 tables, 8 pgEnums, indexes, constraints, `pg.Pool` setup | Verified |
| `src/middlewares/auth.ts`, `db.ts`, `error.ts`, `premium.ts`, `rate-limit.ts` | Cookie JWT auth, admin promotion, per-request DB, error handling, trial/premium gating, IP rate limits | Verified |
| `src/lib/cookies.ts`, `errors.ts`, `ids.ts`, `password.ts`, `redirect.ts`, `tokens.ts`, `validate.ts`, `email.ts`, `schemas.ts`, `vnpay.ts`, `csv.ts` | Cookies, error shapes, PBKDF2, JWT/refresh tokens, Zod schemas, VNPay HMAC-SHA512, CSV parser | Verified |
| `src/ai/llm-client.ts` | Gemini REST client, retries, JSON schema validation | Verified |
| `src/srs/sm2.ts`, `src/srs/time.ts` | SM-2 formulas, grading, timezone-aware `due_at` calculation | Verified |
| `src/routes/health.ts`, `auth.ts`, `google.ts`, `me.ts`, `decks.ts`, `cards.ts`, `reviews.ts`, `library.ts`, `ai.ts`, `billing.ts`, `placement.ts`, `settings.ts`, `stats.ts`, `admin.ts`, `admin-content.ts`, `admin-system.ts` | All 16 route files and every HTTP endpoint | Verified |
| `src/services/auth.ts`, `ai.ts`, `billing.ts`, `cards.ts`, `decks.ts`, `difficulty.ts`, `email-auth.ts`, `email-tokens.ts`, `google.ts`, `learner-profile.ts`, `library.ts`, `placement.ts`, `premium.ts`, `quiz.ts`, `settings.ts`, `stats.ts`, `study.ts`, `users.ts` | All domain services & business rules | Verified |
| `src/services/admin/*.ts` (`ai.ts`, `audit.ts`, `library.ts`, `overview.ts`, `revenue.ts`, `system.ts`, `users.ts`, `words.ts`) | All 8 admin service modules | Verified |
| `docs/architecture.md`, `features.md`, `sm2.md`, `hlr.md` | Cross-checked against actual code; HLR cancellation & schema diffs noted | Verified |

---

## 2. `memora-frontend` (`main` @ `0086b97de87898e191170645e0825ba1651992b1`)

| File Path | Scope Analyzed | Status |
|---|---|---|
| `package.json`, `astro.config.mjs`, `wrangler.jsonc`, `tsconfig.json`, `components.json`, `src/styles/global.css` | Stack versions, Cloudflare Service Binding `API`, Tailwind/shadcn config | Verified |
| `src/middleware.ts`, `src/pages/api/[...path].ts` | SSR session resolution, 401 refresh, route guards, `/api/*` proxy | Verified |
| `src/lib/*.ts` (20 files) | `api.ts`, `server-api.ts`, `server-fetch.ts`, `session.ts`, `cookies.ts`, `types.ts`, `admin-types.ts`, `admin.ts`, `errors.ts`, `levels.ts`, `onboarding.ts`, `part-of-speech.ts`, `plan.ts`, `settings.ts`, `status.ts`, `tts.ts`, `validation.ts`, `use-form.ts`, `use-hydrated.ts`, `utils.ts` | Verified |
| `src/layouts/*.astro` (4 files) | `BaseLayout`, `AuthLayout`, `AppLayout`, `AdminLayout` | Verified |
| `src/pages/**/*.astro` (34 files) | All 22 user pages and 12 admin pages | Verified |
| `src/islands/*.tsx` (28 files) & `src/components/*` key components | All interactive islands, API calls, TTS, charts, forms | Verified |

---

## 3. Architecture & Design Documents Produced (Prompt 02 — 2026-12-08)
No additional source files in `memora-api` or `memora-frontend` were re-read. Design documents `13`–`24` were synthesized strictly from `00`–`12` and `ANALYSIS_MANIFEST.md`:
- `13_ANDROID_SYSTEM_ARCHITECTURE.md` through `24_PENDING_DECISIONS.md` (all `Complete — Awaiting User Review`).

---

## 4. Mobile Authentication Implementation (Prompt 03 — 2026-12-08)
- **Backend Files Read:** `src/middlewares/auth.ts`, `src/routes/auth.ts`, `src/routes/me.ts`, `src/services/auth.ts`, `src/lib/tokens.ts`, `src/lib/cookies.ts`, `wrangler.jsonc`, `.env.example`, `.dev.vars.example`, `test/auth.test.ts`, `test/helpers.ts`, `test/global-setup.ts`.
- **Backend Files Modified/Created:**
  - Modified: `src/middlewares/auth.ts` (added `resolveAccessToken` supporting `Authorization: Bearer <token>` with cookie fallback)
  - Created: `src/routes/mobile-auth.ts` (`POST /login`, `POST /refresh`, `POST /logout`)
  - Modified: `src/routes/auth.ts` (mounted `.route('/mobile', mobileAuthRoutes)`)
  - Modified: `src/routes/me.ts` (optional `refreshToken` in `POST /password` body to preserve current mobile session)
  - Created: `test/mobile-auth.test.ts` (12 mobile auth test cases + Web cookie regression tests — not executed locally due to missing `node_modules` and offline PostgreSQL)
- **Documentation Created:** `25_MOBILE_AUTHENTICATION_API_CONTRACT.md` + updated `04`, `05`, `16`, `17`, `23`, `24`, `12`, `ANALYSIS_MANIFEST.md`.
