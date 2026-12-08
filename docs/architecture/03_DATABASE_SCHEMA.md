# 03 — Database Schema

> **Source:** `d:\memora\memora-api\src\db\schema.ts`  
> **Engine:** PostgreSQL (via Cloudflare Hyperdrive)  
> **ORM:** Drizzle ORM with `casing: 'snake_case'` (camelCase TS keys map to `snake_case` SQL columns).  
> **Note:** `timestamps` = `created_at timestamptz NOT NULL DEFAULT now()` + `updated_at timestamptz NOT NULL DEFAULT now()`.

---

## 1. Enums (`pgEnum`)
- `srs_algorithm`: `'sm2' | 'hlr'`
- `ab_group`: `'sm2' | 'adaptive'`
- `ai_task`: `'autofill' | 'text_to_deck' | 'difficulty'`
- `ai_status`: `'success' | 'cached' | 'error'`
- `review_source`: `'flashcard' | 'quiz'`
- `email_token_purpose`: `'verify_email' | 'reset_password'`
- `user_role`: `'user' | 'admin'`
- `payment_status`: `'pending' | 'paid' | 'failed'`

---

## 2. Tables (19 Total)

### 2.1 `users`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` |
| `email` | `text` | NOT NULL, UNIQUE |
| `password_hash` | `text` | nullable (null for Google-only accounts) |
| `email_verified_at` | `timestamptz` | nullable |
| `name` | `text` | NOT NULL |
| `timezone` | `text` | NOT NULL, `DEFAULT 'Asia/Ho_Chi_Minh'` |
| `level` | `text` | nullable (`A1`..`C2`) |
| `daily_new_limit` | `smallint` | NOT NULL, `DEFAULT 20` |
| `ab_group` | `ab_group` | NOT NULL |
| `premium_until` | `timestamptz` | nullable |
| `trial_used_seconds` | `integer` | NOT NULL, `DEFAULT 0` |
| `trial_beat_at` | `timestamptz` | nullable |
| `role` | `user_role` | NOT NULL, `DEFAULT 'user'` |
| `locked_at` | `timestamptz` | nullable |
| `locked_reason` | `text` | nullable |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |

### 2.2 `learner_profiles`
| Column | Type | Constraints / Default |
|---|---|---|
| `user_id` | `uuid` | PK, FK → `users.id` (`ON DELETE CASCADE`) |
| `level` | `text` | nullable |
| `target_level` | `text` | nullable |
| `goals` | `text[]` | NOT NULL, `DEFAULT '{}'::text[]` |
| `interests` | `text[]` | NOT NULL, `DEFAULT '{}'::text[]` |
| `daily_minutes` | `smallint` | nullable |
| `age_group` | `text` | nullable (`kids` \| `teens` \| `adults`) |
| `completed_at` | `timestamptz` | nullable |
| `skipped_at` | `timestamptz` | nullable |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |

### 2.3 `placement_results`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` |
| `user_id` | `uuid` | NOT NULL, FK → `users.id` (`ON DELETE CASCADE`) |
| `level` | `text` | NOT NULL |
| `correct` | `smallint` | NOT NULL |
| `total` | `smallint` | NOT NULL |
| `by_level` | `jsonb` | NOT NULL |
| `created_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
- **Index:** `(user_id, created_at)`

### 2.4 `refresh_tokens`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` |
| `user_id` | `uuid` | NOT NULL, FK → `users.id` (`ON DELETE CASCADE`) |
| `token_hash` | `text` | NOT NULL, UNIQUE (SHA-256 hex) |
| `expires_at` | `timestamptz` | NOT NULL |
| `revoked_at` | `timestamptz` | nullable |
| `rotated_at` | `timestamptz` | nullable |
| `created_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
- **Index:** `(user_id)`

### 2.5 `email_tokens`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` |
| `user_id` | `uuid` | NOT NULL, FK → `users.id` (`ON DELETE CASCADE`) |
| `purpose` | `email_token_purpose` | NOT NULL |
| `token_hash` | `text` | NOT NULL, UNIQUE (SHA-256 hex) |
| `expires_at` | `timestamptz` | NOT NULL |
| `used_at` | `timestamptz` | nullable |
| `created_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
- **Index:** `(user_id, purpose, created_at)`

### 2.6 `oauth_accounts`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` |
| `user_id` | `uuid` | NOT NULL, FK → `users.id` (`ON DELETE CASCADE`) |
| `provider` | `text` | NOT NULL (`'google'`) |
| `provider_user_id` | `text` | NOT NULL |
| `email` | `text` | NOT NULL |
| `created_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
- **Indexes:** UNIQUE `(provider, provider_user_id)`, `(user_id)`

### 2.7 `library_decks`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` |
| `slug` | `text` | NOT NULL, UNIQUE |
| `title` | `text` | NOT NULL |
| `description` | `text` | NOT NULL |
| `level` | `text` | NOT NULL |
| `topic` | `text` | NOT NULL |
| `interests` | `text[]` | NOT NULL, `DEFAULT '{}'::text[]` |
| `age_groups` | `text[]` | NOT NULL, `DEFAULT '{}'::text[]` |
| `language` | `text` | NOT NULL, `DEFAULT 'en'` |
| `card_count` | `integer` | NOT NULL, `DEFAULT 0` |
| `sort_order` | `integer` | NOT NULL, `DEFAULT 0` |
| `is_published` | `boolean` | NOT NULL, `DEFAULT true` |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
- **Index:** `(level, sort_order)`

