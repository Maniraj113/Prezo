# 🏛️ MeuAmor Clean Architecture & System Flows

This document is the definitive guide to the software architecture, boundaries, and system flows of the **MeuAmor Field Intelligence System (FIS)**. 

To prevent regressions, accidental file modifications, or architectural degradation as the codebase scales, all developers must strictly adhere to the boundaries and rules defined herein.

---

## 🗺️ High-Level Clean Architecture Blueprint

MeuAmor is structured around **Clean Architecture** principles, enforcing a strict unidirectional dependency rule: **inner layers (domain & services) must never depend on outer layers (UI/Next.js pages).**

```mermaid
graph TD
    %% Styling
    classDef domain fill:#f9f,stroke:#333,stroke-width:2px;
    classDef infra fill:#bbf,stroke:#333,stroke-width:2px;
    classDef application fill:#fdf,stroke:#333,stroke-width:2px;
    classDef presentation fill:#ffb,stroke:#333,stroke-width:2px;

    %% Elements
    subgraph Layer 1: Domain & Types [Enterprise Domain Layer]
        Types[types/database.ts & derived public models]:::domain
    end

    subgraph Layer 2: Core Infrastructure [Infrastructure Layer]
        SupaFactory[lib/supabase/ Server & Client Factories]:::infra
        AuthGuard[lib/auth-server.ts Session Verification]:::infra
        Utils[lib/utils.ts Formatting & Helpers]:::infra
    end

    subgraph Layer 3: Application Services [Application / Use Cases]
        ProdService[services/productService.ts]:::application
        %% Future services will go here
        CRMService[services/ CRM Services]:::application
    end

    subgraph Layer 4: Presentation [User Interface Layer]
        AppRouter[app/ Next.js Pages & Layouts]:::presentation
        UIComponents[components/ui/ Reusable Atoms]:::presentation
        DashboardWidgets[components/dashboard/ Aggregators]:::presentation
    end

    %% Dependencies
    AppRouter --> DashboardWidgets
    DashboardWidgets --> UIComponents
    AppRouter --> ProdService
    ProdService --> SupaFactory
    ProdService --> Types
    AuthGuard --> SupaFactory
    AppRouter --> AuthGuard
```

### Architectural Boundaries & Rules

| Layer | Responsibility | Scale/Safety Protection |
| :--- | :--- | :--- |
| **Presentation (`app/`, `components/`)** | Captures user inputs, presents premium interface, handles dynamic UI states, and delegates actions. | **Constraint**: Must never contain direct raw SQL or highly complex data transformation logic. Must delegate data fetching/mutations to services/server actions. |
| **Application Services (`services/`)** | Encapsulates specific domain use cases (e.g. fetching active products, registering visits). | **Constraint**: All DB logic resides here. If a database table structure changes, the UI layers remain unchanged; only this service file is updated. |
| **Infrastructure (`lib/`)** | Configures external frameworks (Supabase SSR client, session authentication, raw config). | **Constraint**: Direct wrappers. Prevents external third-party library API changes from leaking directly into the application service layer. |
| **Domain & Types (`types/`)** | Single source of truth for raw tables, schemas, relationships, and business model derivations. | **Constraint**: Fully derived from Supabase schema using automatic CLI type generators. Keeps TypeScript strict and 100% compile-safe. |

---

## 🔄 Core Architectural Flows & Mermaid Diagrams

### 1. Identity & Google OAuth Flow (Authentication)
MeuAmor strictly employs a single-sign-on (SSO) Google OAuth mechanism restricted to corporate email domains. This flow shows how a user logs in and gets mapped to an internal employee profile.

```mermaid
sequenceDiagram
    autonumber
    actor Rep as Sales Representative
    participant Front as Next.js PWA Client
    participant SupaAuth as Supabase Auth (OAuth)
    participant DB as Supabase PostgreSQL
    participant AuthServer as Next.js Server (lib/auth-server.ts)

    Rep->>Front: Clicks "Sign in with Google"
    Front->>SupaAuth: Redirects to Google SSO
    SupaAuth->>Rep: Prompts for Google credentials
    Rep->>SupaAuth: Approves & signs in
    SupaAuth-->>Front: Redirects to auth callback page
    Front->>AuthServer: Exchange code for session token
    
    rect rgb(240, 248, 255)
        Note over AuthServer,DB: Post-Login Hook / Auto-Mapping
        AuthServer->>DB: Query `employees` table by user's Google Email
        alt Employee Profile Exists
            DB-->>AuthServer: Returns Employee Profile (Role, Direct Team)
        else Employee Profile Does Not Exist (First Time Claim)
            AuthServer->>DB: Auto-provision new Employee row (Role: Rep, Status: Pending)
            DB-->>AuthServer: Returns Provisioned Profile
        end
    end

    AuthServer-->>Front: Set Session Cookies & Redirect to /dashboard
    Front->>Rep: Render Mobile-Optimized Dashboard Shell
```

---

### 2. High-Performance Parallel Data Loading Flow
To ensure instant mobile rendering, the application forbids synchronous DB waterfalls. All dashboard requests MUST fetch in parallel using `Promise.all` and resolve roles/relationships in-memory.

