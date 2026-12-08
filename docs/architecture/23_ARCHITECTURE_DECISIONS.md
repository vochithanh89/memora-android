# 23 — Architecture Decision Records (ADRs)

> **Date:** 2026-12-08

| ID | Decision | Rationale |
|---|---|---|
| **ADR-01** | **Expo Development Build (`expo-dev-client`) over Expo Go** | Mandated by project requirements; required for `expo-secure-store`, native `CookieManager` (if needed), `react-native-webview`, `reanimated`, and APK distribution. |
| **ADR-02** | **Expo Router + Thin Route Files** | File-based routing mirrors `memora-frontend` page structure and provides typed routes + deep linking out of the box; business logic stays in `src/features/*` and `src/api/*`. |
| **ADR-03** | **Native `fetch` + `@tanstack/react-query` over `axios`** | Matches `memora-frontend/src/lib/api.ts`, avoids extra HTTP library overhead, supports `AbortController` timeouts and `credentials: 'include'` cleanly. |
| **ADR-04** | **`zustand` + `react-query` over Redux** | Separates server cache (`react-query`) from minimal client/auth state (`zustand`) with zero boilerplate. |
| **ADR-05** | **NativeWind for Styling** | Mandated by project requirements; enables sharing Tailwind mental model and color/spacing tokens with `memora-frontend`. |
| **ADR-06** | **Partial Admin Scope on Android** | Only Overview KPIs, User Triage/Support, and Quick Settings (`aiEnabled`, `announcement`) are included on mobile; heavy table/CSV/CRUD admin tools remain on Web Admin. |
| **ADR-07** | **Idempotent Offline Review Queue** | Leverages `memora-api`'s existing `clientReviewId` (UUID) deduplication on `POST /v1/reviews` to safely support offline flashcard reviews without backend changes. |
| **ADR-08** | **Mobile Bearer Token Auth (`/v1/auth/mobile/*`) + `expo-secure-store`** | Approved in PD-01: `memora-api` accepts `Authorization: Bearer` in `requireAuth` and exposes JSON token endpoints while keeping `httpOnly` cookies unchanged for Web. |
| **ADR-09** | **Android Application ID `com.memora.app` & Defer Google Sign-In (v1)** | Approved in PD-02 & PD-05: Android v1 launches with email/password auth under `com.memora.app`. |
