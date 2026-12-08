# ANALYSIS_MANIFEST — MEMORA Architecture Survey

> **Created:** 2026-12-08  
> **Mandatory Rule:** Every future implementation phase MUST read this `ANALYSIS_MANIFEST.md` and the corresponding `docs/architecture/*.md` files before accessing `memora-api` or `memora-frontend` source code.

---

## 1. Surveyed Repositories

| Repository | Local Path | Remote | Branch | Commit SHA | Working Tree |
|---|---|---|---|---|---|
| `memora-api` | `d:\memora\memora-api` | `https://github.com/vochithanh89/memora-api.git` | `main` | `e89e1351bfd4e2fedc1e5e4aee65ada322316e96` | Modified (Mobile Bearer Auth + tests) |
| `memora-frontend` | `d:\memora\memora-frontend` | `https://github.com/vochithanh89/memora-frontend.git` | `main` | `0086b97de87898e191170645e0825ba1651992b1` | Clean |
| `MEMORA-ANDROID` | `d:\memora\MEMORA-ANDROID` | `https://github.com/tuan241/memora-android.git` | `main` | *(no commits yet)* | Docs created |

---

## 2. Surveyed Directories & Files
- **`memora-api`:** `src/db/`, `src/middlewares/`, `src/lib/`, `src/ai/`, `src/srs/`, `src/routes/` (16 files), `src/services/` (18 files + 8 `admin/` files), `src/app.ts`, `src/env.ts`, `src/index.ts`, `wrangler.jsonc`, `package.json`, `docs/*.md`.
- **`memora-frontend`:** `src/lib/` (20 files), `src/layouts/` (4 files), `src/pages/` (34 `.astro` pages + `api/[...path].ts`), `src/islands/` (28 `.tsx` files), `src/middleware.ts`, `src/styles/global.css`, `astro.config.mjs`, `wrangler.jsonc`, `package.json`.
- **Unread / Out-of-Scope for Architecture Survey:**
  - `memora-api/data/library/*.ts` (static CEFR seed word lists)
  - `memora-api/scripts/*.ts`, `memora-api/drizzle/*.sql` (superseded by `src/db/schema.ts`)
  - `memora-api/src/emails/templates.ts` (HTML email markup)
  - `memora-frontend/src/components/ui/*` (standard shadcn/radix primitives) and `memora-frontend/test/*`

---

## 3. Completed Documentation (`MEMORA-ANDROID/docs/architecture/`)
- `00_PROJECT_OVERVIEW.md`
- `01_REPOSITORY_STRUCTURE.md`
- `02_TECH_STACK.md`
- `03_DATABASE_SCHEMA.md`
- `04_AUTHENTICATION_AUTHORIZATION.md`
- `05_BACKEND_API_CATALOG.md`
- `06_BUSINESS_LOGIC.md`
- `07_WEB_USER_FLOWS.md`
- `08_ADMIN_FUNCTIONALITY.md`
- `09_THIRD_PARTY_INTEGRATIONS.md`
- `10_ANDROID_REQUIREMENTS.md`
- `11_TECHNICAL_RISKS.md`
- `12_SOURCE_ANALYSIS_INDEX.md`
- `ANALYSIS_MANIFEST.md`
- `13_ANDROID_SYSTEM_ARCHITECTURE.md`
- `14_ANDROID_FOLDER_STRUCTURE.md`
- `15_ANDROID_NAVIGATION_DESIGN.md`
- `16_ANDROID_API_INTEGRATION_DESIGN.md`
- `17_ANDROID_AUTHENTICATION_DESIGN.md`
- `18_ANDROID_UI_UX_DESIGN_SYSTEM.md`
- `19_ANDROID_FEATURE_SPECIFICATION.md`
- `20_ANDROID_DEPENDENCIES.md`
- `21_ANDROID_IMPLEMENTATION_ROADMAP.md`
- `22_ANDROID_TEST_STRATEGY.md`
- `23_ARCHITECTURE_DECISIONS.md`
- `24_PENDING_DECISIONS.md`
- `25_MOBILE_AUTHENTICATION_API_CONTRACT.md`

---

## 4. Unverified / Decisions Needed Before Phase 1 Coding
See full options and status in `24_PENDING_DECISIONS.md`:
1. **PD-01 (Resolved):** Bearer Token + `/v1/auth/mobile/*` implemented on `memora-api`; `expo-secure-store` on Android.
2. **PD-02 (Resolved):** Google Sign-In deferred on Android v1.
3. **PD-03:** VNPay return URL interception in `WebView` vs external browser + IPN polling.
4. **PD-04:** Confirm `https://api.memora-2ba.workers.dev` (from `wrangler.jsonc` comment) as Production API URL; local dev uses `wrangler dev --port 8787`.
5. **PD-05:** `applicationId` = `com.memora.app` (confirmed); Display Name & icon/splash assets pending.
6. **PD-06 & PD-07:** Offline queue, scoped storage, local notifications, and Android Admin partial scope.
7. **Unverified Test Execution:** `memora-api/test/mobile-auth.test.ts` written but not yet executed locally (`node_modules` not installed and local PostgreSQL on port 5432 is not running).

---

## 5. Next Steps
1. Install `memora-api` dependencies (`npm install`), start PostgreSQL (`memora_test`), and run `npm test` to verify `test/mobile-auth.test.ts` and `test/auth.test.ts`.
2. Confirm remaining pending items (`PD-03`, `PD-04`, `PD-05`, `PD-06`, `PD-07`), then begin **Phase 1 — Project Foundation** in `MEMORA-ANDROID`.
