# 14 — Android Folder Structure

> **Basis:** Expo Router + NativeWind + Feature-Sliced Modularity (kept pragmatic, no over-engineering).

```
MEMORA-ANDROID/
├── app/                              # Expo Router file-based routes ONLY (thin wrappers)
│   ├── _layout.tsx                   # Root layout (Providers, Splash gate, Auth/Onboarding/Admin guards)
│   ├── (auth)/                       # Unauthenticated routes
│   │   ├── _layout.tsx
│   │   ├── login.tsx
│   │   ├── register.tsx
│   │   ├── forgot-password.tsx
│   │   ├── reset-password.tsx
│   │   └── verify-email.tsx
│   ├── (onboarding)/                 # Authenticated users with needsOnboarding === true
│   │   ├── _layout.tsx
│   │   ├── survey.tsx
│   │   └── placement-test.tsx
│   ├── (tabs)/                       # Main authenticated bottom-tab navigation
│   │   ├── _layout.tsx               # Tabs: Dashboard, Decks, Review, Library, Profile
│   │   ├── index.tsx                 # Dashboard / Home
│   │   ├── decks.tsx                 # Decks list
│   │   ├── review.tsx                # Cross-deck daily due review
│   │   ├── library.tsx               # Curated CEFR library
│   │   └── profile.tsx               # Profile & settings entry
│   ├── decks/                        # Stack screens pushed over tabs
│   │   ├── from-text.tsx             # AI Text-to-Deck
│   │   └── [id]/
│   │       ├── index.tsx             # Deck detail + cards list
│   │       ├── study.tsx             # Flashcard SM-2 session
│   │       ├── quiz.tsx              # 4-option MCQ Quiz (Premium)
│   │       └── import.tsx            # CSV/TSV import
│   ├── library/
│   │   └── [id].tsx                  # Library deck preview + clone
│   ├── pricing.tsx                   # Plan, VNPay checkout & payment history
│   ├── billing-return.tsx            # VNPay return handler
│   ├── settings/
│   │   └── voice.tsx                 # TTS voice settings
│   └── (admin)/                      # Guarded: user.role === 'admin'
│       ├── _layout.tsx
│       ├── index.tsx                 # Admin Overview KPIs
│       ├── users/
│       │   ├── index.tsx             # User search & list
│       │   └── [id].tsx              # User detail & triage actions
│       └── settings.tsx              # Quick runtime settings (AI toggle, announcement)
├── src/
│   ├── api/                          # Centralized HTTP client, interceptors, endpoint modules
│   │   ├── client.ts                 # Fetch wrapper, 401 refresh deduplication, timeout, ApiError
│   │   ├── auth.api.ts
│   │   ├── me.api.ts
│   │   ├── decks.api.ts
│   │   ├── cards.api.ts
│   │   ├── reviews.api.ts
│   │   ├── library.api.ts
│   │   ├── ai.api.ts
│   │   ├── stats.api.ts
│   │   ├── billing.api.ts
│   │   ├── placement.api.ts
│   │   ├── settings.api.ts
│   │   └── admin.api.ts
│   ├── components/                   # Reusable UI primitives & shared domain widgets
│   │   ├── ui/                       # Button, Input, Card, Badge, Modal, BottomSheet, Skeleton, Toast, EmptyState, ErrorState
│   │   ├── TrialBanner.tsx
│   │   ├── AnnouncementBanner.tsx
│   │   ├── PremiumGate.tsx
│   │   └── SpeakButton.tsx
│   ├── features/                     # Feature-specific UI & logic (colocated per domain)
│   │   ├── auth/
│   │   ├── onboarding/
│   │   ├── dashboard/
│   │   ├── decks/
│   │   ├── study/                    # FlashcardDeck, SwipeCard, QuizRunner
│   │   ├── library/
│   │   ├── billing/
│   │   └── admin/
│   ├── services/                     # Device & platform services (TTS, SecureStorage, OfflineQueue, Notification, DocumentPicker)
│   ├── hooks/                        # Shared React hooks (useAppStateHeartbeat, useDebouncedValue, useNetworkStatus)
│   ├── stores/                       # Zustand stores (auth.store.ts, preferences.store.ts)
│   ├── types/                        # TypeScript DTOs matching 05_BACKEND_API_CATALOG.md
│   ├── constants/                    # env.ts, levels.ts, interests.ts, error-messages.ts
│   ├── utils/                        # formatters, timezone, uuid, csv-helpers, logger
│   ├── theme/                        # NativeWind tokens, colors, typography
│   └── providers/                    # AppProviders.tsx
├── assets/                           # App icon, adaptive icon, splash image, fonts
├── docs/architecture/                # Architecture & planning documentation
├── app.config.ts
├── global.css                        # NativeWind Tailwind entry
├── tailwind.config.js
├── tsconfig.json
└── package.json
```

### Naming Rules
- **Expo Router files (`app/`):** `kebab-case.tsx`, dynamic params `[id].tsx`, route groups `(name)/`. Keep route files thin — delegate UI/state to `src/features/*`.
- **Components (`src/components/`, `src/features/*/components/`):** `PascalCase.tsx`.
- **API, Services, Stores, Utils:** `kebab-case.<role>.ts` (e.g., `decks.api.ts`, `tts.service.ts`, `auth.store.ts`).
- **Hooks:** `useCamelCase.ts`.