### 2.8 `library_cards`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` |
| `library_deck_id` | `uuid` | NOT NULL, FK → `library_decks.id` (`ON DELETE CASCADE`) |
| `position` | `integer` | NOT NULL |
| `word` | `text` | NOT NULL |
| `meaning` | `text` | NOT NULL |
| `ipa` | `text` | nullable |
| `part_of_speech` | `text` | nullable |
| `example` | `text` | nullable |
- **Index:** `(library_deck_id, position)`

### 2.9 `decks`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` |
| `user_id` | `uuid` | NOT NULL, FK → `users.id` (`ON DELETE CASCADE`) |
| `title` | `text` | NOT NULL |
| `description` | `text` | nullable |
| `language` | `text` | NOT NULL, `DEFAULT 'en'` |
| `card_count` | `integer` | NOT NULL, `DEFAULT 0` |
| `source_library_deck_id` | `uuid` | nullable, FK → `library_decks.id` (`ON DELETE SET NULL`) |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
- **Indexes:** `(user_id, updated_at)`, `(user_id, source_library_deck_id)`, `decks_title_trgm_idx` GIN (`title` `gin_trgm_ops`)

### 2.10 `cards`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` |
| `deck_id` | `uuid` | NOT NULL, FK → `decks.id` (`ON DELETE CASCADE`) |
| `word` | `text` | NOT NULL |
| `word_normalized` | `text` | NOT NULL |
| `meaning` | `text` | NOT NULL |
| `ipa` | `text` | nullable |
| `part_of_speech` | `text` | nullable |
| `example` | `text` | nullable |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
- **Index:** UNIQUE `(deck_id, word_normalized)`

### 2.11 `study_progress`
| Column | Type | Constraints / Default |
|---|---|---|
| `user_id` | `uuid` | PK part 1, FK → `users.id` (`ON DELETE CASCADE`) |
| `card_id` | `uuid` | PK part 2, FK → `cards.id` (`ON DELETE CASCADE`) |
| `ease_factor` | `double precision` | NOT NULL, `DEFAULT 2.5` |
| `interval_days` | `double precision` | NOT NULL, `DEFAULT 0` |
| `repetitions` | `integer` | NOT NULL, `DEFAULT 0` |
| `half_life` | `double precision` | nullable (unused while HLR is disabled) |
| `review_count` | `integer` | NOT NULL, `DEFAULT 0` |
| `lapse_count` | `integer` | NOT NULL, `DEFAULT 0` |
| `streak` | `integer` | NOT NULL, `DEFAULT 0` |
| `last_reviewed_at` | `timestamptz` | nullable |
| `due_at` | `timestamptz` | NOT NULL |
- **Index:** `(user_id, due_at)`

