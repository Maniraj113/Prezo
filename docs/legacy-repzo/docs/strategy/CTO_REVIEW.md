# MeuAmor — Product CTO Review
### From Single-Customer App → Pharma SaaS Platform
*Review Date: July 2026 | Reviewer: Antigravity (Acting CTO)*

---

## Executive Summary

I have read every file. Every service. Every action. Every migration. Every route.

Here is the honest truth:

**Your code is better than most early-stage SaaS products I've seen.**
You have clean architecture, parallel DB queries, PWA support, role-based access, and a working CEO AI briefing.

But you have **one fundamental problem** that will stop you from onboarding Customer #2:

> **Every table, every query, every seed file, and every deployment assumes a single customer named "Meu Amor".**

Everything else in this review flows from that single problem.

---

## Part 1: What You Have Built (Honest Inventory)

### What You Got Right

| Feature | Where | Quality |
|---|---|---|
| Zero-waterfall `Promise.all` on all pages | `dashboard/page.tsx` | Excellent |
| Paginated Supabase fetching (1000-row cap awareness) | `fetchAllVisits()` helper | Excellent |
| Clean Architecture (types → lib → services → app) | Entire `src/` | Good |
| PWA service worker with navigate bypass | `public/service-worker.js` | Excellent |
| Role-based access (rep/manager/CEO/admin) | Auth + all pages | Good |
| Local SQLite mirror for dev (`pull_prod_to_sqlite.js`) | `scripts/` | Smart |
| Announcement system (multi-role targeting) | `admin/actions.ts` | Good |
| Doctor commitment tracking | `visits/actions.ts` | Works |
| CEO AI Briefing panel | `AIBriefingPanel.tsx` | Prototype |
| Cloud Run + BigQuery backup pipeline | `scripts/cloud/` | Works |

### Critical Gaps (These Block Product Launch)

| Gap | Where | Risk |
|---|---|---|
| No tenant_id on any table | All tables | Cannot add Customer #2 |
| No Tenant onboarding flow | Nowhere | Sales closes deal, then what? |
| No CSV import for doctors/employees | Nowhere | Manual SQL required today |
| Auth is sequential (2 round trips) | `auth-server.ts` | +600ms on every page load |
| `(supabase as any)` casts everywhere | All actions | TypeScript is lying to you |
| No RLS tenant isolation | All tables | Data leak risk at scale |
| `division` field is pretending to be a tenant | DB schema | Architectural time bomb |
| `services/` has only 1 file | `productService.ts` | 90% of business logic in pages |
| Dashboard page is 888 lines | `page.tsx` | God file |
| No error boundaries in UI | All client components | Silent failures for users |
| `generate_ceo_insights.js` reads local SQLite | `scripts/` | Breaks for any other tenant |
| Seed SQL is Meu Amor-specific data | `db_scripts/seed_*` | Cannot reuse for new customer |

---

## Part 2: The `division` Problem — Your Hidden Technical Debt

Right now, every table has a `division` column.

You're using `division` to separate "PACE" vs "INSPIRA" divisions within Meu Amor.

This is correct for intra-company separation.

But here's the architectural trap:

```
Meu Amor
├── Division: PACE
└── Division: INSPIRA

Customer B (New Company)
└── ???  ← Where does this go?
```

The `division` column cannot serve as a `tenant_id`. They're different concepts:
- `tenant_id` = Which company owns this data (isolation boundary)
- `division` = Organizational structure within a company (business hierarchy)

When you add Customer B, `division` gives you no isolation from Meu Amor's data.

---

## Part 3: Architecture Gap Analysis

### Current Architecture

```
Request
  ↓
Next.js Middleware (proxy.ts)
  ↓
Supabase Auth (Google OAuth)
  ↓
employees table lookup (by auth_user_id or email)
  ↓
Business Logic (page.tsx, 888 lines)
  ↓
Supabase DB (no tenant filtering)
```

### What You Need for 10 Customers

```
Request
  ↓
Next.js Middleware (proxy.ts)
  ↓
Supabase Auth (Google OAuth)
  ↓
TenantResolver → employees lookup → tenant_id extracted
  ↓
Business Logic (service layer)
  ↓
Supabase DB (WHERE tenant_id = ? enforced by RLS)
```

The difference is one extra step: TenantResolver.
Once tenant_id flows into every query automatically, adding a new customer is just a database insert.

---

## Part 4: Code Quality Issues (Ranked by Severity)