```mermaid
sequenceDiagram
    autonumber
    actor User as Rep or Manager
    participant Page as Next.js Server Page (force-dynamic)
    participant Lib as Auth Helper (requireSession)
    participant DB as Supabase PostgreSQL

    User->>Page: Requests Dashboard Page (e.g., /dashboard/doctors)
    Page->>Lib: await requireSession() (Validates cookie session)
    Lib-->>Page: Returns Authenticated Employee Profile & Role
    
    Note over Page,DB: ZERO WATERFALL LAW: Concurrent parallel queries executed
    rect rgb(230, 255, 230)
        Page->>DB: Start Promise.all([ Fetch All Employees, Fetch All Doctors, Fetch All Visits ])
        activate DB
        DB-->>Page: Return Employees dataset (~20 rows)
        DB-->>Page: Return Doctors dataset
        DB-->>Page: Return Visits dataset
        deactivate DB
    end

    rect rgb(255, 240, 240)
        Note over Page: In-Memory Scoping & Hierarchy Engine
        alt Role is Rep
            Page->>Page: Filter Doctors assigned to current user's ID
        alt Role is Manager
            Page->>Page: Filter Team reps first, then filter Doctors assigned to team
        alt Role is CEO
            Page->>Page: Allow full read-through of all datasets
        end
    end

    Page-->>User: Render fully computed React page to screen (under 300ms)
```

---

### 3. CRM & Ergonomic Visit Logging Flow
The heartbeat of the representative's fieldwork is the quick visit logging system. The "Visit-Log-Followup" cycle is completely decoupled from page state.

```mermaid
sequenceDiagram
    autonumber
    actor Rep as Sales Representative
    participant UI as Doctor Profile (CRM View)
    participant Action as QuickVisitAction Component (Modal)
    participant ActionServer as Server Action (logVisitAction)
    participant DB as Supabase PostgreSQL

    Rep->>UI: Selects Doctor Profile from CRM List
    UI->>Rep: Renders customized Doctor Profile Hub with bottom ergonomics
    Rep->>UI: Taps "+ Log Visit" button
    UI->>Action: Opens modal overlays (<10 seconds interaction model)
    Rep->>Action: Inputs reaction (Excellent/Average), tags focus products, sets follow-up promise
    Rep->>Action: Taps "Submit Visit Log"
    
    Action->>ActionServer: Call Server Action with visit payload
    activate ActionServer
    ActionServer->>DB: INSERT into `visits` (doctor_id, rep_id, reaction, products_pushed, promise)
    DB-->>ActionServer: Success confirmation
    
    rect rgb(255, 255, 224)
        Note over ActionServer,DB: Side Effects Execution
        ActionServer->>DB: UPDATE `doctors` set last_visit_date = NOW(), priority = computedPriority
    end
    
    ActionServer-->>Action: Success callback
    deactivate ActionServer
    Action-->>UI: Close modal, refresh data context in-place
    UI-->>Rep: Toast Notification: "Visit recorded successfully!"
```

---

### 4. Background Data Archival & BigQuery Pipeline
For data safety and advanced analysis,MeuAmor utilizes a specialized daily export pipeline designed around Cloud Run restrictions. Direct DB ports are blocked, so the process routes securely through Supabase's HTTPS REST API.

```mermaid
graph LR
    %% Styling
    classDef scheduler fill:#ffe3e3,stroke:#333,stroke-width:2px;
    classDef compute fill:#e1f5fe,stroke:#333,stroke-width:2px;
    classDef storage fill:#efebe9,stroke:#333,stroke-width:2px;

    %% Nodes
    Scheduler[Google Cloud Scheduler<br/>11:00 PM IST Nightly]:::scheduler
    CRJob[Cloud Run Backup Job<br/>Node.js Container]:::compute
    SupaREST[Supabase Secure REST API<br/>HTTPS Protocol]:::compute
    GCS[Google Cloud Storage<br/>15-day CSV Backups Bucket]:::storage
    BQ[Google BigQuery<br/>meu_amor_backup Dataset]:::storage

    %% Relationships
    Scheduler -- 1. Trigger REST call --> CRJob
    CRJob -- 2. Authenticated GET (Service Key) --> SupaREST
    SupaREST -- 3. Streams Data (CSV Format) --> CRJob
    CRJob -- 4. Writes raw datasets --> GCS
    CRJob -- 5. Triggers load job with auto-schema --> BQ
```

---

## 🛡️ Coding Boundaries: Rules to Prevent Regressions

To make sure developers **do not remove, delete, or update the codebase unknowingly**, follow these golden laws:

### 1. The File Isolation Protocol
* **Strict Component Separation**: Keep CSS files (`index.css`) cleanly separated from React component TSX. Do not place layout-breaking global CSS styles inside individual page files.
* **The `types/` Sanctuary**: Do not modify generated database structures in `src/types/database.ts` manually. If you introduce database migrations, generate type overrides using the Supabase CLI generator to maintain absolute safety.
* **Use derived types**: Rely on derivation helper formats:
  ```typescript
  import { Database } from '@/types/database';
  export type EmployeeRow = Database['public']['Tables']['employees']['Row'];
  ```

### 2. Zero-Regression Query Architecture
* **NO Raw Awaits**: Never place an `await supabase.from(...)` directly inside a nested `if-else` block or below another query within server components. Waterfalls degrade user performance, and sequential additions will build slow loops.
* **Component Dryness (DRY)**: Reusable API interactions belong inside the unified `src/services/` folder. This is a decoupled adapter boundary. UI views only call functions like `getActiveProducts()`.

---

## 📈 Guide: Safely Adding a New Table or Feature Flow

When scale demands a new module (e.g., *Distributor Orders* or *Expenses*):

1. **Step 1: Database Migration**: 
   * Apply database changes to Supabase via SQL migration.
   * Verify all RLS (Row Level Security) policies are explicitly defined.
2. **Step 2: Generate Type Defs**:
   * Run the CLI TypeScript type generator script to auto-generate types in `src/types/database.ts`.
3. **Step 3: Build the Service Adapter Layer**:
   * Create `src/services/orderService.ts`. Write encapsulation routines. Keep it separate from components.
4. **Step 4: Build Server Actions / Components**:
   * Reference the service layer. Ensure any parent dashboards fetching your data wrap queries inside the main `Promise.all()` to maintain page responsiveness.
