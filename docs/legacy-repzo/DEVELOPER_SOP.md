# 🏆 Master Developer Playbook & Standard Operating Procedure (SOP)

This document is the master playbook and **Standard Operating Procedure (SOP)** for the development, maintenance, and scaling of the **MeuAmor Field Intelligence System (FIS)**. It compiles all architectural patterns, lessons learned, service worker caching configs, performance database rules, and critical mistakes fixed during development to ensure zero-regression, clean, and highly modular code.

---

## 🗺️ 1. Modular Architecture & Directory Structure

MeuAmor is structured around **Clean Architecture** principles, enforcing a strict unidirectional dependency rule: **inner layers (domain, services) must never depend on outer layers (UI components, pages).**

```mermaid
graph TD
    classDef domain fill:#f9f,stroke:#333,stroke-width:2px;
    classDef infra fill:#bbf,stroke:#333,stroke-width:2px;
    classDef application fill:#fdf,stroke:#333,stroke-width:2px;
    classDef presentation fill:#ffb,stroke:#333,stroke-width:2px;

    Types[types/database.ts & derived models]:::domain
    SupaFactory[lib/supabase/ Server & Client]:::infra
    AuthGuard[lib/auth-server.ts Session verification]:::infra
    ProdService[services/productService.ts]:::application
    AppRouter[app/ Next.js App Router]:::presentation
    UIComponents[components/ui/ Atoms & Skeletons]:::presentation
    DashboardWidgets[components/dashboard/ Widgets]:::presentation

    AppRouter --> DashboardWidgets
    DashboardWidgets --> UIComponents
    AppRouter --> ProdService
    ProdService --> SupaFactory
    ProdService --> Types
    AuthGuard --> SupaFactory
    AppRouter --> AuthGuard
```

### Architectural Boundaries & Rules

| Layer | Path | Responsibility | Boundary Constraints |
| :--- | :--- | :--- | :--- |
| **Presentation** | `src/app/`<br/>`src/components/` | Captures inputs, renders premium interface, handles interactivity, and displays loaders. | **Must never** contain raw SQL, direct DB mutations, or highly complex data transformations. Must delegate to application services/actions. |
| **Application Services** | `src/services/` | Encapsulates specific domain use cases (e.g. fetching products, logging visits). | **All database logic** resides here. If a table schema changes, only the service layer is updated; UI layers remain untouched. |
| **Infrastructure** | `src/lib/` | Integrates external frameworks (Supabase SSR factories, auth guards, general utils). | Wraps external dependencies. Prevents third-party library API changes from breaking application layers. |
| **Domain & Types** | `src/types/` | Defines compile-time database rows, schemas, and public enterprise models. | Generated automatically from the live PostgreSQL database. Do not edit manually. |

---

## ⚡ 2. The Database Performance Law (Zero-Waterfall Queries)

> [!IMPORTANT]
> **The Zero-Waterfall Rule:** Never place an `await` database query inside a conditional block or below another query within a server component. 
> Every sequential `await` adds a blocking Singapore round-trip latency of **~300ms**.

### ❌ The Latency Anti-Pattern: Sequential Waterfall
The following pattern blocks JavaScript execution, causing a 900ms load delay:
```typescript
// ❌ WRONG: Three sequential round trips (Singapore roundtrip = ~300ms each)
export default async function Page() {
  const { profile } = await requireSession()
  const supabase = await createClient()

  // Sequential Call #1
  const { data: directReports } = await supabase
    .from('employees').select('id').eq('manager_id', profile.id)
  const repIds = directReports.map(r => r.id)

  // Sequential Call #2 (waits for #1)
  const { data: doctors } = await supabase
    .from('doctors').select('*').in('assigned_rep_id', repIds)

  // Sequential Call #3 (waits for #2)
  const { data: visits } = await supabase.from('visits').select('*')
}
```