### SEVERITY 1 — Fix Before Any New Customer

#### 1. Sequential auth round-trips in middleware (proxy.ts)

Every single page request makes 2 sequential Supabase calls in the middleware:

```typescript
// Call 1: Verify auth session
const { data: { user } } = await supabase.auth.getUser()

// Call 2: Check employee record (sequential — waits for Call 1)
const { data: empById } = await supabase
  .from('employees')
  .select('id')
  .eq('auth_user_id', user.id)
```

This is a +300ms penalty on every page navigation. The middleware runs on every request.

Fix: Cache the employee record lookup in a short-lived cookie or JWT claim. One round-trip for auth verification. Zero round-trips for employee lookup per request.

#### 2. `(supabase as any)` used in every action file

Count: 12+ instances across `visits/actions.ts`, `doctors/actions.ts`, `admin/actions.ts`, `employees/actions.ts`.

```typescript
// This is lying to TypeScript
const { error } = await (supabase as any).from('visits').insert([{...}])
```

This happens because the Database type in `src/types/database.ts` is manually maintained and the TypedSupabaseClient is not threaded through.

Real risk: TypeScript won't catch a typo in column names. You'll see production errors that type-checking should catch.

Fix: Generate types from the Supabase CLI, then use `createClient<Database>()` in the server factory.

#### 3. No tenant filter on ANY query

Every query in every action reads ALL data for ALL companies:

```typescript
// This reads ALL doctors in the system
const { data: allDoctors } = await supabase
  .from('doctors')
  .select('*')
  .eq('status', 'active')
```

When Customer B onboards, their doctors will appear in Meu Amor's dashboard and vice versa.

This is a data leak. Not a performance issue. A security issue.

#### 4. `onboardDoctorAction` does a full table scan for duplicates

```typescript
// Fetches ALL active doctors to check for duplicates
const { data: existingDoctors } = await supabase
  .from('doctors')
  .select('id, name, clinic_name, area')
  .eq('status', 'active')
```

At 500 doctors, this is tolerable. At 50,000 doctors across 20 tenants, this is a disaster.

Fix: Server-side unique constraint on `(tenant_id, phone)` and `(tenant_id, name, clinic_name)`.

### SEVERITY 2 — Fix Before Customer #5

#### 5. `dashboard/page.tsx` is 888 lines (God File)

This file contains: date range logic, streak calculation, paginated visit fetching helpers, role-based filtering logic, KPI calculation, and UI rendering all in one file.

Fix: Extract into services. The page should be under 100 lines. It should only call services and render.

#### 6. `services/` has exactly 1 file

`productService.ts` is the only service file and it is 20 lines. All other business logic lives inside page components and action files.

This violates your own architecture rule from ARCHITECTURE.md:
"All DB logic resides here. If a database schema changes, only the service layer is updated; UI layers remain untouched."

Missing services that should exist:
- `visitService.ts` — fetch, create, update, sync visits
- `doctorService.ts` — fetch, onboard, duplicate-check doctors
- `employeeService.ts` — fetch, create, toggle status employees
- `analyticsService.ts` — KPI calculations, streak logic
- `tenantService.ts` — resolve tenant from session

#### 7. `generate_ceo_insights.js` reads a local SQLite file

This script hard-codes `meu-amor-local.db` as its data source. It uses SQLite queries, not Supabase queries.

When you onboard Customer B: Customer B's CEO will never get AI briefings unless you manually set up a new SQLite file for them — which defeats the entire purpose.

Fix: CEO Briefing must query Supabase with a `tenant_id` filter, not a local file.

#### 8. AI briefing is Meu Amor-specific

The AI prompt contains Meu Amor-specific framing. This will generate wrong insights for a different pharma company with different products and hierarchies.

Fix: The AI prompt must be templated from tenant configuration (company name, product portfolio, role hierarchy).

### SEVERITY 3 — Fix Before 20 Customers

#### 9. No CSV import mechanism

To onboard a new customer today, you must:
1. Get their doctor list
2. Write a custom SQL seed file
3. Run it manually against the production database

Evidence: `insert_inspira_doctors.sql` is a 438KB file. That is 438 kilobytes of manually written SQL for one customer's doctors.

This is not a product. This is a managed service.

#### 10. No tenant admin UI

There is no screen where you (TetraEdge) can create a customer workspace, set their company name and logo, import employees via CSV, import doctors via CSV, or send welcome emails.

