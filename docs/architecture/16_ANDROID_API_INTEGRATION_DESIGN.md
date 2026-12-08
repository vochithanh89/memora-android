# 16 — Android API Integration Design

> **Basis:** `05_BACKEND_API_CATALOG.md` (83 endpoints under `/v1`)  
> **Rule:** Zero invented endpoints. All DTOs match `memora-api/src/lib/schemas.ts` & route responses.

---

## 1. HTTP Client Choice: Native `fetch` Wrapper
- **Choice:** Native `fetch` (built into React Native / Hermes) wrapped in `src/api/client.ts`, paired with `@tanstack/react-query`.
- **Why `fetch` over `axios`:**
  - Mirrors `memora-frontend/src/lib/api.ts` directly.
  - Zero extra bundle dependency; native `AbortController` timeout support.
  - Works seamlessly with React Native's native cookie jar (`credentials: 'include'`) and Expo Dev Client.

---

## 2. Client Architecture (`src/api/client.ts`)

| Feature | Implementation |
|---|---|
| **Base URL** | `ENV.API_URL` (e.g., `http://10.0.2.2:8787` or LAN IP for physical Redmi Note 15 Pro 5G in dev; HTTPS production URL in release). |
| **Timeout** | Default `15,000` ms via `AbortController`; `45,000` ms for AI endpoints (`/v1/ai/*`) and CSV import (`/v1/decks/:id/cards/import`). |
| **Credentials** | `Authorization: Bearer <accessToken>` attached from `expo-secure-store` (see `25_MOBILE_AUTHENTICATION_API_CONTRACT.md`). |
| **401 Refresh Deduplication** | Shared `refreshPromise: Promise<boolean> \| null`. Concurrent `401` responses await the same `POST /v1/auth/mobile/refresh` (`{ refreshToken }`) call, persist the rotated tokens to `SecureStore`, and retry once. If refresh fails, clear `SecureStore` & redirect to `/login`. |
| **Error Normalization** | Parses `{ error: { code, message, fields } }` into `ApiError(status, code, message, fields)`. Network/timeout errors map to `ApiError(0, 'network_error', ...)`. |
| **File Upload (CSV/TSV)** | Backend `POST /v1/decks/:id/cards/import` expects JSON `{ csv: string, dryRun: boolean }`, NOT `multipart/form-data`. Android reads file text via `expo-file-system` (`<= 1MB`) and sends JSON. |
| **Pagination** | Standardized `PaginatedResponse<T> = { items: T[], total: number, page: number, limit: number }` used with React Query `useInfiniteQuery` for Decks, Admin Users, and Payments. |

---

## 3. Request / Response Flow
```
UI / React Query Hook
  -> src/api/*.api.ts (typed endpoint wrapper)
    -> apiClient<T>(path, options)
      -> attach JSON headers + timeout AbortController + credentials
      -> fetch(ENV.API_URL + path)
      -> if 401 (and not /v1/auth/refresh or /v1/auth/login):
           await deduplicatedRefresh()
           if ok -> retry once
           else -> clearSession() + throw ApiError
      -> if !res.ok -> parse { error } -> throw ApiError
      -> if 204 -> return undefined
      -> return res.json() as T
```
