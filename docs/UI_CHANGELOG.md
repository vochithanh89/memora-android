# MEMORA Android — UI Changelog

## v1.0.0 — 2026-12-09
- **Initial Official Design System**
  - Added `AGENTS.md` with mandatory Antigravity UI & Design Token rules.
  - Added `docs/DESIGN_SYSTEM.md` and `docs/UI_COMPONENTS.md`.
  - Implemented unified Light/Dark CSS variable tokens in `global.css`, `tailwind.config.js`, and `src/theme/*` (`colors.ts`, `typography.ts`, `spacing.ts`, `radius.ts`, `shadows.ts`, `index.ts`).
  - Added 11 shared UI primitives in `src/components/ui/`.
  - Installed `lucide-react-native` and `react-native-svg`, replacing Unicode tab glyphs with Lucide icons (`House`, `Layers`, `Repeat`, `BookOpen`, `UserRound`) inside a Floating Bottom Tab Bar (`src/components/navigation/FloatingTabBar.tsx`).
  - Migrated Home Dashboard (`app/(tabs)/index.tsx`) to use official Design System components and semantic tokens.
