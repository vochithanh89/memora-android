# 05 — Backend API Catalog

> **Base Prefix:** `/v1` (Web Frontend proxies `/api/v1/*` -> `/v1/*`)  
> **Error Format:** `{ error: { code: string, message: string, fields?: Record<string, string> } }`

---

## 1. Health (`/v1/health`)
| Method | Endpoint | Auth | Role | Request | Response | Purpose |
|---|---|---|---|---|---|---|
| `GET` | `/v1/health` | None | Public | — | `200 { status: 'ok', env }` / `503 { status: 'misconfigured', env, missing }` | Liveness & config check |
| `GET` | `/v1/health/db` | None | Public | — | `200 { status: 'ok', dbTime }` | Database connectivity check |

---

## 2. Authentication & Profile (`/v1/auth`, `/v1/me`)
| Method | Endpoint | Auth | Role | Request | Response | Purpose |
|---|---|---|---|---|---|---|
| `POST` | `/v1/auth/register` | None (RL:10/m) | Public | `{ email, password(8..128), name(1..100), timezone? }` | `201 { user }` | Register user & send verification email |
| `POST` | `/v1/auth/login` | None (RL:10/m) | Public | `{ email, password(1..128) }` | `200 { user }` + Set-Cookie | Email/password login |
| `POST` | `/v1/auth/verify-email` | None | Public | `{ token(1..200) }` | `200 { user }` + Set-Cookie | Verify email & sign in |
| `POST` | `/v1/auth/resend-verification` | None (RL:5/m) | Public | `{ email }` | `204` | Resend verification email (60s cooldown) |
| `POST` | `/v1/auth/forgot-password` | None (RL:5/m) | Public | `{ email }` | `204` | Request password reset email |
| `POST` | `/v1/auth/reset-password` | None | Public | `{ token(1..200), password(8..128) }` | `204` + Clear-Cookie | Reset password & revoke all sessions |
| `POST` | `/v1/auth/refresh` | Refresh Cookie | Public | — | `204` (+ Set-Cookie unless 10s grace) | Rotate refresh token & issue new access token |
| `POST` | `/v1/auth/logout` | Optional Cookie | Public | — | `204` + Clear-Cookie | Revoke current refresh token & clear cookies |
| `POST` | `/v1/auth/mobile/login` | None (RL:10/m) | Public | `{ email, password }` | `200 { user, accessToken, refreshToken, tokenType, expiresIn }` | Mobile JSON login (no cookies) |
| `POST` | `/v1/auth/mobile/refresh` | None | Public | `{ refreshToken }` | `200 { accessToken, refreshToken, tokenType, expiresIn }` | Mobile refresh token rotation |
| `POST` | `/v1/auth/mobile/logout` | None | Public | `{ refreshToken }` | `204` | Mobile logout (revokes submitted refresh token) |
| `GET` | `/v1/auth/google/start` | None | Public | Query: `next?`, `tz?` | `302` to Google + `oauth_state` cookie | Start Google OAuth PKCE flow |
| `GET` | `/v1/auth/google/callback` | `oauth_state` | Public | Query: `code?`, `state?`, `error?` | `302` to `${APP_URL}${next}` + Set-Cookie | Complete Google OAuth & sign in |
| `GET` | `/v1/me` | `requireAuth` | User | — | `200 { user }` | Get current user & access state |
| `PATCH` | `/v1/me` | `requireAuth` | User | `{ name?, timezone?, level?: Level\|null, dailyNewLimit?: 1..200 }` | `200 { user }` | Update profile & study preferences |
| `GET` | `/v1/me/learning-profile` | `requireAuth` | User | — | `200 { profile }` | Get onboarding learner profile |
| `PUT` | `/v1/me/learning-profile` | `requireAuth` | User | `{ level, targetLevel, goals[], interests[], dailyMinutes(5\|10\|20\|30), ageGroup? }` | `200 { user, profile }` | Save onboarding survey |
| `POST` | `/v1/me/learning-profile/skip` | `requireAuth` | User | — | `204` | Skip onboarding survey |
| `POST` | `/v1/me/trial/heartbeat` | `requireAuth` | User | — | `200 { isPremium, premiumUntil, trialSecondsLeft }` | Record active trial usage |
| `POST` | `/v1/me/password` | `requireAuth` | User | `{ currentPassword?, newPassword(8..128) }` | `204` | Set or change password |