### 2.12 `review_logs`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `bigserial` | PK |
| `client_review_id` | `uuid` | NOT NULL, UNIQUE (idempotency key) |
| `user_id` | `uuid` | NOT NULL, FK → `users.id` (`ON DELETE CASCADE`) |
| `card_id` | `uuid` | NOT NULL, FK → `cards.id` (`ON DELETE CASCADE`) |
| `reviewed_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
| `recalled` | `boolean` | NOT NULL |
| `response_ms` | `integer` | NOT NULL |
| `delta_days` | `double precision` | nullable (null on card's first review) |
| `algorithm` | `srs_algorithm` | NOT NULL |
| `predicted_p` | `double precision` | nullable |
| `model_version` | `integer` | nullable |
| `source` | `review_source` | NOT NULL, `DEFAULT 'flashcard'` |
- **Indexes:** `(user_id, reviewed_at)`, `(card_id)`, `(reviewed_at)`

### 2.13 `word_difficulty`
| Column | Type | Constraints / Default |
|---|---|---|
| `word` | `text` | PK part 1 (normalized) |
| `language` | `text` | PK part 2 |
| `score` | `smallint` | NOT NULL (`1..10`) |
| `cefr_level` | `text` | nullable (`A1..C2`) |
| `model` | `text` | NOT NULL |
| `source` | `text` | NOT NULL, `DEFAULT 'ai'` (`'ai' \| 'manual'`) |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |

### 2.14 `ai_generation_logs`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `bigserial` | PK |
| `user_id` | `uuid` | NOT NULL, FK → `users.id` (`ON DELETE CASCADE`) |
| `task` | `ai_task` | NOT NULL |
| `input_hash` | `text` | NOT NULL |
| `status` | `ai_status` | NOT NULL |
| `model` | `text` | nullable |
| `tokens_in` | `integer` | nullable |
| `tokens_out` | `integer` | nullable |
| `latency_ms` | `integer` | nullable |
| `error` | `text` | nullable |
| `created_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
- **Index:** `(user_id, created_at)`

### 2.15 `ai_cache`
| Column | Type | Constraints / Default |
|---|---|---|
| `input_hash` | `text` | PK |
| `task` | `ai_task` | NOT NULL |
| `response` | `jsonb` | NOT NULL |
| `created_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |

### 2.16 `payments`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` |
| `user_id` | `uuid` | nullable, FK → `users.id` (`ON DELETE SET NULL`) |
| `provider` | `text` | NOT NULL, `DEFAULT 'vnpay'` |
| `txn_ref` | `text` | NOT NULL, UNIQUE |
| `amount` | `integer` | NOT NULL (VND) |
| `months` | `smallint` | NOT NULL, `DEFAULT 1` |
| `days` | `integer` | NOT NULL, `DEFAULT 30` |
| `status` | `payment_status` | NOT NULL, `DEFAULT 'pending'` |
| `response_code` | `text` | nullable |
| `transaction_no` | `text` | nullable |
| `bank_code` | `text` | nullable |
| `pay_date` | `text` | nullable |
| `created_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
| `paid_at` | `timestamptz` | nullable |
- **Index:** `(user_id, created_at)`

### 2.17 `admin_audit_logs`
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `bigserial` | PK |
| `admin_id` | `uuid` | nullable, FK → `users.id` (`ON DELETE SET NULL`) |
| `action` | `text` | NOT NULL |
| `target_type` | `text` | NOT NULL |
| `target_id` | `text` | NOT NULL |
| `data` | `jsonb` | NOT NULL, `DEFAULT '{}'` |
| `created_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
- **Indexes:** `(created_at)`, `(target_type, target_id, created_at)`

### 2.18 `model_weights` *(legacy/unused while HLR is disabled)*
| Column | Type | Constraints / Default |
|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` |
| `version` | `integer` | NOT NULL, UNIQUE |
| `weights` | `jsonb` | NOT NULL |
| `metrics` | `jsonb` | NOT NULL |
| `is_active` | `boolean` | NOT NULL, `DEFAULT false` |
| `trained_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
- **Index:** partial unique `(is_active) WHERE is_active`

### 2.19 `app_settings`
| Column | Type | Constraints / Default |
|---|---|---|
| `key` | `text` | PK |
| `value` | `jsonb` | NOT NULL |
| `updated_by` | `uuid` | nullable, FK → `users.id` (`ON DELETE SET NULL`) |
| `updated_at` | `timestamptz` | NOT NULL, `DEFAULT now()` |
