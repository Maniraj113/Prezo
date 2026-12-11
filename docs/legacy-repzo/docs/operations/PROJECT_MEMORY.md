# 🧠 Project Memory: Meu Amor Field Intelligence System

This document is the single source of truth for the project's architecture, decisions, and hard-won lessons.

---

## 📁 Directory Structure

### 1. Documentation & Business Logic
- **`docs/`**: Technical documentation and system audits.
  - `PROJECT_MEMORY.md`: This file — core system overview.
  - `PROJECT_STATUS.md`: Detailed functional map and implementation status.
  - `CODING_SOP.md`: Mandatory coding standards — **read before writing any code**.
  - `PERFORMANCE_SOP.md`: **Critical** — parallel query law, anti-patterns, and correct patterns.
  - `typescript_supabase_best_practices.md`: Why `type` not `interface` for DB rows.
  - `AUTH_GUIDE.md`: Google OAuth + Supabase auth flow.
  - `CHANGELOG.md`: Version history.

### 2. Application Source (`src/`)
- `src/app/dashboard/`: All main dashboard pages — `doctors`, `followups`, `planner`, `visits`.
- `src/components/`: Reusable React components.
- `src/lib/`: Supabase client, utilities, auth helpers.
- `src/services/`: Shared data-fetching logic (e.g., `productService`).
- `src/types/database.ts`: Supabase-generated TypeScript types.

### 3. Automation & Deployment
- `scripts/`: Entry-point `.bat` files.
- `scripts/cloud/backup_job/`: Cloud Run backup job (REST API-based).
- `scripts/cloud/deploy_backup.bat`: Deploy the backup Cloud Run job.
- `scripts/deploy_prod.bat`: Full production deploy (build → Cloud Build → Cloud Run).
- `scripts/release.bat`: Tag + changelog automation.

---

## 🏗️ Architecture Decisions

### Auth
- **Google OAuth only** via Supabase Auth.
- Users sign in with their work Google email (e.g., `@meuamor.co.in`).
- On first login, a profile is auto-created in the `employees` table matched by email.
- Role is stored in `employees.role` and read server-side via `requireSession()`.
- Allowed email domains must be whitelisted in Supabase Auth → Providers → Google.

### Data Fetching (THE MOST IMPORTANT RULE)
**Every server component fetches ALL required data in a single `Promise.all()`.**

- The `employees` table (~20 rows) is always fetched whole. Manager→Rep hierarchy is computed in-memory.
- This eliminates all sequential DB waterfalls that were causing 2-3s page loads.
- See `docs/PERFORMANCE_SOP.md` for full explanation and code examples.

### Role Hierarchy
```
CEO / Admin       → sees all data
Division Manager  → sees their managers + those managers' reps
Area Manager      → sees their direct rep team
Rep               → sees only their own doctors/visits
```
Role scoping is computed in-memory from a single `employees` fetch. Never via sequential DB calls.

### Backup & BigQuery
- **Method**: Supabase REST API (direct port 5432 is blocked from Cloud Run).
- **Container**: `scripts/cloud/backup_job/` — runs as a Cloud Run Job.
- **Schedule**: Nightly at 11 PM IST via Cloud Scheduler.
- **Retention**: 15 days (older files auto-deleted by backup script).
- **Tables**: `visits`, `doctors`, `employees`, `products`, `distributors`.
- **BigQuery**: Data loaded to `meu_amor_backup` dataset, auto schema detection.

---

## 🗝️ Business UX Decisions

| Decision | Rationale |
|---|---|
| Dashboard = Compass, Doctor Profile = Tool | Prevents accidental actions; forces rep to review context before logging |
| Bottom Action Anchors on mobile | Thumb-friendly — Call, WhatsApp, Log Visit all at bottom |
| No shortcut buttons on list cards | Reduces cognitive load; single tap → profile → action |
| `force-dynamic` on all dashboard pages | Transactional data must always be fresh; no stale caches |

---

## 🔥 Hard-Learned Lessons (May 2026 Production Issues)

### 1. Sequential DB Calls = Invisible Latency
The most damaging issue in the project. Caused 2-3 second page loads with just 1 user.

**Root cause:** Pages had `await supabase` inside `if (role === 'manager')` blocks
before the main data fetch. Each conditional await adds ~300ms.

**Fix:** Fetch ALL employees first in the main `Promise.all`. Filter in-memory.
Never await inside role conditionals.

### 2. Supabase Port 5432 is Blocked from Cloud Run
Direct `psql`/`pg_dump` connections fail silently from Cloud Run.
The bash script would succeed (exit code 0) but write an empty 20-byte file.

**Fix:** Use Supabase REST API for all automated exports. The API is reliable and
uses the same HTTPS channel as the frontend.

### 3. Always Verify Actual Output
Multiple fixes were "deployed" without checking the actual result (empty CSV files,
no BigQuery data). Always confirm the output artifact exists and has real data.

### 4. `interface` vs `type` for Supabase Rows
Using `interface` for DB row types causes TypeScript to infer `never` for query results.
Always use `type` for anything passed to Supabase. See `typescript_supabase_best_practices.md`.

---

## 📊 Current Scale (as of May 2026)

- Employees: ~20 (1 CEO, 1-2 Managers, ~15 Reps)
- Doctors: ~150
- Visits: Growing daily
- Products: ~50
- Distributors: ~10

---

**Last Updated**: May 18, 2026
