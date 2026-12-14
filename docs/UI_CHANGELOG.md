# MEMORA Android — UI Changelog

## v1.2.0 — 2026-12-14
- **Shared UI & Design System Polish (CP23.5D Checkpoint 1)**
  - Added `PickerModal` (`src/components/ui/PickerModal.tsx`) with optional search, empty state, `KeyboardAvoidingView`, semantic backdrop token (`bg-foreground/45`), and `44dp+` accessible options; migrated `app/(tabs)/library.tsx`, `app/decks/[id].tsx`, and `app/profile/edit-account.tsx`.
  - Standardized inline status/error/warning/success banners onto `AppBanner` across feature and auth screens.
  - Hardened touch targets (`min-h-[44px]`) and `accessibilityRole` / `accessibilityLabel` / `accessibilityState` across interactive chips, option pills, `LoadingState`, `Input`, and `ConfirmDialog` backdrop.
  - Migrated `app/(auth)/login.tsx` and `app/(auth)/register.tsx` to shared `Input` and `Button` components.

## v1.1.0 — 2026-12-14
- **Shared Dialog & Notification System (CP23.5C)**
  - Added `ConfirmDialog`, `UnsavedChangesDialog`, `ToastHost` (`AppToast` + `src/stores/toast.store.ts`), `AppBanner` to `src/components/ui/` and updated `docs/UI_COMPONENTS.md`.
  - Added `useUnsavedChangesGuard` (`src/hooks/useUnsavedChangesGuard.ts`) protecting form screens against accidental data loss via `beforeRemove`, `BackHandler`, and header Back buttons.
  - Replaced `Alert.alert` confirmation & TTS error popups with `ConfirmDialog` and `toast.warning`.

## v1.0.0 — 2026-12-09
- **Initial Official Design System**
  - Added `AGENTS.md` with mandatory Antigravity UI & Design Token rules.
  - Added `docs/DESIGN_SYSTEM.md` and `docs/UI_COMPONENTS.md`.
  - Implemented unified Light/Dark CSS variable tokens in `global.css`, `tailwind.config.js`, and `src/theme/*` (`colors.ts`, `typography.ts`, `spacing.ts`, `radius.ts`, `shadows.ts`, `index.ts`).
  - Added 11 shared UI primitives in `src/components/ui/`.
  - Installed `lucide-react-native` and `react-native-svg`, replacing Unicode tab glyphs with Lucide icons (`House`, `Layers`, `Repeat`, `BookOpen`, `UserRound`) inside a Floating Bottom Tab Bar (`src/components/navigation/FloatingTabBar.tsx`).
  - Migrated Home Dashboard (`app/(tabs)/index.tsx`) to use official Design System components and semantic tokens.
