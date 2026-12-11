# 📊 Daily Visit Planning, Tracking & Executive Intelligence Guide
**MeuAmor Field Intelligence System (FIS)**  
*Location:* `mcp-server/DAILY_VISIT_PLANNING_AND_TRACKING.md`

---

## 📌 Executive Summary & Architectural Evaluation

You are **100% correct to question the current approach**. 

There is a key difference between how the system **currently stores planned dates** vs. how a **true Daily Tour Plan (DTP) & Visit Compliance System** should work:

* **Current Implementation (Denormalized `doctors.follow_up_date`):** Fast for setting single future follow-ups, but **overwrites the planned date** once a visit is logged. Historical "what was planned on Date X" is lost.
* **Recommended Production Solution (Dedicated `daily_plans` Ledger):** Preserves a permanent, un-overwritten record of every daily plan, allowing Reps, Managers, and the CEO to audit planned vs. visited performance for any date in history.

---

## ⚠️ 1. The Limitation of the Current Implementation

### How it currently works:
1. When a Rep plans a doctor for today (e.g., `2026-07-29`), the app sets `doctors.follow_up_date = '2026-07-29'`.
2. When the Rep visits Dr. Smith today and logs a visit, they enter their *next* follow-up date (e.g., `2026-08-15`).
3. The system updates `doctors.follow_up_date = '2026-08-15'`.

### ❌ Why this causes confusion:
- **Data Overwriting:** Once `follow_up_date` changes to Aug 15, the database **loses the proof** that Dr. Smith was originally planned for July 29.
- **No Historical Audit:** You cannot answer: *"Show me what Rep John planned on July 10th and whether he visited those exact doctors on July 10th."*
- **Fuzzy Matching in MCP Server:** The current `get_planned_vs_actual` tool in `mcp-server/index.js` has to use a $\pm 3$-day window approximation because historical planned dates are overwritten.

---

## 🏆 2. The Ideal & Recommended Solution (`daily_plans` Table)

To give Reps, Managers, and the CEO **100% exact tracking** of planned vs. visited doctors, we introduce a dedicated **`daily_plans`** table.

### A. Database Schema (`daily_plans`)
```sql
CREATE TABLE daily_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rep_id UUID REFERENCES employees(id) ON DELETE CASCADE,
  doctor_id UUID REFERENCES doctors(id) ON DELETE CASCADE,
  plan_date DATE NOT NULL,                         -- e.g. '2026-07-29'
  planned_by_role TEXT NOT NULL DEFAULT 'rep',     -- 'rep' or 'manager'
  status TEXT NOT NULL DEFAULT 'pending',          -- 'pending', 'completed', 'missed', 'cancelled'
  visited_at TIMESTAMP WITH TIME ZONE,            -- timestamp when visit occurred
  visit_id UUID REFERENCES visits(id),             -- link to logged visit record
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(rep_id, doctor_id, plan_date)            -- prevents duplicate planning on same date
);
```

### B. End-to-End Workflow

```mermaid
sequenceDiagram
    autonumber
    actor Rep as Representative / Manager
    participant App as Web App (Planner)
    participant DB as Supabase DB (daily_plans)
    participant Visit as visits Table

    Rep->>App: Selects 10 doctors for July 29
    App->>DB: Inserts 10 rows into daily_plans (plan_date='2026-07-29', status='pending')
    
    Rep->>App: Arrives at Clinic & clicks "Log Visit" for Dr. Smith
    App->>Visit: Inserts new row into visits table
    App->>DB: Updates daily_plans row for Dr. Smith (status='completed', visited_at=now(), visit_id=...)
    App->>DB: Updates doctors.follow_up_date = Next follow up date (e.g. Aug 15)

    Note over DB: At midnight (11:59 PM), unvisited rows automatically marked status='missed'
```

---

## 👥 3. How Clear Tracking Helps Rep, Manager & CEO

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           DAILY PLAN DASHBOARD                           │
├─────────────────────────────────────────────────────────────────────────┤
│ Rep: John Doe (Chennai) | Date: 2026-07-29                             │
│ Target: 10 Visits | Planned: 10 | Completed: 7 (70%) | Missed: 3        │
├─────────────────────────────────────────────────────────────────────────┤
│ Doctor Name     | Priority | Planned Date | Visit Status | Logged Time  │
├─────────────────┼──────────┼──────────────┼──────────────┼──────────────┤
│ Dr. A. Kumar    | Tier A   | 2026-07-29   | ✅ COMPLETED | 10:15 AM     │
│ Dr. S. Ramesh   | Tier A   | 2026-07-29   | ✅ COMPLETED | 11:30 AM     │
│ Dr. M. Priya    | Tier B   | 2026-07-29   | ⏳ PENDING   | --           │
│ Dr. R. Vignesh  | Tier C   | 2026-07-29   | ❌ MISSED    | --           │
└─────────────────────────────────────────────────────────────────────────┘
```

### 1. For Representatives (Reps):
- **Real-Time Awareness:** Rep opens `/dashboard/planner` or `/dashboard` and immediately sees:
  - *"I planned 10 doctors today."*
  - *"7 Completed (Green Check) | 3 Remaining (Yellow Alert)"*
- **Zero Confusion:** Rep knows exactly who is left to visit before ending the field day.

### 2. For Area & Division Managers:
- **Live Team Route Oversight:** Manager opens `/dashboard/planner`, selects a Rep, and sees their live daily checklist.
- **End-of-Day Review:** Manager can check any past date: *"On Monday, Rep Ramesh planned 12 doctors but only visited 5. Why were 7 missed?"*
- **Pre-Plan Capability:** Managers can assign/plan doctors for reps for upcoming dates without overwriting doctor master data.

### 3. For CEO & Executive Leadership (MCP Assistant):
- **100% Accurate Metrics:** CEO asks: *"What was our company-wide visit completion rate yesterday?"*
- **Instant Query:** The MCP server runs an exact query:
  $$\text{Compliance Rate} = \left( \frac{\text{Count of daily\_plans with status = 'completed'}}{\text{Count of total daily\_plans for date range}} \right) \times 100\%$$
- **Rep Leaderboard:** Lists top reps who complete $\ge 90\%$ of their planned visits vs reps frequently missing planned visits.

---

## 🛠️ 4. Summary: Current State vs. Recommended Upgrade

| Feature | Current Implementation (`doctors.follow_up_date`) | Recommended Solution (`daily_plans` Table) |
| :--- | :--- | :--- |
| **Storage Structure** | Single date field on `doctors` table | Dedicated transaction log table `daily_plans` |
| **History Retention** | ❌ Lost upon logging new visit | ✅ 100% Permanent historical record |
| **Daily Progress Check** | Approximate (derived from recent visits) | ✅ Exact (Pending vs Completed vs Missed) |
| **Manager Planning** | Updates `doctors.follow_up_date` directly | ✅ Schedules structured daily rosters for reps |
| **CEO Analytics** | Fuzzy matching ($\pm 3$ days window) | ✅ 100% exact compliance % for any date range |

---

## 📁 File Reference

- **Documentation File:** [`mcp-server/DAILY_VISIT_PLANNING_AND_TRACKING.md`](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/MeuAmor/meu-amor-app/mcp-server/DAILY_VISIT_PLANNING_AND_TRACKING.md)
- **MCP Server:** [`mcp-server/index.js`](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/MeuAmor/meu-amor-app/mcp-server/index.js)
- **CEO Assistant UI:** [`mcp-server/ceo_ai_assistant.html`](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/MeuAmor/meu-amor-app/mcp-server/ceo_ai_assistant.html)