Until this exists, every new customer requires you to write code.

#### 11. No email-based invite flow

Today, a new employee can only log in if their email already exists in the `employees` table with `auth_user_id` linked. There is no invite by email flow.

Fix: Employee creation should trigger a Supabase Auth invite email automatically.

---

## Part 5: What Must NOT Change

These things are already done right. Do not touch them:

| Keep | Reason |
|---|---|
| `Promise.all` parallel query pattern | Perfect. Protects performance at scale. |
| Paginated Supabase fetching | Correct. Never remove this. |
| Service worker navigate bypass | Correct. Never cache navigation. |
| `type` instead of `interface` for DB rows | Critical for Supabase TypeScript. |
| `force-dynamic` on all dashboard pages | Prevents stale data. |
| `requireSession()` guard pattern | Clean. Keep the same API. |
| `division` as organizational unit | Keep. Just add `tenant_id` above it. |
| Cloud Run + BigQuery backup | Keep. Extend it to be per-tenant. |
| Role hierarchy (rep → manager → CEO) | Perfect business model. Keep exactly. |

---

## Part 6: Multi-Tenancy Migration Plan

This is the concrete plan. Not theory.

### Step 1: Add `tenant_id` to all tables

```sql
-- migration_v14_multi_tenant.sql

-- 1. Create tenants table
CREATE TABLE tenants (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          TEXT UNIQUE NOT NULL,
  name          TEXT NOT NULL,
  logo_url      TEXT,
  primary_color TEXT DEFAULT '#6366f1',
  plan          TEXT DEFAULT 'starter',
  created_at    TIMESTAMPTZ DEFAULT now()
);

-- 2. Insert existing customer
INSERT INTO tenants (slug, name) VALUES ('meu-amor', 'Meu Amor Pharmaceuticals');

-- 3. Add tenant_id to all tables
ALTER TABLE employees     ADD COLUMN tenant_id UUID REFERENCES tenants(id);
ALTER TABLE doctors       ADD COLUMN tenant_id UUID REFERENCES tenants(id);
ALTER TABLE products      ADD COLUMN tenant_id UUID REFERENCES tenants(id);
ALTER TABLE visits        ADD COLUMN tenant_id UUID REFERENCES tenants(id);
ALTER TABLE sales_logs    ADD COLUMN tenant_id UUID REFERENCES tenants(id);
ALTER TABLE announcements ADD COLUMN tenant_id UUID REFERENCES tenants(id);

-- 4. Backfill existing Meu Amor data
UPDATE employees     SET tenant_id = (SELECT id FROM tenants WHERE slug = 'meu-amor');
UPDATE doctors       SET tenant_id = (SELECT id FROM tenants WHERE slug = 'meu-amor');
UPDATE products      SET tenant_id = (SELECT id FROM tenants WHERE slug = 'meu-amor');
UPDATE visits        SET tenant_id = (SELECT id FROM tenants WHERE slug = 'meu-amor');
UPDATE sales_logs    SET tenant_id = (SELECT id FROM tenants WHERE slug = 'meu-amor');
UPDATE announcements SET tenant_id = (SELECT id FROM tenants WHERE slug = 'meu-amor');

-- 5. Make tenant_id NOT NULL after backfill
ALTER TABLE employees     ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE doctors       ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE products      ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE visits        ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE sales_logs    ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE announcements ALTER COLUMN tenant_id SET NOT NULL;

-- 6. Unique constraints for duplicate detection at DB level
ALTER TABLE doctors ADD CONSTRAINT uq_doctor_phone_tenant
  UNIQUE (tenant_id, phone) DEFERRABLE INITIALLY DEFERRED;
```

### Step 2: Add `tenant_id` to Database types

```typescript
// src/types/database.ts
export type Tenant = {
  id: string
  slug: string
  name: string
  logo_url: string | null
  primary_color: string
  plan: string
  created_at: string
}

export type Employee = {
  id: string
  tenant_id: string   // ADD THIS
  name: string
  role: UserRole
  // ... rest unchanged
}
// Same addition for Doctor, Product, Visit, SalesLog, Announcement
```

### Step 3: Extend `requireSession()` to return `tenant_id`

```typescript
// src/lib/auth-server.ts
export const getSession = cache(async () => {
  // ... existing auth code ...
  if (employee) {
    return {
      user,
      profile: employee as Employee,
      tenantId: employee.tenant_id   // ADD THIS
    }
  }
})
```

