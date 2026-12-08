# 02 — Technology Stack

> **Survey Date:** 2026-12-08

## 1. Backend (`memora-api`)
| Category | Technology / Package | Version | Notes |
|---|---|---|---|
| Runtime | Cloudflare Workers | `compatibility_date: 2026-08-22` | `nodejs_compat` enabled; no KV/R2/DO/Cron |
| Web Framework | `hono` | `^4.13.9` | With `@hono/zod-validator` (`^0.9.1`), `hono/jwt`, `hono/cookie` |
| Validation | `zod` | `^4.6.5` | Shared schemas in `src/lib/schemas.ts` |
| Database | PostgreSQL via Cloudflare Hyperdrive | — | `pg` (`^8.23.0`), `pg.Pool({ max: 5 })` |
| ORM / Migrations | `drizzle-orm` / `drizzle-kit` | `^0.45.3` / `^0.31.11` | `casing: 'snake_case'`, 15 SQL migrations (`0000`–`0014`) |
| AI Provider | Google Gemini REST API | `gemini-3.5-flash-lite` | Direct `fetch` to `generativelanguage.googleapis.com/v1beta` |
| Email | Resend REST API | — | `https://api.resend.com/emails` |
| Payment | VNPay Gateway | v2.1.0 | HMAC-SHA512 signed URLs + IPN + Return URL |
| Testing | `vitest` + `@cloudflare/vitest-pool-workers` | `^4.1.11` / `^0.22.0` | |
| Language / Tooling | TypeScript, ESLint, Prettier, `tsx` | TS `^6.0.3` | |

## 2. Web Frontend (`memora-frontend`)
| Category | Technology / Package | Version | Notes |
|---|---|---|---|
| Runtime | Cloudflare Workers | `compatibility_date: 2026-08-22` | Service binding `API` -> `api` |
| Framework | `astro` + `@astrojs/cloudflare` | `^7.3.5` / `^14.3.3` | `output: 'server'`, `<ClientRouter />` SPA transitions |
| UI Library | `react`, `react-dom`, `@astrojs/react` | `^19.3.0` / `^7.0.0` | Islands architecture (`28` `.tsx` islands) |
| Styling | `tailwindcss` + `@tailwindcss/vite` | `^4.3.3` | `tw-animate-css`, `@fontsource-variable/geist` |
| Components | `shadcn` (`radix-nova`), `radix-ui`, `lucide-react`, `cmdk`, `sonner` | `^4.21.0` / `^1.6.7` / `^1.48.0` | Light mode only (`<Toaster theme="light" />`) |
| Validation | `zod` | `^4.6.5` | |
| Testing | `vitest`, `@playwright/test` | `^5.0.2` / `^1.63.0` | |

## 3. Target Mobile Stack (`MEMORA-ANDROID` — Mandated)
| Category | Technology | Notes |
|---|---|---|
| Framework | Expo + Expo Development Build | **Do not** use Expo Go as final environment |
| Routing | Expo Router | File-based navigation |
| Styling | NativeWind | Tailwind-style utility classes for React Native |
| Language | TypeScript | Strict mode |
| Target OS / Device | Android APK (Windows 11 dev host) | Physical test device: Xiaomi Redmi Note 15 Pro 5G (USB Debugging) |
