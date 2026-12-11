# 📘 MeuAmor Product & System Design Handbook
This is the single source of truth for the **MeuAmor Field Intelligence System (FIS)**. It contains the complete end-to-end system design, a scalable roadmap for growing from 40 to 4,000 users, API handling mechanisms, AI enablement models, a functional verification catalog, and developer onboarding instructions.

---

## 🗺️ 1. End-to-End System Design (Interview Cheat-Sheet)

If you are explaining this system in a technical interview, here is how you describe it, along with the real-world engineering challenges faced and how they were solved.

### High-Level Architecture
MeuAmor is a **mobile-first, offline-capable Field Intelligence System** designed for the pharmaceutical/life sciences industry. It bridges the gap between field sales actions (Medical Representative cabin calls) and corporate intelligence (CEO dashboards & AI reports).

*   **Frontend**: Next.js App Router, Tailwind CSS + Custom CSS Variables. Enabled as a Progressive Web App (PWA) with iOS optimization (meta tags, standalone mode).
*   **Database (Production)**: Supabase PostgreSQL with strict Row-Level Security (RLS) policies.
*   **Database (Local Dev)**: An offline-first redirection layer using a local SQLite database (`meu-amor-local.db`) with client-factory mocking to match the Supabase JS client API.
*   **Serverless Compute**: Google Cloud Run container hosting Next.js.
*   **Analytics Pipeline**: Google Cloud Storage (GCS) and Google BigQuery for nightly backups and analytical modeling.
*   **AI Engine**: Vertex AI for generating daily/weekly/monthly strategic business briefs.

---

### Key Technical Challenges & Solutions

#### Challenge 1: The "Singapore Waterfall" Query Latency (~900ms page loads)
*   **Problem**: In early versions, Next.js Server Components loaded dashboard widgets sequentially. Because Supabase databases are located in secure regions (e.g., Singapore/Mumbai) and direct round-trips from serverless environments take ~300ms, three nested `await` calls caused a 900ms blocking delay.
*   **Solution**: We enforced the **Zero-Waterfall Law**. All queries in a page are launched concurrently using `Promise.all`. We fetch full raw datasets in parallel and resolve relational mappings (e.g., filtering doctors assigned to direct reports under specific Area Managers) **in-memory** in JavaScript (0ms).

#### Challenge 2: PWA Caching vs. Authentication Redirect Loops
*   **Problem**: Standard service worker Cache-First setups cached navigate requests (`event.request.mode === 'navigate'`). When user sessions expired, the service worker returned the cached HTML layout, preventing redirects to `/login` or caching authentication callbacks. This locked users in infinite redirection loops.
*   **Solution**: We hardened [service-worker.js](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/MeuAmor/meu-amor-app/public/service-worker.js) to enforce a **strict bypass for navigation requests** and auth endpoints (Google OAuth routes, `/auth/callback`, etc.). Static assets (webpack bundles, fonts, icons) use Cache-First, while all HTML and API routes use Network-Only with a JSON 503 fallback.

#### Challenge 3: TypeScript Index Signatures in Supabase (The `never` row bug)
*   **Problem**: The generated Supabase client maps database rows to shapes extending `Record<string, unknown>`. Because TypeScript `interface` types are open-ended and do not receive implicit index signatures, passing interfaces to the client caused table queries to resolve to type `never[]`.
*   **Solution**: We enforce the use of closed **`type` aliases** instead of `interface` for all database-bound models, ensuring clean compatibility with `@supabase/postgrest-js`.

---

## 📈 2. Scaling Strategy: Scaling from 40 to 4,000 Users

As MeuAmor scales from **1 customer (40 users)** to **100 customers (4,000 users)**, we must address scaling bottlenecks at the Database, Compute, and Frontend layers.

```
                         SCALING MATRIX (100x Growth)
  
       40 Users                                            4,000 Users
  ┌─────────────────┐                                  ┌──────────────────┐
  │ • Single Tenant │                                  │ • Multi-Tenant   │
  │ • Direct Conn   │ ───────────────► ────────────────► │ • Conn Pooling   │
  │ • Simple Query  │                                  │ • Read Replicas  │
  │ • No Sharding   │                                  │ • Table Partition│
  └─────────────────┘                                  └──────────────────┘
```

### 1. Database Multi-Tenancy Design
To onboard 100 enterprise customers, we will transition to a **Logical Multi-Tenancy model** using Postgres Row-Level Security:
*   Add a `tenant_id` column to all tables.
*   Configure the database client to append the tenant token to request headers.
*   Enable Postgres RLS to isolate queries automatically:
    ```sql
    CREATE POLICY tenant_isolation_policy ON doctors
      FOR ALL TO authenticated
      USING (tenant_id = (SELECT current_setting('app.current_tenant_id', true)));
    ```