---

## 3. Decks & Cards (`/v1/decks`, `/v1/cards`)
| Method | Endpoint | Auth | Role | Request | Response | Purpose |
|---|---|---|---|---|---|---|
| `GET` | `/v1/decks` | `requireAuth` | User | Query: `page(1+)`, `limit(1..100)`, `q?`, `sort(updated\|created\|title)` | `200 { items, total, page, limit }` | List user decks with progress counts |
| `POST` | `/v1/decks` | `requireAuth` | User | `{ title(1..120), description?, language? }` | `201 { deck }` (`402 free_deck_limit`) | Create deck |
| `GET` | `/v1/decks/:id` | `requireAuth` | User | Params: `id(uuid)` | `200 { deck }` | Get owned deck with progress |
| `PATCH` | `/v1/decks/:id` | `requireAuth` | User | Partial `{ title, description, language }` | `200 { deck }` | Update deck |
| `DELETE` | `/v1/decks/:id` | `requireAuth` | User | Params: `id(uuid)` | `204` | Delete deck & cascade cards |
| `GET` | `/v1/decks/:id/cards` | `requireAuth` | User | Params: `id(uuid)` | `200 { cards }` | List cards with status & AI difficulty |
| `POST` | `/v1/decks/:id/cards` | `requireAuth` | User | Single `CardInput` or `{ cards: CardInput[](1..500) }` | `201 { created, duplicates }` | Add 1..500 cards + bg difficulty scoring |
| `POST` | `/v1/decks/:id/cards/import` | `requireAuth` | User | `{ csv(1..1M chars), dryRun: boolean }` | `200`/`201 { rows, valid, created, maxRows: 2000 }` | Preview or import CSV/TSV cards |
| `GET` | `/v1/decks/:id/study` | `requireAuth` | User | Query: `mode(due\|all)`, `limit(1..500)` | `200 { deck, cards, newRemaining }` | Get flashcard study queue |
| `GET` | `/v1/decks/:id/quiz` | `requireAuth` + `requirePremium` | User | Query: `count(1..50)`, `direction` | `200 { deck, direction, questions }` | Generate 4-option quiz |
| `PATCH` | `/v1/cards/:id` | `requireAuth` | User | Partial `CardInput` | `200 { card }` | Update owned card |
| `DELETE` | `/v1/cards/:id` | `requireAuth` | User | Params: `id(uuid)` | `204` | Delete owned card |

---

## 4. Reviews, Library & Placement (`/v1/reviews`, `/v1/library`, `/v1/placement-test`)
| Method | Endpoint | Auth | Role | Request | Response | Purpose |
|---|---|---|---|---|---|---|
| `POST` | `/v1/reviews` | `requireAuth` | User | `{ cardId, recalled, responseMs, clientReviewId(uuid), source(flashcard\|quiz) }` | `201`/`200 { duplicate, progress }` | Submit SM-2 review idempotently |
| `GET` | `/v1/reviews/due` | `requireAuth` | User | Query: `limit(1..500)` | `200 { cards }` | List due cards across all decks |
| `GET` | `/v1/reviews/due/count` | `requireAuth` | User | — | `200 { count }` | Count total due cards |
| `GET` | `/v1/library` | `requireAuth` | User | Query: `level?`, `age?`, `q?` | `200 { items }` | Browse published library decks |
| `GET` | `/v1/library/recommended` | `requireAuth` | User | Query: `limit(1..12)` | `200 { items }` | Personalized library recommendations |
| `GET` | `/v1/library/:id` | `requireAuth` | User | Params: `id(uuid)` | `200 { deck, cards }` | View library deck & cards |
| `POST` | `/v1/library/:id/add` | `requireAuth` + `requirePremium` | User | Params: `id(uuid)` | `201`/`200 { deck, alreadyAdded }` | Clone library deck to user decks |
| `GET` | `/v1/placement-test` | `requireAuth` | User | — | `200 { questions, perLevel: 5, passMark: 3 }` | Fetch CEFR placement test |
| `POST` | `/v1/placement-test` | `requireAuth` | User | `{ answers: { id, answer }[](1..60) }` | `200 { level, correct, total, byLevel }` | Grade & save placement result |