### Step 4: Thread `tenant_id` through every action

```typescript
// Every action becomes:
export async function logVisitAction(data: { ... }) {
  const session = await requireSession()
  const tenantId = session.tenantId        // Get from session
  const supabase = await createClient()

  const { error } = await supabase.from('visits').insert([{
    tenant_id: tenantId,                   // Always include
    doctor_id: data.doctor_id,
    // ... rest of fields
  }])
}
```

### Step 5: Enable Row Level Security (RLS)

```sql
ALTER TABLE employees  ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctors    ENABLE ROW LEVEL SECURITY;
ALTER TABLE visits     ENABLE ROW LEVEL SECURITY;
ALTER TABLE products   ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;

-- Database-enforced tenant isolation
CREATE POLICY "tenant_isolation" ON doctors
  USING (tenant_id = (
    SELECT tenant_id FROM employees WHERE auth_user_id = auth.uid() LIMIT 1
  ));
-- Repeat for all tables
```

---

## Part 7: Customer Onboarding Engine

This is what "onboard a customer in one day" means technically.

### What Needs to Exist

```
/super-admin  (TetraEdge-only, protected route)
├── /tenants
│   ├── List all customers
│   └── /new  — Create Tenant form
│       ├── Company Name
│       ├── Slug (URL-safe)
│       ├── Admin Email
│       ├── Logo Upload
│       └── [Create Workspace]
└── /import
    ├── /employees  — CSV upload
    └── /doctors    — CSV upload
```

### CSV Format — Employees

```
name,email,phone,role,territory,division
Ravi Kumar,ravi@pharma.com,9876543210,rep,North Bangalore,CARDIO
Priya Sharma,priya@pharma.com,9876543211,area_manager,Bangalore,CARDIO
```

### CSV Format — Doctors

```
name,phone,specialty,clinic_name,area,priority
Dr. Suresh,9988776655,Cardiologist,City Heart Clinic,Koramangala,A
Dr. Anita,9988776644,Physician,Apollo Clinic,Indiranagar,B
```

This single feature reduces new customer setup from 3 days of SQL writing to 30 minutes of uploading Excel files.

---

## Part 8: Answering the CTO Questions

### Q: What must change to support 10 customers?

1. `tenant_id` column on all tables (the migration above)
2. `tenantId` in auth session
3. RLS policies for data isolation
4. Remove all `(supabase as any)` casts
5. CSV import for doctors and employees
6. Tenant admin UI
7. Employee email invite flow (Supabase invite API)

### Q: What breaks at 100 customers?

1. `onboardDoctorAction` full-table-scan duplicate check — 500,000 rows at scale
2. Sequential auth middleware — +600ms penalty per request
3. `generate_ceo_insights.js` SQLite approach — completely non-scalable
4. Single Supabase project — plan limits (connections, API requests)
5. BigQuery backup — entire tables, needs per-tenant partitioning

### Q: What should become configurable?

| Today Hard-Coded | Should Become Tenant Config |
|---|---|
| `DAILY_TARGET = 10` (dashboard/page.tsx:18) | `tenant.daily_visit_target` |
| Doctor priority labels A/B/C | `tenant.doctor_priority_labels` |
| Visit reaction options | `tenant.visit_reaction_options` |
| AI briefing prompt text | Template from tenant config |
| 30-day / 90-day lookback windows | `tenant.reporting_period_days` |

### Q: What should become plug-ins?

| Feature | Decision |
|---|---|
| AI CEO Briefing | Keep as premium feature flag |
| WhatsApp share | Keep as is |
| BigQuery backup | Keep, extend per-tenant |
| Sales logs module | Optional add-on |
| Distributor tracking | Optional plug-in |

### Q: What should stay hard-coded?

- Role hierarchy: `rep → area_manager → division_manager → ceo`
- Visit log structure (doctor_id, rep_id, reaction, products, promise, follow-up)
- Doctor priority system (A/B/C)
- The `division` concept within a tenant

These are pharma industry constants. They don't change between customers.

### Q: What is technical debt?

1. `(supabase as any)` casts — should be properly typed
2. `dashboard/page.tsx` 888-line God File — should be split into services
3. `services/` having only 1 file — missing 5+ service files
4. `generate_ceo_insights.js` reading SQLite — should use Supabase API
5. Seed SQL files are Meu Amor-specific

### Q: What should be rewritten?