*   *Why Logical over Physical schemas?* Logical isolation is highly cost-effective, makes global database migrations simple to run, and easily fits within Supabase's pricing model.

### 2. Database Connection Pooling
4,000 field reps logging visits simultaneously will saturate database connection limits.
*   **Action**: Route all transactions through Supabase **PgBouncer (port 6543)** in **Transaction Mode**. This allows thousands of clients to share a smaller pool of active Postgres connections, saving DB memory.

### 3. PostgreSQL Query & Table Optimization
*   **Indexes**: Add B-Tree indexes on composite query keys: `(tenant_id, assigned_rep_id)` on `doctors`, and `(tenant_id, doctor_id)` on `visits`.
*   **Partitioning**: Partition the heavy transaction tables (`visits`, `sales_logs`) by month or tenant:
    ```sql
    CREATE TABLE visits (
        id uuid NOT NULL,
        tenant_id uuid NOT NULL,
        created_at timestamptz NOT NULL,
        ...
    ) PARTITION BY RANGE (created_at);
    ```

### 4. Serverless Compute Scaling (Cloud Run)
*   **Autoscaling**: Configure Cloud Run minimum instances to `1` (prevents cold starts for reps in the field) and maximum to `50` instances.
*   **Concurrency**: Set container concurrency to `80` requests/container to optimize CPU utilization.

### 5. Frontend & Offline Sync
*   **Offline Queue**: Use indexedDB inside the PWA to store pending visit logs when network coverage is low. Synchronize them sequentially via a background sync service worker as soon as connectivity resumes.

---

## 🔀 3. API Request Handling Lifecycle

Every API interaction in MeuAmor follows a structured lifecycle depending on the origin of the request:

```mermaid
graph TD
    Client[Browser PWA Client] -->|1. Interactive Actions| Action[Next.js Server Action]
    Client -->|2. Page Navigations| SSR[Next.js Server Component]
    Client -->|3. Background Tasks| API[API Route Serverless Endpoint]
    
    Action -->|DB Queries| SupaServer[Supabase Server Client]
    SSR -->|DB Queries| SupaServer
    API -->|Secure/Admin Queries| SupaAdmin[Supabase Admin Client]
    
    SupaServer -->|HTTPS REST| SupaDB[Supabase Postgres DB]
    SupaAdmin -->|HTTPS REST| SupaDB
```

1.  **Server Actions (`actions.ts`)**: Used for client mutations (e.g., logging a visit, saving chemist sales). These actions run server-side and automatically revalidate the Next.js cache.
2.  **Server Components (`page.tsx`)**: Securely verify the session cookie via `requireSession()`. If valid, they retrieve data concurrently using `Promise.all`.
3.  **API Routes (`/api/...`)**: Serverless endpoints used for automated tasks (e.g., Vertex AI daily briefings, cron jobs). They use the `createAdminClient()` bypass key to query restricted datasets.

---

## 🤖 4. AI Enablement & Agent Blueprints

MeuAmor currently utilizes a Generative AI layer to process unstructured field data into executive intelligence.

### Current Implementation: Vertex AI CEO Briefings
*   **How it works**: A nightly Cloud Run job fetches all unstructured visit notes (`personal_notes`) and sentiments logged during the day.
*   **Deduplication**: Filters out duplicate joint-calls logged by multiple reps for the same doctor/date to avoid inflated metrics.
*   **Prompt Architecture**: Instructs Gemini to act as a **growth-oriented Sales Director**. It groups insights by division, categorizes doctor conversion readiness (e.g., *Strong Interest*, *Awaiting Entry*, *Time Sinks*), and flags territory bottlenecks.
*   **Sanitization**: A post-processing utility strips all technical terminology (e.g., "DB", "Vertex", "API") to ensure the report remains focused on business metrics.

---

### Future AI Agent Blueprints (Business Value Creation)

#### 1. Automated WhatsApp Nurturing Agent (CRM Accelerator)
*   **Trigger**: A rep logs a visit and toggles the "Doctor Committed" button, specifying a follow-up goal.
*   **Workflow**:
    1.  The agent triggers a serverless background task.
    2.  It references the discussed products and looks up compliant clinical trial PDFs in the system directory.
    3.  It generates a customized message draft (e.g., *"Hi Dr. Sharma, following our chat about Gynecology focus product X, here is the clinical study you requested..."*) and sends it to the rep's WhatsApp dashboard via WhatsApp Business API links.