---

## 5. AI, Stats, Billing & Public Settings (`/v1/ai`, `/v1/stats`, `/v1/billing`, `/v1/settings`)
| Method | Endpoint | Auth | Role | Request | Response | Purpose |
|---|---|---|---|---|---|---|
| `GET` | `/v1/ai/quota` | `requireAuth` | User | — | `200 { limit, used, remaining }` | Check daily AI call quota |
| `POST` | `/v1/ai/autofill` | `requireAuth` + `requirePremium` | User | `{ word(1..100), language? }` | `200 { card, cached, quota }` | AI-generate meaning, IPA, POS, example |
| `POST` | `/v1/ai/text-to-deck` | `requireAuth` + `requirePremium` | User | `{ text(20..5000), level? }` | `200 { title, cards, cached, quota }` | AI-extract up to 30 cards from text |
| `GET` | `/v1/stats/overview` | `requireAuth` | User | — | `200 { deckCount, totalCards, learned, mastered, new, due, totalReviews, reviewsToday, accuracy, streakDays }` | Basic learning overview |
| `GET` | `/v1/stats/timeline` | `requireAuth` + `requirePremium` | User | Query: `days(1..365)` | `200 { days }` | Daily review activity timeline |
| `GET` | `/v1/stats/forgetting-curve` | `requireAuth` + `requirePremium` | User | Query: `days(1..365)` | `200 { buckets }` | Empirical recall rate by interval bucket |
| `GET` | `/v1/billing/plan` | `requireAuth` | User | — | `200 { isPremium, premiumUntil, trialSecondsLeft, price, currency, days, trialSeconds, freeDeckLimit, paymentEnabled, sandbox, payments }` | Current plan & payment history |
| `POST` | `/v1/billing/checkout` | `requireAuth` | User | — | `201 { paymentUrl, txnRef }` | Create VNPay checkout URL |
| `GET` | `/v1/billing/vnpay/return` | `requireAuth` | User | Query: `vnp_*` | `200 { payment, access }` | Confirm VNPay return URL |
| `GET` | `/v1/billing/vnpay/ipn` | None | Public | Query: `vnp_*` | `200 { RspCode, Message }` | VNPay server-to-server IPN webhook |
| `GET` | `/v1/settings/public` | None | Public | — | `200 { premiumPriceVnd, premiumDays, trialMinutes, freeDeckLimit, aiDailyLimit, aiEnabled, announcement }` | Public app settings & banner |

---

