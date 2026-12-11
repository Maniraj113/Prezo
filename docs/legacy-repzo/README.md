# MeuAmor | Field Intelligence System (FIS)

> A pharma SaaS platform for field sales teams. Tracks doctor engagement, visit logs, commitments, and team performance — built for pharmaceutical companies across India.

---

## Quick Start (Developer)

```bash
# 1. Copy environment file
cp .env.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY

# 2. Install
npm install

# 3. Run locally (auto-syncs prod → local SQLite, clears .next cache)
npm run dev
```

---

## Key Files to Read First

| File | Purpose |
|---|---|
| `docs/index.html` | **🎯 Master Documentation Hub.** Interactive 1-page visual summary of all folders & docs. |
| `DEVELOPER_SOP.md` | **Engineering Lawbook.** Zero-waterfall, cache-bypass, Supabase 1000-row cap. |
| `docs/strategy/PRODUCT_ROADMAP.md` | **Product Scaling Strategy.** 3-phase plan to 20 customers by Dec 2026. |
| `docs/pitch_deck/Repzo_BITSoM_Vertex_Pitch_Deck_v2.pptx` | **Pitch Deck.** Active 12-slide commercial deck (₹50L sales expansion ask). |
| `docs/technical/ARCHITECTURE.md` | System architecture, flow diagrams. |
| `docs/technical/db_scripts/` | All database migrations (v1-v16). |
| `src/types/database.ts` | Single source of truth for all DB types. |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, React 19) |
| Database | Supabase (PostgreSQL) |
| Auth | Supabase Auth (Google OAuth + email invite) |
| Deployment | Google Cloud Run (Docker) |
| PWA | Custom Service Worker + Web Manifest |
| Local Dev | SQLite mirror (auto-synced from prod) |
| AI | Google Vertex AI (CEO Briefing only) |
| Backup | Google BigQuery (nightly via Cloud Scheduler) |

---

## Project Structure

```
meu-amor-app/
│
├── src/
│   ├── app/                    # Next.js App Router (routes + server actions)
│   │   ├── dashboard/          # Core app (doctors, visits, followups, employees...)
│   │   ├── api/dev/            # Dev-only API routes (role switcher, CEO briefing)
│   │   ├── login/              # Login page + OAuth callback
│   │   └── signup/             # Signup flow
│   │
│   ├── components/             # React components (all client/server)
│   │   ├── dashboard/          # KPIs, charts, AI panel, visit modals
│   │   ├── doctors/            # Doctor CRM components
│   │   ├── employees/          # Employee management
│   │   ├── visits/             # Visit log form
│   │   ├── layout/             # Shell, sidebar, bottom nav
│   │   └── ui/                 # Atoms (Card, Badge, Select)
│   │
│   ├── services/               # Business logic (DB abstraction layer)
│   │   └── productService.ts   # Active product fetching
│   │
│   ├── lib/                    # Infrastructure (auth, Supabase clients, utils)
│   │   ├── auth-server.ts      # requireSession() — all pages use this
│   │   ├── sqlite.ts           # Local dev SQLite query builder
│   │   ├── supabase/           # Server + client factory
│   │   └── utils.ts            # Date, formatting helpers
│   │
│   └── types/
│       └── database.ts         # All TypeScript types for DB rows
│
├── scripts/                    # Developer automation scripts
│   ├── pull_prod_to_sqlite.js  # Syncs prod → local SQLite (runs on `npm run dev`)
│   ├── bust_sw_cache.js        # Bumps service worker version (runs on `npm run build`)
│   ├── generate_ceo_insights.js # AI CEO briefing generator
│   ├── deploy_prod.bat         # Production deploy to Cloud Run
│   ├── deploy_prod_auto.bat    # Auto-deploy with changelog
│   ├── deploy_qa_auto.bat      # QA environment deploy
│   └── run_local.bat           # Local dev shortcut
│
├── docs/
│   ├── technical/              # Architecture, auth guide, performance SOP, DB migrations
│   ├── business/               # Original requirements, CEO requirements, workflow docs
│   └── operations/             # Changelog, project status, test plan
│
├── public/                     # Static files (service worker, icons, manifest)
│
└── _nonfocus/                  # Archived files (not needed daily — see _nonfocus/README.md)
```

---

## Database Tables

| Table | Description |
|---|---|
| `tenants` | Customer registry (multi-tenant — added v14) |
| `employees` | Users (reps, managers, admins, CEO) |
| `doctors` | Doctor CRM (A/B/C priority, commitment tracking) |
| `visits` | Visit logs (reaction, products pushed, follow-up, commitment) |
| `products` | Product catalog per tenant |
| `sales_logs` | Sales data from distributors |
| `announcements` | Push announcements (role/division targeted) |

---

## Role Hierarchy

```
CEO / Admin
    └── Division Manager
            └── Area Manager
                    └── Rep
```

All data queries are scoped to the user's role and their direct team hierarchy, computed in-memory (not via sequential DB calls).

---

## Coding Rules (Non-Negotiable)

1. **No sequential `await` inside pages** — all DB calls in `Promise.all()`
2. **No `(supabase as any)` casts** — use typed client always
3. **Every INSERT must include `tenant_id`** — after Phase 0 migration
4. **`export const dynamic = 'force-dynamic'`** on all pages with DB queries
5. **Never cache navigation requests** in the service worker

Full rules: see `DEVELOPER_SOP.md`

---

## Current Phase: Phase 0 — Multi-Tenant Foundation

**Status:** In Progress  
**Target:** August 2026

The `migration_v14_multi_tenant.sql` file in `docs/technical/db_scripts/` is ready to run. This adds multi-tenant isolation to all tables.

See `PRODUCT_ROADMAP.md` for the full plan.

---

*Version: 1.20.0 | Last Updated: July 2026*