### ✅ The Clean Pattern: Promise.all + In-Memory Filtering
Fire all queries simultaneously. The total loading time is capped at the slowest single query (~300ms):
```typescript
// ✅ CORRECT: Queries run in parallel; relationships computed in JavaScript
export default async function Page() {
  const { profile } = await requireSession() // Single allowed sequential await
  const supabase = await createClient()

  // All database calls fire concurrently
  const [
    { data: allEmployees },
    { data: allDoctors },
    { data: visits },
    products,
  ] = await Promise.all([
    supabase.from('employees').select('id, name, role, manager_id'),
    supabase.from('doctors').select('*').eq('status', 'active'),
    supabase.from('visits').select('*').eq('rep_id', profile.id).limit(200),
    getActiveProducts(),
  ])

  // Compute team hierarchy in-memory (0ms)
  const everyone = allEmployees || []
  let teamRepIds: string[] = []

  if (profile.role === 'area_manager') {
    teamRepIds = everyone.filter(e => e.manager_id === profile.id).map(e => e.id)
  } else if (profile.role === 'division_manager') {
    const managerIds = everyone.filter(e => e.manager_id === profile.id).map(e => e.id)
    teamRepIds = everyone.filter(e => managerIds.includes(e.manager_id)).map(e => e.id)
  }

  // Filter dataset based on computed team hierarchy
  const doctors = profile.role === 'rep'
    ? allDoctors.filter(d => d.assigned_rep_id === profile.id)
    : teamRepIds.length > 0
      ? allDoctors.filter(d => teamRepIds.includes(d.assigned_rep_id))
      : allDoctors // CEO & Admin read all
}
```

---

## 📱 3. PWA & Service Worker Hardening

To prevent offline data desynchronization and infinite redirection loops, the PWA service worker must follow a strict caching hierarchy.

### Service Worker Registration
Register the service worker inside [layout.tsx](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/MeuAmor/meu-amor-app/src/app/layout.tsx) using Next.js `Script` with the `afterInteractive` strategy:
```tsx
import Script from 'next/script'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script
          id="pwa-service-worker"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker.register('/service-worker.js').then(function(reg) {
                  console.log('PWA Service Worker registered:', reg.scope);
                }).catch(function(err) {
                  console.error('PWA SW registration failed:', err);
                });
              }
            `,
          }}
        />
      </body>
    </html>
  )
}
```

### Caching Strategy in [service-worker.js](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/MeuAmor/meu-amor-app/public/service-worker.js)
The service worker uses a **Cache-First** strategy for static assets and a strict **Network-Only** passthrough with fallback for dynamic endpoints and HTML layout routes.

> [!CAUTION]
> **Never Cache Navigation Requests.**
> Caching requests with `mode === 'navigate'` (HTML documents) will cache the login page or the dashboard layout, leading to cached redirections, authentication loops, or loading stale data.

```javascript
// public/service-worker.js
const CACHE_NAME = 'meu-amor-v3';
const PRE_CACHE = ['/manifest.json', '/icon.png'];

// Patterns that MUST bypass service worker intercepting
const PASSTHROUGH_PATTERNS = [
  /^\/login/,
  /^\/signup/,
  /^\/auth\//,
  /\?redirectedFrom=/,
  /supabase\.co/,            // External Supabase API calls
  /\/_next\/webpack-hmr/,    // Local Dev hot reloading
];

