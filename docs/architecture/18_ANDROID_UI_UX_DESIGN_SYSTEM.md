# 18 — Android UI/UX & Design System

> **Styling:** NativeWind (Tailwind CSS for React Native)  
> **Theme:** Light Mode primary (matching Web `BaseLayout.astro`), with Dark Mode color tokens prepared via CSS variables / NativeWind `dark:` classes.

---

## 1. Design Principles for Mobile
- **Thumb-Friendly Ergonomics:** Primary actions (Flip card, Remember/Forgot buttons, Quiz options, Add card) sit in the lower 40% of the screen.
- **Zero-Friction Study:** Flashcard study hides chrome/tab bars and supports both tap-to-flip and left/right swipe gestures (`Forgot` / `Remembered`).
- **Safe Area & Keyboard:** Every screen uses `SafeAreaView` (`edges={['top', 'bottom']}`) and `KeyboardAvoidingView` (`behavior="padding"`).
- **Accessibility:** Minimum `48x48dp` touch targets, `accessibilityRole` & `accessibilityLabel` on icon-only buttons (`SpeakButton`), sufficient contrast (`>= 4.5:1`).

---

## 2. Design Tokens (`src/theme/tokens.ts` & `tailwind.config.js`)

### Color Palette
| Token | Light Mode | Dark Mode | Usage |
|---|---|---|---|
| `background` | `#FFFFFF` | `#09090B` | Screen background |
| `surface` | `#F8FAFC` | `#18181B` | Cards, inputs, bottom sheets |
| `border` | `#E2E8F0` | `#27272A` | Hairlines, card outlines |
| `foreground` | `#0F172A` | `#FAFAFA` | Primary text |
| `muted` | `#64748B` | `#A1A1AA` | Secondary text, IPA, hints |
| `primary` | `#2563EB` | `#3B82F6` | Primary CTAs, active tabs |
| `primary-fg` | `#FFFFFF` | `#FFFFFF` | Text on primary |
| `success` | `#16A34A` | `#22C55E` | Mastered, "Remembered", paid |
| `warning` | `#D97706` | `#F59E0B` | Trial banner, learning status |
| `destructive` | `#DC2626` | `#EF4444` | "Forgot", delete, locked |

### Typography
- **Font Family:** System default (`Roboto` on Android) or `Geist` loaded via `expo-font` to match Web.
- **Scale:** `xs` (12sp), `sm` (14sp), `base` (16sp), `lg` (18sp), `xl` (20sp), `2xl` (24sp — flashcard word), `3xl` (30sp — KPI numbers).

### Spacing, Radius & Elevation
- **Spacing:** `4dp` base grid (`4, 8, 12, 16, 20, 24, 32`). Standard screen horizontal padding: `16dp`.
- **Border Radius:** `sm` (`6dp`), `md` (`10dp`), `lg` (`14dp` — cards), `xl` (`20dp` — flashcard & bottom sheet), `full` (`9999dp` — badges/pills).
- **Elevation:** Flat bordered cards (`border-border border`) for lists; `elevation: 4` + subtle shadow for Flashcard & floating action buttons.

---

## 3. Core Component Inventory (`src/components/ui/`)
| Component | Variants / States |
|---|---|
| `Button` | `primary`, `secondary`, `outline`, `ghost`, `destructive`; sizes `sm`, `md`, `lg`; `loading` spinner state |
| `Input` | `default`, `error` (red border + helper text), `password` (eye toggle), `search` |
| `Card` | `elevated`, `outlined`, `interactive` (pressable with opacity feedback) |
| `Badge` | `new`, `learning`, `mastered`, `cefr` (`A1..C2`), `premium` |
| `Modal` / `BottomSheet` | `@gorhom/bottom-sheet` for filters, deck actions, AI autofill preview, admin triage |
| `Skeleton` | Animated shimmer blocks for Dashboard, Decks, and Card rows |
| `StateViews` | `EmptyState` (icon + message + CTA), `ErrorState` (message + Retry button) |
| `Toast` | Top-floating non-blocking banner (`success`, `error`, `info`, `upgrade` with `/pricing` action) |
