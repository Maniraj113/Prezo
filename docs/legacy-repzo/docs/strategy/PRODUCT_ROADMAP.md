# MeuAmor — Product Roadmap
### Goal: 20 pharma customers by December 2026

---

## The North Star Question

> **"Can a new pharma company start using the product in one day?"**

Every technical decision this year is measured against this question.

---

## Current State (July 2026)

- **1 customer** (Meu Amor Pharmaceuticals)
- **Version:** 1.20.0
- **Platform:** Next.js 16 + Supabase + Cloud Run + PWA
- **Active modules:** Dashboard, Doctors CRM, Visits Log, Follow-ups, Planner, Employees, Products, Sales Logs, AI CEO Briefing, Announcements
- **Onboarding time today:** ~3 days (requires SQL writing by developer)

---

## Phase 0 — Unblock Customer #2 (Target: End of August 2026)

**Goal:** Be able to add a second customer to the database safely without their data mixing with Meu Amor.

### Tasks

- [ ] Run `migration_v14_multi_tenant.sql` (adds `tenants` table + `tenant_id` to all 6 tables + backfills Meu Amor data + RLS)
- [ ] Update `src/types/database.ts` — add `tenant_id` to all types + add `Tenant` type
- [ ] Update `src/lib/auth-server.ts` — `requireSession()` must return `tenantId`
- [ ] Update all 4 action files — thread `tenant_id` into every INSERT, filter every SELECT
  - `src/app/dashboard/visits/actions.ts`
  - `src/app/dashboard/doctors/actions.ts`
  - `src/app/dashboard/admin/actions.ts`
  - `src/app/dashboard/employees/actions.ts`
- [ ] Update `src/app/dashboard/page.tsx` — add `tenant_id` filter to all queries
- [ ] Update `src/app/dashboard/doctors/page.tsx` — same
- [ ] Update `src/app/dashboard/followups/page.tsx` — same
- [ ] Remove all `(supabase as any)` casts — use typed client
- [ ] Test: Create a second test tenant, verify data isolation

**Estimated effort:** 3-4 days  
**Outcome:** Can safely have 2+ tenants in the database

---

## Phase 1 — Same-Day Onboarding (Target: End of September 2026)

**Goal:** A new customer can be onboarded in under 2 hours without writing code.

### Tasks

- [ ] Build CSV Employee Importer (`/super-admin/import/employees`)
  - Accepts: name, email, phone, role, territory, division
  - Validates and inserts with correct `tenant_id`
- [ ] Build CSV Doctor Importer (`/super-admin/import/doctors`)
  - Accepts: name, phone, specialty, clinic_name, area, priority
  - Validates uniqueness per tenant
- [ ] Build Tenant creation form (`/super-admin/tenants/new`)
  - Fields: Company Name, Slug, Admin Email, Logo, Primary Color
  - Creates tenant record + triggers admin invite email
- [ ] Employee invite email
  - When admin creates an employee, trigger `supabase.auth.admin.inviteUserByEmail()`
  - New employee gets welcome email with login link
- [ ] Tenant-aware login page
  - Show tenant logo on login screen (resolve by domain or slug)
- [ ] Update `pull_prod_to_sqlite.js` — support multi-tenant SQLite sync for dev

**Estimated effort:** 2-3 weeks  
**Outcome:** Onboard a new customer in < 2 hours with CSV upload

---

## Phase 2 — Scale to 10 Customers (Target: End of November 2026)

**Goal:** 10 paying customers, self-sufficient, minimal developer involvement per customer.

### Tasks

- [ ] Extract service files from God Files
  - `src/services/visitService.ts` (extracted from `dashboard/page.tsx`)
  - `src/services/doctorService.ts` (extracted from doctor actions)
  - `src/services/analyticsService.ts` (KPI calcs, streak logic)
  - `src/services/tenantService.ts` (tenant resolver, config loader)
- [ ] Make `DAILY_TARGET` configurable per tenant (stored in `tenants` table)
- [ ] Tenant-aware AI CEO Briefing (prompt templated from tenant config)
- [ ] Middleware auth optimization (cache `tenant_id` + `employee_id` in JWT to eliminate 1 DB round-trip per request)
- [ ] Tenant self-service dashboard (`/settings`)
  - Update logo, primary color, company name
  - View subscription plan
- [ ] Per-tenant reporting periods (configurable start-of-month, etc.)
- [ ] Fix `generate_ceo_insights.js` — must query Supabase with `tenant_id`, not local SQLite

**Estimated effort:** 4-6 weeks  
**Outcome:** 10+ tenants, self-service, < 30 min future onboarding

---

## What We Are NOT Building

These will wait until Phase 2+ is complete:

- ❌ New AI modules (reports, predictions, recommendations)
- ❌ Mobile native app (PWA is sufficient)
- ❌ Distributor/stockist full module (exists but keep basic)
- ❌ Advanced analytics (BigQuery is already backing up)
- ❌ Billing/payment integration

Customers don't buy AI. They buy software that solves daily operational problems reliably.

---

## The Onboarding Metric

| Phase | Onboarding Time | Customer Capacity |
|---|---|---|
| Today | ~3 days | Max 2-3/year |
| Phase 0 | ~1 day | ~5/year |
| Phase 1 | ~2 hours | ~20/year |
| Phase 2 | ~30 minutes | ~50+/year |

---

## Architecture Decision Record

### ADR-001: Shared Database, Row-Level Security

**Decision:** All tenants share one Supabase database, isolated by `tenant_id` + RLS policies.

**Why not separate databases per tenant?**
- At 20 customers, managing 20 separate Supabase projects is expensive (~$25/project/month = $500/month just for infra)
- RLS provides production-grade isolation without the operational overhead
- One database = one backup pipeline, one deployment, one codebase

**When to revisit:** If any single tenant exceeds 500,000 rows in visits or doctors.

### ADR-002: `division` stays as organizational unit, `tenant_id` is the isolation boundary

**Decision:** Do not repurpose `division` as a tenant. Add `tenant_id` as a separate column.

**Why:**
- `division` is a business concept (PACE, INSPIRA within a company)
- `tenant_id` is an infrastructure concept (which company owns this row)
- Mixing them creates confusion and bugs

### ADR-003: Freeze all new AI features until Phase 1 complete

**Decision:** No new AI modules until same-day onboarding is possible.

**Why:** AI features are a premium upsell. Core CRM reliability is table stakes. Without reliable onboarding, AI features are irrelevant.

---

## Key Files for Developers

| Purpose | File |
|---|---|
| Architecture overview | `docs/technical/ARCHITECTURE.md` |
| Coding rules & patterns | `DEVELOPER_SOP.md` |
| Database schema + migrations | `docs/technical/db_scripts/` |
| Multi-tenant migration (Phase 0) | `docs/technical/db_scripts/migration_v14_multi_tenant.sql` |
| Type definitions | `src/types/database.ts` |
| Auth & session | `src/lib/auth-server.ts` |
| Visit actions | `src/app/dashboard/visits/actions.ts` |
| Doctor actions | `src/app/dashboard/doctors/actions.ts` |
| CTO Review + Code Audit | (See artifacts in Antigravity IDE) |

---

*Last updated: July 2026*
*Next review: August 2026 (after Phase 0 completion)*
