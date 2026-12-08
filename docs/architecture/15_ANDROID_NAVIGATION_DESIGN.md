# 15 — Android Navigation Design

> **Router:** Expo Router (file-based, typed routes)  
> **Reference Guards:** Mirrors `memora-frontend/src/middleware.ts`

---

## 1. Navigation Hierarchy

```
Root Stack (app/_layout.tsx)
├── Splash / Bootstrap Gate (while AuthStore.isBootstrapping === true)
├── (auth) Stack [Public]
│   ├── /login
│   ├── /register
│   ├── /forgot-password
│   ├── /reset-password?token=...
│   └── /verify-email?token=...
├── (onboarding) Stack [Auth Required, needsOnboarding === true]
│   ├── /survey
│   └── /placement-test
├── (tabs) Bottom Tabs [Auth Required, needsOnboarding === false]
│   ├── index        -> "Tổng quan" (Dashboard)
│   ├── decks        -> "Bộ từ" (Decks)
│   ├── review       -> "Ôn tập" (Due Review + badge count)
│   ├── library      -> "Thư viện" (Library)
│   └── profile      -> "Cá nhân" (Profile & Settings)
├── Detail / Modal Stack [Auth Required]
│   ├── /decks/from-text
│   ├── /decks/[id]
│   ├── /decks/[id]/study       (gestureEnabled: false during active swipe, headerShown: false)
│   ├── /decks/[id]/quiz
│   ├── /decks/[id]/import
│   ├── /library/[id]
│   ├── /pricing
│   ├── /billing-return
│   └── /settings/voice
└── (admin) Stack [Auth Required + role === 'admin']
    ├── /admin
    ├── /admin/users
    ├── /admin/users/[id]
    └── /admin/settings
```

---

## 2. Route Access & Guards

| Route Group | Auth Required | Additional Guard | Fallback Redirect |
|---|---|---|---|
| `(auth)/*` | No | If already authenticated -> redirect | `/(tabs)` (or `/(onboarding)/survey` if `needsOnboarding`) |
| `(onboarding)/*` | Yes | `needsOnboarding` (or retake from Profile) | `/(auth)/login` if unauthenticated |
| `(tabs)/*` & Detail Stack | Yes | `needsOnboarding === false` | `/(auth)/login` if unauth; `/(onboarding)/survey` if `needsOnboarding` |
| `(admin)/*` | Yes | `user.role === 'admin'` | `/(tabs)` with unauthorized toast if `role !== 'admin'` |

---

## 3. Session Expiry, Locked Account & Deep Linking
- **Token Expiry (`401`):** API client attempts `POST /v1/auth/refresh` once (deduplicated). If refresh fails (`401 invalid_refresh_token` or `403 account_locked`), `AuthStore.clearSession()` runs and Root Layout redirects to `/(auth)/login`.
- **Deep Links (`memora://` & App Links):**
  - `verify-email?token=...` -> `/(auth)/verify-email`
  - `reset-password?token=...` -> `/(auth)/reset-password`
  - `billing/return?...` -> `/billing-return`
- **Keyboard & Safe Area:** All form screens wrap content in `KeyboardAvoidingView` + `SafeAreaView`; bottom tabs respect Android navigation bar insets.