## 6. Admin (`/v1/admin/*`, all require `requireAuth` + `requireAdmin`)
| Method | Endpoint | Request | Response | Purpose |
|---|---|---|---|---|
| `GET` | `/v1/admin/overview` | — | `200 { users, activeLearners, revenue, aiToday, placement }` | Dashboard KPIs |
| `GET` | `/v1/admin/overview/timeline` | Query: `days` | `200 { days }` | Daily signups, active learners, revenue |
| `GET` | `/v1/admin/users` | Query: `page, limit, q, plan, verified, locked, role, sort` | `200 { items, total, page, limit }` | Search/filter users |
| `GET` | `/v1/admin/users/:id` | Params: `id(uuid)` | `200 { user, profile, placement, decks, activity, payments, ai, auditLogs }` | Full user inspection |
| `POST` | `/v1/admin/users/:id/premium` | `{ days(1..3650), reason }` | `200 { user }` | Grant premium |
| `POST` | `/v1/admin/users/:id/premium/revoke` | `{ reason }` | `200 { user }` | Revoke premium |
| `POST` | `/v1/admin/users/:id/trial` | `{ minutes(0..1440), reason }` | `200 { user }` | Set trial minutes |
| `POST` | `/v1/admin/users/:id/lock` | `{ reason }` | `200 { user }` | Lock account & revoke sessions |
| `POST` | `/v1/admin/users/:id/unlock` | — | `200 { user }` | Unlock account |
| `POST` | `/v1/admin/users/:id/logout-all` | — | `200 { user }` | Force logout all sessions |
| `POST` | `/v1/admin/users/:id/verify-email` | — | `200 { user }` | Manually verify email |
| `PATCH` | `/v1/admin/users/:id/role` | `{ role: 'user'\|'admin' }` | `200 { user }` | Change user role |
| `DELETE` | `/v1/admin/users/:id` | `{ confirmEmail }` | `204` | Delete user (keeps payments) |
| `GET` | `/v1/admin/revenue` | Query: `days` | `200 { days, summary, timeline, expiringSoon }` | Revenue analytics |
| `GET` | `/v1/admin/payments` | Query: `status, q, from, to, page, limit` | `200 { items, total, page, limit }` | Payment list |
| `GET` | `/v1/admin/payments/export` | Query: `status, q, from, to` | `200 text/csv` | Export payments CSV (max 10k rows) |
| `GET` | `/v1/admin/audit-logs` | Query: `page, limit, targetType, targetId` | `200 { items, total, page, limit }` | Admin audit logs |
| `GET` | `/v1/admin/library` | Query: `page, limit, q, level, published, sort` | `200 { items, total, page, limit }` | List library decks |
| `POST` | `/v1/admin/library` | `libraryDeckInputSchema` | `201 { deck }` | Create library deck |
| `GET` | `/v1/admin/library/:id` | Params: `id(uuid)` | `200 { deck, cards }` | View library deck + cards |
| `PATCH` | `/v1/admin/library/:id` | `libraryDeckPatchSchema` | `200 { deck }` | Update library deck |
| `DELETE` | `/v1/admin/library/:id` | Params: `id(uuid)` | `204` | Delete library deck |
| `POST` | `/v1/admin/library/:id/cards` | `cardInputSchema` | `201 { card }` | Add card to library deck |
| `PATCH` | `/v1/admin/library/:id/cards/:cardId` | `cardInputSchema` | `200 { card }` | Update library card |
| `DELETE` | `/v1/admin/library/:id/cards/:cardId` | Params: `id, cardId` | `204` | Delete library card |
| `GET` | `/v1/admin/words` | Query: `page, limit, q, level, source, sort` | `200 { items, total, page, limit, distribution }` | Word difficulty table |
| `PUT` | `/v1/admin/words` | `{ word, score(1..10), cefrLevel }` | `200 { word }` | Manual difficulty override |
| `POST` | `/v1/admin/words/rescore` | `{ word }` | `200 { word, scored }` | Re-score word via Gemini |
| `GET` | `/v1/admin/words/forgotten` | Query: `days, minReviews, limit` | `200 { items }` | Most-forgotten words report |
| `GET` | `/v1/admin/ai-cache` | Query: `page, limit, task, q` | `200 { items, total, page, limit }` | Browse AI cache |
| `DELETE` | `/v1/admin/ai-cache/:hash` | Params: `hash` | `204` | Delete AI cache entry |
| `GET` | `/v1/admin/settings` | — | `200 { settings }` | Get all runtime settings |
| `PATCH` | `/v1/admin/settings` | `settingsPatchSchema` | `200 { settings }` | Update runtime settings |
| `GET` | `/v1/admin/system` | — | `200 { env, database, config, integrations, ... }` | System health & integrations |
| `GET` | `/v1/admin/ai-logs` | Query: `page, limit, task, status` | `200 { items, total, page, limit }` | Paginated AI logs |
| `GET` | `/v1/admin/ai-logs/summary` | Query: `days` | `200 { days, tasks, total, pricing }` | AI usage & USD cost summary |