self.addEventListener('fetch', (event) => {
  const url = event.request.url;

  // Rule 1: Always pass through navigate requests (HTML pages)
  if (event.request.mode === 'navigate') return;

  // Rule 2: Pass through mutations (POST, PUT, DELETE) and Auth/API routes
  if (event.request.method !== 'GET' || shouldPassthrough(url)) return;

  // Rule 3: Cache-First for static assets, webpack bundles, and Google fonts
  if (
    url.includes('/_next/static/') ||
    url.includes('/icon') ||
    url.includes('/manifest.json') ||
    url.includes('fonts.googleapis.com') ||
    url.includes('fonts.gstatic.com')
  ) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (!response || response.status !== 200 || response.type === 'opaque') {
            return response;
          }
          const cloned = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, cloned));
          return response;
        });
      })
    );
    return;
  }

  // Rule 4: Network-Only for dynamic data / APIs with a JSON 503 fallback
  event.respondWith(
    fetch(event.request).catch(() => {
      return new Response(JSON.stringify({ error: 'Network unavailable' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    })
  );
});
```

---

## 🔒 4. Supabase & TypeScript Best Practices

TypeScript handles `interface` and `type` differently with respect to **index signatures** and structural compatibility. This difference is critical for Supabase integration.

### The `never` Table Row Type Bug
Supabase's client types (via `@supabase/postgrest-js`) type all table rows using a generic parameter that must extend `GenericTable`:
```typescript
export type GenericTable = {
  Row: Record<string, unknown> // Row MUST be assignable to Record<string, unknown>
  Insert: Record<string, unknown>
  Update: Record<string, unknown>
  Relationships: GenericRelationship[]
}
```

- **Why `interface` Fails:** Interfaces are open-ended and do not receive implicit index signatures. Since `interface Employee` is not assignable to `Record<string, unknown>`, Supabase falls back to `never` for the row type. Queries like `supabase.from('employees').select('*')` then return type `never[]`, causing compilation failures: `Property 'name' does not exist on type 'never'`.
- **Why `type` Succeeds:** A `type` alias is a closed object shape. It receives implicit index signatures and compiles correctly with the Supabase client.

### Best Practices:
1. **Always use `type` for database rows**:
   ```typescript
   // ✅ CORRECT
   export type Employee = { id: string; name: string; }
   
   // ❌ WRONG
   export interface Employee { id: string; name: string; }
   ```
2. **Derive Types from generated Database schemas**:
   ```typescript
   import { Database } from './database'
   
   export type EmployeeRow = Database['public']['Tables']['employees']['Row']
   export type NewEmployeeInsert = Database['public']['Tables']['employees']['Insert']
   ```
3. **Database Client Instances**:
   - On Server: Use `createClient()` from `@/lib/supabase/server`.
   - On Client/Browser: Use `createBrowserClient()` from `@/lib/supabase/client`.
   - Never expose `SERVICE_ROLE_KEY` to the browser.
4. **Row-Level Security (RLS)**: Always verify that both `INSERT` and `UPDATE` policies are written in migration files alongside `SELECT` permissions. Missing write policies cause silent form failures in production.

---

## 🚀 5. Cloud Run Deployments & Daily Backups

### Deployment Config
- **Connection Method**: Cloud Run container applications must connect using HTTPS/REST Protocol. Direct PostgreSQL port connections (`5432`) are blocked by GCP firewall policies.
- **Environment Variables**: Service role credentials and SMTP parameters must be injected during deployment via CLI:
  ```bash
  gcloud run deploy meu-amor-app \
    --set-env-vars="NEXT_PUBLIC_SUPABASE_URL=...,SUPABASE_SERVICE_KEY=...,SMTP_USER=..."
  ```

### Data Archival & BigQuery Daily Backups
The database is backed up nightly using a Cloud Run Node.js Job triggered by Google Cloud Scheduler:
1. **Trigger**: Cloud Scheduler fires at 11:00 PM IST calling the Cloud Run Job.
2. **Data Extraction**: The job fetches data from Supabase tables (`visits`, `doctors`, `employees`, etc.) using the Supabase REST API (secured via `SUPABASE_SERVICE_KEY`).
3. **Storage**: The job writes the extracted files as CSV format into a Google Cloud Storage (GCS) bucket (configured with a 15-day retention lifecycle).
4. **Analysis Pipeline**: The job triggers a load task loading the GCS CSVs into Google BigQuery datasets (`meu_amor_backup`) using auto-detected schemas.

---

## 🏁 6. Checklist: Common Mistakes & Regression Prevention

Before merging any code change or deploying, verify:

- [ ] **Zero Sequential Awaits:** Ensure all database queries run inside `Promise.all` inside Next.js Page components.
- [ ] **No Page caching on DB Queries:** Verify that `export const dynamic = 'force-dynamic'` is exported on all pages fetching transactional Supabase data.
- [ ] **Skeleton UI:** Verify that a `loading.tsx` sibling file exists for every directory page inside `src/app/dashboard/` to prevent blank client rendering screens.
- [ ] **Local Sync Actions:** For dual local SQLite and production Supabase setups, perform all state mutations using Next.js **Server Actions** (`actions.ts`) to ensure synchronized writes.
- [ ] **PWA Navigate Exception:** Double-check that `event.request.mode === 'navigate'` is fully bypassed from service worker caching.
- [ ] **Type definitions:** Confirm database types are derived from schema types and defined as `type` instead of `interface`.
- [ ] **RLS Policies:** Confirm both write (`INSERT`) and modification (`UPDATE`) RLS policies are applied for newly created database tables.

6 Clean code rules.
(Start these now):


1 Separation of Concerns (SOC):

☑ Break down a complex program into smaller units.
☑ Each unit should focus on a specific task.

===

2 Document Your Code (DYC):

☑ Write code for your future self and others.
☑ Explain complex code sections with comments and documentation.

===

3 Don't Repeat Yourself (DRY):

☑ Don't waste time writing the same code again.
☑ Instead use functions, modules, and existing libraries.

===

4 Keep It Simple, Stupid (KISS):

☑ Simple is hard, but better.
☑ Readable code > clever code.

===

5 Test Driven Development (TDD):

☑ Write a failing test first.
☑ Write code to make the test pass.
☑ Then clean up the code without changing behaviour.

===

6 You Ain't Gonna Need It (YAGNI):

☑ Build only essential features.
☑ Don't build features you think you might need later.

===

The bottom line:
☑ Leave the codebase cleaner than you found it.

 

Are we following this rules. 

DEVELOPER_SOP.md
  - is this really updated one ? do we need to follow every prompts ? dont modify any code. Just want to know the understanding & fundementals
8:04 PM
