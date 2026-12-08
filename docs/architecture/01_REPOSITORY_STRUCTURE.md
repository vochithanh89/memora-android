# 01 — Repository Structure

> **Survey Date:** 2026-12-08

## 1. Workspace Layout (`D:\memora\`)

```
D:\memora\
├── memora-api\          (Cloudflare Workers Backend API)
├── memora-frontend\     (Astro + React Web Frontend)
└── MEMORA-ANDROID\      (Android Expo Repository — docs only at this stage)
```

---

## 2. `memora-api` Structure
- **Remote:** `https://github.com/vochithanh89/memora-api.git`
- **Commit:** `e89e1351bfd4e2fedc1e5e4aee65ada322316e96` (`main`)

```
memora-api/
├── data/library/        # Seed data for CEFR A1–C2 library decks
├── docs/                # Existing backend docs (architecture.md, features.md, sm2.md, hlr.md, deploy.md)
├── drizzle/             # SQL migrations 0000..0014 + meta snapshots
├── scripts/             # Seed & difficulty scoring scripts
├── src/
│   ├── ai/
│   │   └── llm-client.ts        # Gemini REST client with retries & Zod validation
│   ├── db/
│   │   ├── client.ts            # pg.Pool + Drizzle instance (snake_case)
│   │   └── schema.ts            # 19 PostgreSQL tables & 8 pgEnums
│   ├── emails/
│   │   └── templates.ts         # Verification & password reset HTML templates
│   ├── lib/                     # cookies, csv, email, errors, ids, password, redirect, schemas, tokens, validate, vnpay
│   ├── middlewares/             # auth, db, error, premium, rate-limit
│   ├── routes/                  # 13 Hono route modules mounted under /v1
│   ├── services/                # Business logic + services/admin/* (8 admin modules)
│   ├── srs/                     # sm2.ts, time.ts (timezone-aware scheduling)
│   ├── app.ts                   # Hono app setup, global middlewares, /v1 route mounting
│   ├── env.ts                   # Bindings & env var types
│   └── index.ts                 # Worker entrypoint ({ fetch: app.fetch })
├── wrangler.jsonc               # Hyperdrive + Rate Limit bindings + public vars
├── drizzle.config.ts
└── package.json
```

---

## 3. `memora-frontend` Structure
- **Remote:** `https://github.com/vochithanh89/memora-frontend.git`
- **Commit:** `0086b97de87898e191170645e0825ba1651992b1` (`main`)

```
memora-frontend/
├── src/
│   ├── components/
│   │   ├── deck/                # CardFormDialog.tsx
│   │   ├── form/                # auth-parts.tsx
│   │   ├── ui/                  # shadcn/radix UI primitives
│   │   └── *.astro              # AnnouncementBanner, PremiumGate, SpeakButton, BarChart, etc.
│   ├── islands/                 # 28 interactive React 19 islands (.tsx)
│   ├── layouts/                 # BaseLayout, AuthLayout, AppLayout, AdminLayout (.astro)
│   ├── lib/                     # api, server-api, server-fetch, session, cookies, tts, types, admin-types, etc.
│   ├── pages/
│   │   ├── api/[...path].ts     # Same-origin proxy forwarding /api/* to memora-api
│   │   ├── admin/               # 12 Admin SSR pages
│   │   ├── billing/return.astro # VNPay return handler
│   │   ├── decks/               # index, from-text, [id]/(index, study, quiz, import)
│   │   ├── library/             # index, [id]
│   │   └── *.astro              # index, login, register, forgot/reset-password, verify-email, onboarding, placement-test, pricing, dashboard, review, profile, 404
│   ├── styles/global.css        # Tailwind v4 + shadcn theme tokens
│   └── middleware.ts            # SSR session resolution, token refresh, auth/admin/onboarding guards
├── test/                        # Vitest unit tests (api, cookies, onboarding, plan)
├── astro.config.mjs
├── wrangler.jsonc               # Service binding API -> api
└── package.json
```

---

## 4. `MEMORA-ANDROID` Structure
- **Remote:** `https://github.com/tuan241/memora-android.git`
- **Branch:** `main` (empty prior to this documentation)
- Currently contains `docs/architecture/` containing the 14 foundational architecture documents.