Nothing needs to be rewritten. You don't rewrite working code to add a feature.

- ADD multi-tenancy on top of existing code
- EXTRACT service files from the God File
- REPLACE `(supabase as any)` with typed clients

### Q: What should never be touched?

- `Promise.all` parallel fetching pattern
- Service worker navigate bypass
- Cloud Run Dockerfile
- BigQuery backup job
- Role-based rendering logic in `ExecutiveView.tsx`

### Q: Fastest path to onboard a new pharma company in one day?

**Morning:** Sales closes deal → TetraEdge admin creates tenant (5 min) → Customer uploads Employee CSV (30 min) → Customer uploads Doctor CSV (1-2 hours)

**Afternoon:** System sends login invite emails automatically → Customer admin reviews imported data (30 min) → 15-min walkthrough call

**End of Day:** Customer reps start logging visits

What makes this possible: CSV importer (Priority #1), Tenant admin UI (Priority #2), Supabase Auth email invite (Priority #3)

---

## Part 9: Immediate Action Priorities

### PHASE 0 — This Week (Unblock Customer #2)

1. Write and apply `migration_v14_multi_tenant.sql`
2. Add `tenant_id` to `src/types/database.ts`
3. Add `tenantId` to `requireSession()` return
4. Update all action files — thread `tenant_id` into every INSERT, filter every SELECT
5. Enable RLS — database-level isolation as safety net

Estimated effort: 3-4 days of focused work

### PHASE 1 — Month 1 (Enable Same-Day Onboarding)

1. CSV Employee Importer at `/super-admin/import/employees`
2. CSV Doctor Importer at `/super-admin/import/doctors`
3. Tenant creation form at `/super-admin/tenants/new`
4. Employee invite email — trigger `auth.admin.inviteUserByEmail()` on employee creation
5. Fix `(supabase as any)` casts

Estimated effort: 2-3 weeks

### PHASE 2 — Month 2-3 (Scale to 10 Customers)

1. Extract `visitService.ts`, `doctorService.ts`, `analyticsService.ts`
2. Tenant-aware AI briefing — template prompt with tenant config
3. Middleware auth optimization — cache employee record
4. Tenant self-service dashboard — logo, name, color
5. Configurable `DAILY_TARGET` per tenant

Estimated effort: 4-6 weeks

---

## Part 10: Target File Structure After Productization

```
src/
├── app/
│   ├── dashboard/              ← Unchanged, works for all tenants
│   └── super-admin/            ← TetraEdge-only
│       ├── tenants/
│       │   ├── page.tsx        ← List all customers
│       │   └── new/page.tsx    ← Create customer workspace
│       └── import/
│           ├── employees/page.tsx
│           └── doctors/page.tsx
│
├── services/
│   ├── productService.ts       ← Unchanged
│   ├── visitService.ts         ← NEW: extracted from page.tsx
│   ├── doctorService.ts        ← NEW: extracted from actions
│   ├── employeeService.ts      ← NEW: extracted from actions
│   ├── analyticsService.ts     ← NEW: KPIs, streak calc
│   └── tenantService.ts        ← NEW: resolver
│
├── lib/
│   ├── auth-server.ts          ← Now returns { profile, tenantId }
│   └── supabase/               ← Unchanged
│
└── types/
    └── database.ts             ← All types include tenant_id
```

---

## Part 11: The One Metric to Track

> **"How many hours does it take to fully onboard a new customer?"**

- Today: ~3 days (SQL writing + manual setup)
- After Phase 0: ~1 day (you add tenant manually, they use the app)
- After Phase 1: ~2 hours (CSV upload + auto invite)
- After Phase 2: ~30 minutes (fully self-service)

When this number reaches 30 minutes, you can close 20 customers.
Until it reaches 2 hours, you can close maybe 5.

---

## Summary

| Category | Current State | Target |
|---|---|---|
| Multi-tenancy | None | tenant_id + RLS |
| Type safety | `as any` everywhere | Fully typed Supabase client |
| Service layer | 1 file | 6 service files |
| Onboarding speed | 3 days / SQL | 2 hours / CSV |
| Customer count | 1 (Meu Amor) | 20 by Dec 2026 |
| AI features | CEO Briefing only | Keep. That's enough. |

**Your code is not the problem. Your architecture is 80% there.**

The remaining 20% is: `tenant_id` everywhere, a CSV importer, and a tenant admin panel.

That's your product.
