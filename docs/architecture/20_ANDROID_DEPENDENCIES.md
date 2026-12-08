# 20 — Android Dependencies & Native Modules Plan

> **Target SDK:** Expo SDK 52+ (aligned versions installed via `npx expo install` during Phase 1)  
> **Build Mode:** Expo Development Build (`expo-dev-client`) — **never** Expo Go as final runtime.

| Category | Package | Purpose | Reason for Choice | Dev Build Required? | Native Config Needed? |
|---|---|---|---|---|---|
| **Core / Navigation** | `expo`, `expo-router`, `react-native-safe-area-context`, `react-native-screens`, `expo-linking`, `expo-constants` | File-based routing, deep links, safe area | Mandated by architecture | Yes (`expo-dev-client`) | `scheme: "memora"` in `app.config.ts` |
| **Dev Client** | `expo-dev-client` | Custom native development runtime | Required for native modules & APK testing | Yes | Yes (Android prebuild) |
| **Styling** | `nativewind`, `tailwindcss` | Utility-first styling matching Web Tailwind | Mandated by architecture | No | `babel.config.js` + `metro.config.js` |
| **State (Server)** | `@tanstack/react-query` | API caching, deduplication, retries, pull-to-refresh | Industry standard for RN REST APIs | No | No |
| **State (Client)** | `zustand` | Lightweight Auth & Preferences store | Minimal boilerplate, TypeScript-first | No | No |
| **Secure & Local Storage** | `expo-secure-store`, `@react-native-async-storage/async-storage` | Encrypted storage (Keystore) & preferences | Standard Expo storage pair | Yes (for Keystore) | No |
| **Cookies (if Option A)** | `@react-native-cookies/cookies` | Persist `httpOnly` session cookies on Android | Needed if Backend stays cookie-only | **Yes** | Yes (config plugin) |
| **Forms & Validation** | `react-hook-form`, `@hookform/resolvers`, `zod` | Form state + schema validation | Reuses `zod` from Web/Backend | No | No |
| **Icons** | `lucide-react-native`, `react-native-svg` | Icons + SVG for progress/forgetting-curve charts | Matches `lucide-react` on Web | No | No |
| **Audio / TTS** | `expo-speech` | Native Android Text-to-Speech | Replaces Web `window.speechSynthesis` | No | No |
| **Files** | `expo-document-picker`, `expo-file-system` | Pick `.csv`/`.tsv`/`.txt` for Card Import | Replaces `<input type="file">` | No | No |
| **Crypto / UUID** | `expo-crypto` | Generate `clientReviewId` (`randomUUID()`) | Fast native UUID for idempotent reviews | No | No |
| **Browser / OAuth / VNPay** | `expo-web-browser`, `react-native-webview` | VNPay checkout & return URL interception | In-app payment flow | Yes (WebView) | No |
| **Gestures & Animations** | `react-native-gesture-handler`, `react-native-reanimated`, `@gorhom/bottom-sheet` | Smooth flashcard flip/swipe & bottom sheets | 60fps UI-thread animations | Yes | Reanimated babel plugin |
| **Notifications (Optional)** | `expo-notifications` | Local daily study reminders | Zero-backend-change reminders | Yes | Android notification icon |
| **Testing** | `jest`, `jest-expo`, `@testing-library/react-native` | Unit, hook, and component tests | Official Expo testing stack | No | No |