*   **Business Impact**: Bridges the 2-week gap between rep visits with compliant medical communications, keeping the product top-of-mind.

#### 2. Stockout Predictor & Rep Router (Supply Chain Protection)
*   **Trigger**: Weekly chemist sales log uploads.
*   **Workflow**:
    1.  The agent calculates average doctor prescription rates based on historic visit logs and chemist sales log splits.
    2.  If doctor commitments suggest high sales but local chemist inventory logs show declining stocks, the agent flags an impending stockout.
    3.  It automatically updates the daily planner for the local rep to prioritize a "Stockist Check" visit.
*   **Business Impact**: Eliminates lost revenue caused by pharmacies substituting alternative brands when our products are out of stock.

---

## 🔍 5. Functionality Verification Catalog (Testing Guide)

Use this checklist to manually verify that all parts of the MeuAmor application function correctly:

### 🔑 Authentication & Access Control
- [ ] **Google OAuth Sign In**: Navigating to `/login` and signing in with a corporate Google account successfully maps the user to an employee profile and redirects to `/dashboard`.
- [ ] **Role Access boundaries**:
    - [ ] `rep`: Can *only* see doctors and visits matching their `employee.id`.
    - [ ] `manager`: Can see aggregate stats, select a team rep via filters, and view the selected rep's doctors and planner logs in read-only mode.
    - [ ] `division_manager` & `admin`: Can see Pace & Inspira division dashboards and view any rep in the entire company directory.

### 🩺 Doctor CRM (Doctor 360)
- [ ] **Doctor List Search**: Typing a doctor's name in the directory filters the directory reactively.
- [ ] **Neglected Targets Filter**: Check the dashboard "Attention Needed" card. It must list only doctors unvisited for 15+ days.
- [ ] **Doctor 360 Modal Tabs**: Clicking a doctor opens the modal.
    - [ ] **Overview**: Displays correct contact info and birthdays.
    - [ ] **Intelligence**: Displays correct engagement strategy based on specialty.
    - [ ] **Activity**: Displays chronological timeline of visits, sentiments, and follow-up goals.

### 📝 Visit Logging
- [ ] **Log Visit Modal Validations**:
    - [ ] Ensure the form blocks submission if products, sentiment, or follow-up goal are missing.
    - [ ] Toggling the gold **"Doctor Committed"** switch adds the commitment status to the database.
- [ ] **Commitment Badge**: Verify that committed visits appear with a gold trophy icon in the Activity History feed.

### 🛍️ Sales Logging (Chemist Sales Split)
- [ ] **Pharmacy Suggestion**: The sales log input auto-suggests nearby pharmacies based on the doctor's visit history.
- [ ] **Value Multiplier**: Entering the quantity of a product sold must auto-calculate the rupee amount based on product price.
- [ ] **CSV Export**: The Admin/CEO can export the full sales ledger to CSV.

---

## 💻 6. Team Handover & Developer Workflow

Welcome to the team! To get started developing MeuAmor, follow these guidelines.

### Local Development Setup
1.  **Install dependencies**:
    ```bash
    npm install
    ```
2.  **Environment Configuration**: Copy `.env.example` to `.env.local`. Set `USE_SQLITE=true` to redirect database queries to the local SQLite file (`meu-amor-local.db`).
3.  **Run the local server**:
    ```bash
    npm run dev
    ```
4.  **Run verification checks**:
    Ensure the build compiles cleanly:
    ```bash
    npx tsc --noEmit
    npm run lint
    ```

### Step-by-Step Feature Implementation Pipeline
When adding a new feature (e.g., adding a new *Expenses* module):
1.  **Database Migration**: Apply changes in Supabase and run local migrations in SQLite. Define strict Row-Level Security (RLS) policies.
2.  **Type Generation**: Generate updated TypeScript types using the Supabase CLI, placing them in `src/types/database.ts`. Always use closed `type` definitions.
3.  **Service Layer**: Add query methods inside the `src/services/` directory. Keep all database logic isolated here.
4.  **Server Actions**: Write Next.js Server Actions in `actions.ts` files inside page directories for state mutations.
5.  **UI & Components**: Design mobile-responsive views using CSS variables. Ensure any server components wrap queries in `Promise.all` to avoid page waterfalls.

---

*Handbook Version: 2.0.0 | Compiled on June 29, 2026*  
*TetraEdge Development Team*
