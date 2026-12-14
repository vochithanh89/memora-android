# MEMORA Android — Official Design System (v1.0.0)

> **Single Source of Truth:** `src/theme/*`, `global.css`, `tailwind.config.js`

---

## A. Design Philosophy
- **Modern Learning App:** Focused, calm, distraction-free vocabulary learning experience.
- **Clean, Minimal & Friendly:** Generous whitespace, clear visual hierarchy, soft rounded surfaces.
- **Professional & Consistent:** Unified tokens across Auth, Dashboard, Study, Library, and Profile.
- **Accessible:** Minimum `48dp` touch targets on Android, clear contrast in both Light and Dark Mode, explicit `accessibilityLabel` and `accessibilityRole`.

---

## B. Color System (`src/theme/colors.ts`)

| Semantic Token | NativeWind Class | Light Mode | Dark Mode | Usage |
|---|---|---|---|---|
| `background` | `bg-background` | `#F8FAFC` | `#09090B` | Screen background |
| `surface` | `bg-surface` | `#FFFFFF` | `#18181B` | Cards, inputs, floating tab bar, sheets |
| `primary` | `bg-primary` / `text-primary` | `#2563EB` | `#60A5FA` | Primary CTAs, active tabs, links |
| `primaryForeground` | `text-primary-foreground` | `#FFFFFF` | `#09090B` | Text/icons on `primary` background |
| `primarySoft` | `bg-primary-soft` | `#EFF6FF` | `#27272A` | Soft badge/pill & active tab highlight |
| `foreground` | `text-foreground` | `#0F172A` | `#FAFAFA` | Primary headings & body text |
| `muted` | `text-muted` | `#64748B` | `#A1A1AA` | Secondary text, hints, inactive icons |
| `border` | `border-border` | `#E2E8F0` | `#3F3F46` | Card outlines, dividers, input borders |
| `success` | `text-success` / `bg-success` | `#16A34A` | `#4ADE80` | Mastered words, verified, positive states |
| `warning` | `text-warning` / `bg-warning` | `#D97706` | `#FBBF24` | Learning state, trial warnings |
| `destructive` | `text-destructive` / `bg-destructive` | `#DC2626` | `#F87171` | Errors, logout/delete, lapsed cards |

---

## C. Typography (`src/theme/typography.ts`)
Uses the Android system font (`Roboto`) for optimal legibility and zero bundle overhead.

| Role | Size | Weight | Line Height | Usage |
|---|---|---|---|---|
| `display` | `30px` | `700` (Bold) | `36px` | Hero / large stat values |
| `h1` | `24px` | `700` (Bold) | `32px` | Screen titles |
| `h2` | `20px` | `700` (Bold) | `28px` | Section / modal titles |
| `h3` | `18px` | `600` (Semibold) | `24px` | Card group headings |
| `bodyLarge` | `16px` | `400` (Regular) | `24px` | Primary readable body & inputs |
| `body` | `14px` | `400` (Regular) | `20px` | Standard UI text & descriptions |
| `bodySmall` | `12px` | `400` (Regular) | `16px` | Hints, secondary metadata |
| `caption` | `11px` | `600` (Semibold) | `14px` | Badges, tab labels, overlines |
| `button` | `15px` | `600` (Semibold) | `20px` | Primary/secondary button labels |

---

## D. Spacing Scale (`src/theme/spacing.ts`)
Strict 4dp grid: `4`, `8`, `12`, `16`, `20`, `24`, `32`, `40`, `48`.
- Screen horizontal padding: `20dp` (`px-5`).
- Section vertical gap: `24dp` (`gap-6`).
- Card internal padding: `16dp` (`p-4`).

---

## E. Border Radius (`src/theme/radius.ts`)
- `sm`: `8px` (badges, small buttons)
- `md`: `12px` (inputs, standard buttons)
- `lg`: `16px` (cards, banners)
- `xl`: `24px` (floating bottom tab bar, bottom sheets, flashcards)
- `full`: `9999px` (pills, avatars)

---

## F. Elevation & Shadow (`src/theme/shadows.ts`)
Subtle Android-friendly elevation (`shadowOpacity <= 0.1`, `elevation` `2`–`6`):
- `none`: flat bordered surfaces (`border border-border`)
- `sm`: subtle card lift (`elevation: 2`)
- `md`: floating bottom tab bar & primary callouts (`elevation: 6`)

---

## G. Icon System
- **Library:** `lucide-react-native` (backed by `react-native-svg`).
- **Standard Sizes:** `16px` (inline/badge), `20px` (buttons/inputs), `22px` (navigation tabs), `28px` (empty/error states).
- **Stroke Width:** `2` (default) or `2.2` for active navigation items.
- **Forbidden:** Unicode symbols or emojis in navigation or controls.

---

## H. Component & Navigation Standards
- **Floating Bottom Tab Bar:** Rounded (`xl` = `24px`), horizontal margin `16dp`, bottom Safe Area offset, subtle `md` shadow, `primarySoft` active pill highlight, Lucide icons (`House`, `Layers`, `Repeat`, `BookOpen`, `UserRound`), press scale feedback. Content scrolls with extra bottom padding (`pb-28`) so the floating bar never obscures content.
- **Shared Components:** See `docs/UI_COMPONENTS.md`.

---

## I. Interaction & Accessibility Standards
- Minimum touch target: `48x48dp` for interactive controls.
- Press feedback (`active:opacity-80` or scale animation).
- Explicit `loading` and `disabled` states on all async actions.
- All icon-only buttons require `accessibilityLabel` and `accessibilityRole="button"`.
