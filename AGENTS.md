# AGENTS.md — MEMORA Android Development Rules

> **Scope:** `D:\memora\MEMORA-ANDROID`  
> **Mandatory:** Every AI Agent and engineer working on this repository MUST follow these rules in every conversation and every task, regardless of scope size.

## 1. Official Design System Rules
1. **MEMORA Android has an official Design System** (`docs/DESIGN_SYSTEM.md`) and shared component catalog (`docs/UI_COMPONENTS.md`).
2. **Before any UI task**, you MUST read `docs/DESIGN_SYSTEM.md`.
3. **Before creating any new UI component**, you MUST check `docs/UI_COMPONENTS.md` and `src/components/ui/` to reuse existing shared components.
4. **Never hardcode colors** (hex, rgb, or ad-hoc palette classes like `zinc-900` / `#2563EB`) inside UI screens or feature components. Always use semantic Design Tokens (`bg-background`, `bg-surface`, `text-foreground`, `text-muted`, `border-border`, `bg-primary`, `bg-primary-soft`, `text-success`, `text-warning`, `text-destructive`, or `useThemeColors()`).
5. **Never create a second theme or styling system.** NativeWind v4 + `src/theme/` + `global.css` is the single source of truth.
6. **Never arbitrarily alter Design Tokens** without updating `docs/DESIGN_SYSTEM.md` and logging the change in `docs/UI_CHANGELOG.md`.
7. **Never use Unicode characters or emojis as UI/navigation icons.** Always use `lucide-react-native` icons with consistent sizing and stroke width.
8. **All components and screens must support Light & Dark Mode** cleanly via semantic tokens.
9. **All new UI must reuse shared components** (`Button`, `IconButton`, `Card`, `Input`, `Badge`, `ProgressBar`, `ScreenContainer`, `SectionHeader`, `EmptyState`, `ErrorState`, `LoadingState`, `ConfirmDialog`, `UnsavedChangesDialog`, `ToastHost`, `AppBanner`, `PickerModal`).
10. **Any Design System change** (tokens, components, navigation standards) MUST update `docs/DESIGN_SYSTEM.md`, `docs/UI_COMPONENTS.md`, and `docs/UI_CHANGELOG.md`.
11. **Do not add new UI libraries** unless there is a clear, documented technical reason.
12. **Never skip these rules** just because a task has a small scope.

## 2. Architecture & Verification Rules
- Follow `docs/architecture/ANALYSIS_MANIFEST.md` before touching API/Auth layers.
- Do not modify `memora-api` or `memora-frontend` from Android UI tasks.
- Every UI task report MUST explicitly confirm compliance with the Design System.
