# MEMORA Android — Shared UI Components (`src/components/ui/`)

> **Rule:** Always check this catalog before creating a new UI component.

| Component | Source | Key Props | Usage |
|---|---|---|---|
| `Button` | `src/components/ui/Button.tsx` | `title`, `variant` (`primary\|secondary\|outline\|ghost\|destructive`), `size` (`sm\|md\|lg`), `loading`, `disabled`, `leftIcon`, `onPress` | All primary/secondary actions & CTAs |
| `IconButton` | `src/components/ui/IconButton.tsx` | `icon`, `accessibilityLabel`, `variant`, `size`, `onPress` | Theme toggle, password visibility, back/close actions |
| `Card` | `src/components/ui/Card.tsx` | `variant` (`outlined\|elevated\|soft`), `onPress?`, `children` | Dashboard stats, decks, library items, account status |
| `Input` | `src/components/ui/Input.tsx` | `label`, `error`, `isPassword`, `rightSlot`, `...TextInputProps` | All text & password inputs |
| `Badge` | `src/components/ui/Badge.tsx` | `label`, `variant` (`primary\|success\|warning\|destructive\|neutral`) | Plan badges, CEFR level pills, status chips |
| `ProgressBar` | `src/components/ui/ProgressBar.tsx` | `segments: { value, colorClass }[]`, `total`, `height` | Deck mastery & overall progress bars |
| `ScreenContainer` | `src/components/ui/ScreenContainer.tsx` | `scrollable`, `refreshControl`, `keyboardAvoiding`, `withTabBarPadding`, `children` | Standard Safe Area + keyboard/scroll wrapper for screens |
| `SectionHeader` | `src/components/ui/SectionHeader.tsx` | `title`, `actionLabel?`, `onActionPress?` | Section titles with optional "Xem tất cả" link |
| `EmptyState` | `src/components/ui/EmptyState.tsx` | `icon?`, `title`, `description`, `actionLabel?`, `onActionPress?` | Empty lists & onboarding prompts |
| `ErrorState` | `src/components/ui/ErrorState.tsx` | `title`, `message`, `onRetry?` | API & network failure recovery |
| `LoadingState` | `src/components/ui/LoadingState.tsx` | `variant` (`skeleton\|spinner`), `message?` | Loading skeletons & full-screen spinners |
| `ConfirmDialog` | `src/components/ui/ConfirmDialog.tsx` | `visible`, `title`, `message`, `variant` (`default\|destructive`), `loading`, `onConfirm`, `onCancel` | Confirmation dialogs (delete, logout, exit session) |
| `UnsavedChangesDialog` | `src/components/ui/UnsavedChangesDialog.tsx` | `visible`, `onStay`, `onDiscard`, `loading?` | Unsaved form changes warning dialog |
| `ToastHost` (`AppToast`) | `src/components/ui/AppToast.tsx` | Driven by `useToastStore` (`toast.success\|error\|info\|warning\|dismiss`) | Non-blocking transient notifications hosted in `app/_layout.tsx` |
| `AppBanner` | `src/components/ui/AppBanner.tsx` | `variant` (`info\|success\|warning\|error`), `title?`, `message`, `actionLabel?`, `onAction?`, `dismissible?`, `onDismiss?` | Persistent inline status/warning banners |
| `PickerModal` | `src/components/ui/PickerModal.tsx` | `visible`, `title`, `options`, `selectedValue?`, `onSelect`, `onClose`, `searchable?`, `emptyText?` | Bottom-sheet option picker with optional search & empty state |

## When to Create a New Component
Create a new component in `src/components/ui/` ONLY when:
1. No existing component in `src/components/ui/` covers the pattern via props/variants.
2. The pattern is reused across 2+ features (otherwise keep feature-specific components inside `src/features/<feature>/components/`).
3. You update `docs/UI_COMPONENTS.md` and `docs/UI_CHANGELOG.md` in the same task.
