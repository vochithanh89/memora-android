# 08 — Admin Functionality & Android Scope

> **Sources:** `memora-frontend/src/pages/admin/*`, `memora-api/src/routes/admin*.ts`, `memora-api/src/services/admin/*`

---

## 1. Web Admin Capabilities (12 Pages)

| Category | Web Route | Backend Endpoints | Features |
|---|---|---|---|
| **Dashboard** | `/admin` | `GET /v1/admin/overview`, `/overview/timeline` | User/learner/premium/revenue/AI KPIs, daily charts, placement distribution |
| **User Management** | `/admin/users`, `/admin/users/[id]` | `GET /v1/admin/users`, `/:id`, `POST .../premium`, `.../revoke`, `.../trial`, `.../lock`, `.../unlock`, `.../logout-all`, `.../verify-email`, `PATCH .../role`, `DELETE ...` | Search/filter users, inspect full detail, grant/revoke premium, set trial, lock/unlock, force logout, verify email, role change, delete user |
| **Revenue & Payments** | `/admin/revenue` | `GET /v1/admin/revenue`, `/payments`, `/payments/export` | Revenue KPIs, daily chart, expiring soon, payment search, CSV export |
| **Library Content** | `/admin/library`, `/admin/library/[id]` | `GET/POST/PATCH/DELETE /v1/admin/library*` | Full CRUD on `library_decks` and `library_cards` (with AI autofill) |
| **Word Difficulty** | `/admin/words` | `GET/PUT /v1/admin/words`, `POST .../rescore`, `GET .../forgotten` | Override AI difficulty score/CEFR, trigger rescore, view forgotten words |
| **AI Cache** | `/admin/ai-cache` | `GET /v1/admin/ai-cache`, `DELETE .../ai-cache/:hash` | Browse & purge cached Gemini responses |
| **AI Logs** | `/admin/ai-logs` | `GET /v1/admin/ai-logs`, `/ai-logs/summary` | Token usage, error rates, latency, estimated USD cost |
| **Settings** | `/admin/settings` | `GET/PATCH /v1/admin/settings` | Configure pricing, trial minutes, free deck limit, AI toggle/limit/pricing, global announcement |
| **System Health** | `/admin/system` | `GET /v1/admin/system` | DB latency/row counts, missing env vars, integration status |
| **Audit Logs** | `/admin/audit` | `GET /v1/admin/audit-logs` | Searchable log of all admin mutations |

---

## 2. Recommended Android Admin Scope
Per project requirements, Android Admin should implement **essential operational/triage functions only**, leaving heavy content editing, bulk tables, and reporting on Web Admin:

### Include in Android Admin (Phase-appropriate)
1. **Admin Overview Dashboard:** Quick KPI summary (`GET /v1/admin/overview`) — active learners, today's revenue, AI usage, system health status.
2. **User Lookup & Support Actions:** Search users (`GET /v1/admin/users`), view user detail (`GET /v1/admin/users/:id`), grant/revoke premium, adjust trial minutes, lock/unlock account, force logout, manual email verify.
3. **Runtime Settings Toggle:** Quick emergency controls (`GET/PATCH /v1/admin/settings`) — toggle `aiEnabled` or update the global `announcement` banner.

### Keep on Web Admin Only
- Library deck & card CRUD (`/admin/library/*`) — better suited to desktop editing.
- Word difficulty bulk table & forgotten words (`/admin/words`).
- Revenue CSV export & detailed payment tables (`/admin/revenue`).
- AI cache inspection & AI logs (`/admin/ai-cache`, `/admin/ai-logs`).
- Full audit log exploration (`/admin/audit`) & system diagnostics (`/admin/system`).
