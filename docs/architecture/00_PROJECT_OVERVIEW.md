# 00 — Project Overview

> **Survey Date:** 2026-12-08  
> **Scope:** MEMORA Ecosystem (`memora-api`, `memora-frontend`, `MEMORA-ANDROID`)

## 1. System Summary

**MEMORA** is a Vietnamese-localized English vocabulary learning platform built around Spaced Repetition (SM-2), AI-assisted card creation and difficulty scoring, curated CEFR vocabulary library decks, placement testing, and a Freemium/Trial + VNPay subscription model.

The system consists of three repositories:

| Repository | Remote | Branch | Commit SHA | Role |
|---|---|---|---|---|
| `memora-api` | `https://github.com/vochithanh89/memora-api.git` | `main` | `e89e1351bfd4e2fedc1e5e4aee65ada322316e96` | Backend REST API on Cloudflare Workers + PostgreSQL (Hyperdrive) |
| `memora-frontend` | `https://github.com/vochithanh89/memora-frontend.git` | `main` | `0086b97de87898e191170645e0825ba1651992b1` | Web SSR + React Islands Frontend on Cloudflare Workers (Astro) |
| `MEMORA-ANDROID` | `https://github.com/tuan241/memora-android.git` | `main` | *(empty repo, no commits yet)* | Target Mobile App (Expo / React Native / TypeScript) |

## 2. High-Level Architecture

```
+-----------------------+        Service Binding (API)        +------------------------+
|   memora-frontend     |  ---------------------------------> |      memora-api        |
|  Astro SSR + Islands  |   (or HTTP /api/* same-origin proxy)|   Hono on CF Workers   |
+-----------------------+                                     +-----------+------------+
                                                                          |
                                                               Hyperdrive | pg.Pool (max 5)
                                                                          v
+-----------------------+         Direct HTTPS /v1/*          +------------------------+
|    MEMORA-ANDROID     |  ---------------------------------> |      PostgreSQL        |
| Expo Dev Build (RN)   |   (Cookie or Bearer? See Risk #1)   |   (19 Drizzle Tables)  |
+-----------------------+                                     +------------------------+
```

### Core Capabilities Implemented
1. **Authentication & Accounts:** Email/password registration with email verification, password reset, Google OAuth 2.0 + PKCE, JWT access tokens (15m) + rotating refresh tokens (30d) in `httpOnly` cookies, account locking, and role-based access (`user`, `admin`).
2. **Onboarding & Placement:** 5-step learner profile survey (age group, CEFR level, goals, target level, interests, daily minutes) and an adaptive 30-question CEFR (A1–C2) placement test.
3. **Deck & Card Management:** CRUD for user decks and vocabulary cards, CSV/TSV bulk import (up to 2,000 rows with dry-run preview), and curated Library decks filtered by CEFR level and age group.
4. **Spaced Repetition & Study:**
   - **Flashcard Study:** SM-2 algorithm initialized with AI word difficulty (`word_difficulty`), timezone-aware local midnight `due_at`, daily new card limit, and idempotent review logging (`clientReviewId`).
   - **Quiz Mode (Premium):** 4-option multiple-choice quiz (`word_to_meaning` / `meaning_to_word`) that also feeds into SM-2 review logs.
   - **Text-to-Speech:** Web Speech API (`window.speechSynthesis`) on web (device-local voice settings).
5. **AI Features (Google Gemini):**
   - **Autofill (Premium):** Generates Vietnamese meaning, IPA, part of speech, and example sentence.
   - **Text-to-Deck (Premium):** Extracts up to 30 vocabulary cards from pasted text.
   - **Background Difficulty Scoring (Automatic):** Scores new/cloned words 1–10 and assigns CEFR level in the background without consuming user AI quota.
6. **Analytics:** Learning overview (free), 7/30/90-day activity timeline (Premium), and empirical forgetting curve (Premium).
7. **Monetization & Billing:** Active-usage time-boxed Trial (default 10 minutes), Free Deck Limit (default 3 decks), and VNPay v2.1.0 checkout + IPN/return verification for Premium (default 99,000 VND / 30 days).
8. **Admin Console:** Overview KPIs, user management (grant/revoke premium, trial, lock, role, delete), revenue & payment CSV export, library CRUD, word difficulty overrides, AI cache/logs, runtime settings, system health, and audit logs.

## 3. Important Architectural Notes
- **HLR Cancelled:** Earlier design docs (`memora-api/docs/hlr.md`) planned a Half-Life Regression (HLR) A/B test. Per `docs/features.md` and actual `src/services/study.ts`, HLR was **cancelled** in favor of SM-2 + AI word difficulty. `study_progress.half_life` and `model_weights` remain in the DB schema, but all active reviews record `algorithm = 'sm2'`.
- **Cookie-First Auth:** `memora-api` currently reads `access_token` and `refresh_token` **exclusively from HTTP cookies**, not `Authorization: Bearer` headers (critical consideration for React Native / Expo; see `11_TECHNICAL_RISKS.md`).
