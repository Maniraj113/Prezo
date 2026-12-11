# 📋 CEO Requirements Specification
**Project:** MEU AMOR — Field Intelligence Platform  
**Received from:** CEO  
**Date Logged:** 2026-05-16  
**Logged by:** TetraEdge Development Team  
**Status:** 🟡 In Development  

---

## 🔐 Login System — Current State (No Code Change Required)

> **CEO Note:** No code changes needed for login. This section documents the current behavior for clarity.

### How Login Currently Works

The MEU AMOR login page (`/login`) supports **two authentication methods**:

| Method | Input | How it works |
|--------|-------|--------------|
| Employee ID | e.g. `MR-001` | Looks up the employee record by `employee_id` field in the `employees` table |
| Email | e.g. `name@company.com` | Looks up the employee record by `email` field in the `employees` table |

**Flow:**
1. User enters Employee ID or Email + Password → clicks **Sign In**
2. System finds the matching employee record in the `employees` table
3. A **pilot session cookie** is set server-side (`setPilotSession`) with the `employee.id`
4. User is redirected to `/dashboard`
5. All subsequent pages use `requireSession()` which reads this cookie and fetches the full `profile` (employee record), including their `role`

**Google OAuth** is also available as an alternative login method.

### Role-Based Access After Login

Once logged in, every page checks `profile.role` to determine what data is shown:

| Role | What they see |
|------|--------------|
| `rep` | Only their own doctors and visits |
| `manager` (Area Manager) | Their direct team's data |
| `area_manager` | Same as manager |
| `division_manager` | Two levels of hierarchy |
| `admin` / CEO | Everything — unfiltered |

---

## 📌 Requirement 1: Mandatory Visit Log Fields
**Priority:** High  
**Status:** 🟡 To Be Implemented

### Current State
In the "Log Interaction" modal (`LogVisitModal.tsx`), the following fields exist but are **optional** — a user can submit without filling them:
- Visit Date & Time (pre-filled with current time, but can be cleared)
- Interaction Vibe (Interested / Neutral / Resistant) — defaults to "Neutral"
- Products Discussed — no selection required
- Next Visit Goal — free text, optional

### Requirement
The following fields must be **mandatory** (form should not submit if empty):

| Field | Current State | New State |
|-------|--------------|-----------|
| Visit Date & Time | Pre-filled, not validated | ✅ **Mandatory** — block submit if empty |
| Interaction Vibe | Defaults to Neutral (technically filled) | ✅ **Mandatory** — user must explicitly select |
| Products Discussed | Optional | ✅ **Mandatory** — at least 1 product must be selected |
| Next Visit Goal | Optional textarea | ✅ **Mandatory** — must not be empty |

### Implementation Plan
- Add validation in `handleSubmit()` in `LogVisitModal.tsx`
- Show red error messages below each empty mandatory field
- Disable "Complete Visit" button or show inline errors before submit
- Interaction Vibe: Remove the default `'neutral'` preselection; force explicit selection
- Mark fields with a red asterisk (`*`) in the UI label

---

## 📌 Requirement 2: Doctor Commitment Button ("He Will Use Our Product")
**Priority:** Highest — This is the primary Win Criteria  
**Status:** 🟡 To Be Implemented

### Business Context
This is the **single most important conversion signal** in the entire platform. When a doctor verbally commits to prescribing/using a MEU AMOR product, the rep records this commitment. This unlocks conversion tracking — the ability to see which doctors are transitioning from potential to actual prescribers.

### Requirement
- An optional **"Doctor Committed"** toggle button inside the Log Interaction modal
- The button must look premium and prominent (e.g. gold/amber color, trophy icon)
- It is **optional** — rep can log without clicking it
- When toggled ON, it must record:
  - `committed = true` on the visit record
  - `committed_at` timestamp
  - `committed_product_ids` — which products the commitment is for (link to selected products)
- This data must be **stored in the database** in the `visits` table

### Tracking & Visibility
- In the **Activity History** page (`/dashboard/visits`), committed visits should be visually flagged (e.g., a gold badge)
- In the **Doctor Profile** (360 view), show a "Committed" status if any visit has `committed = true`
- Division Managers and CEO can see aggregate commitment counts in their executive view

### Database Change Required
```sql
ALTER TABLE visits
  ADD COLUMN IF NOT EXISTS committed BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS committed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS committed_product_ids UUID[];
```

---

## 📌 Requirement 3: Daily Planner — Manager Visibility
**Priority:** High  
**Status:** 🟡 To Be Implemented

### Current State
The Daily Planner (`/dashboard/planner`) only shows the **logged-in rep's own doctors** planned for tomorrow. Managers cannot see what their reps plan to visit.

### Requirement
- **Rep View** (unchanged): Rep sees their own planned visits for tomorrow — add/remove doctors from their personal plan
- **Manager View (NEW)**: When a manager logs in and navigates to Planner, they should:
  1. See a **dropdown/filter to select a Rep** from their team
  2. After selecting a rep, see that rep's **tomorrow's planned doctors**
  3. This is **read-only** for the manager — they cannot modify the rep's plan

### Access Rules
| Role | Planner Behavior |
|------|-----------------|
| `rep` | Own plan only — editable |
| `manager` / `area_manager` | Select any direct-report rep → view their plan (read-only) |
| `division_manager` / `admin` | Select any rep in the entire organization → view their plan (read-only) |

### Implementation Plan
- Update `PlannerPage` server component to accept a `repId` query param
- Add a `RepSelectorDropdown` client component visible only to managers
- When a rep is selected, reload planner data filtered by that rep's `assigned_rep_id`
- The `DailyPlanner` component receives an `isReadOnly` prop — hides add/remove buttons

---

## 📌 Requirement 4: Division Manager & CEO — Full Visibility
**Priority:** High  
**Status:** 🟡 Partially Implemented

### Current State
- CEO (`area_manager` role) already sees full data in the Executive Dashboard
- Division Manager (`division_manager`) sees 2-level hierarchy
- However, this access is inconsistent across Planner, Visits, and Doctor list pages

### Requirement
Division Manager and CEO must have **full unfiltered access** to:
- ✅ All visit logs (Activity History)
- ✅ All doctor records (Doctor List)  
- ✅ All planner data (see any rep's plan)
- ✅ All manager interaction logs (including manager-written logs)
- ✅ Executive Dashboard stats

### Access Matrix
| Feature | Rep | Manager | Division Mgr | CEO/Admin |
|---------|-----|---------|--------------|-----------|
| Own visits | ✅ | ✅ | ✅ | ✅ |
| Team visits | ❌ | ✅ (direct) | ✅ (all) | ✅ (all) |
| Doctor list | Own | Team's | All | All |
| Planner | Own | Rep selector | Rep selector | Rep selector |
| Manager logs | ❌ | Own only | ✅ | ✅ |

---

## 📌 Requirement 5: Manager — Select Rep to View Their Doctors & Activity
**Priority:** High  
**Status:** 🟡 To Be Implemented

### Current State
Managers see their team's consolidated visits in Activity History but cannot isolate one specific rep's data easily.

### Requirement
When a manager is logged in, on the **Doctor List page** and **Activity History page**:
- Show a **"Filter by Rep"** dropdown at the top
- Default: show all team data (consolidated)
- When a rep is selected: show only that rep's doctors and visit history
- This filter should persist within the page session

### Implementation Plan
- Add a `RepFilterBar` client component to Doctor List and Visits pages
- Only visible when `profile.role !== 'rep'`
- Fetches direct-report reps from the `employees` table
- Updates the displayed list reactively (client-side filter or URL query param)

---

## 📌 Requirement 6: Role-Based Log Visibility (Manager Logs)
**Priority:** High — Data Privacy / Hierarchy Rule  
**Status:** 🟡 To Be Implemented

### Current State
All visit logs are visible to the rep who created them. There is no concept of "manager logs" vs "rep logs" in the current visits table.

### Requirement
A manager can log a visit to a doctor in their territory. However:

| Log Author | Visible to Rep | Visible to Manager | Visible to Div. Mgr | Visible to CEO |
|-----------|---------------|-------------------|--------------------|----|
| Rep | ✅ Own logs | ✅ | ✅ | ✅ |
| Manager | ❌ Hidden | ✅ Own logs | ✅ | ✅ |

**Rule:** A rep must NOT see visit logs written by their manager or any other manager. Only Division Manager and CEO can see all logs regardless of author.

### Implementation Plan
- Add a `logged_by_role` column to the `visits` table (`rep` or `manager`)
- When querying visits for a `rep`, add filter: `logged_by_role = 'rep' AND rep_id = profile.id`
- When querying for a `manager`, show all visits in their team, regardless of `logged_by_role`
- When a manager logs a visit via the modal, set `logged_by_role = 'manager'`

### Database Change Required
```sql
ALTER TABLE visits
  ADD COLUMN IF NOT EXISTS logged_by_role VARCHAR(20) DEFAULT 'rep';

-- Backfill existing records
UPDATE visits SET logged_by_role = 'rep' WHERE logged_by_role IS NULL;
```

---

## 🛠️ Implementation Sequence

The development will proceed in this order to ensure no functionality breaks:

```
Phase 1 — Database Migrations (No UI impact)
  → Add: visits.committed, committed_at, committed_product_ids
  → Add: visits.logged_by_role
  → Update: TypeScript types (database.ts)

Phase 2 — LogVisitModal Enhancements
  → Add mandatory field validation
  → Add Doctor Commitment toggle button
  → Store committed fields on submit
  → Remove default Interaction Vibe selection (force explicit choice)

Phase 3 — Activity History & Doctor Profile
  → Show "Committed" gold badge on committed visits
  → Update visit queries to respect logged_by_role for reps
  → Display commitment status on Doctor 360

Phase 4 — Daily Planner Manager Mode
  → Rep selector dropdown for managers
  → Read-only view of any rep's tomorrow plan
  → Division Mgr / CEO: see all reps

Phase 5 — Doctor List & Visits — Rep Filter
  → RepFilterBar component for managers
  → Filter Doctor List by selected rep
  → Filter Activity History by selected rep

Phase 6 — Final QA
  → Test each role: rep, manager, division_manager, admin
  → Verify no existing functionality is broken
  → Deploy
```

---

## 📝 Notes & Clarifications

1. **Commitment button is optional** — Rep is not forced to click it; it is a positive indicator when clicked.
2. **Interaction Vibe default removal** — The current "Neutral" pre-selection will be removed so the rep must consciously pick a vibe.
3. **Products mandatory** — Currently the product search is optional. This will now require at least one product to be tagged before submitting.
4. **Manager log privacy** — This is a new concept; existing logs will be backfilled as `logged_by_role = 'rep'` so no data loss.
5. **Planner read-only for managers** — Managers can view but not modify a rep's plan.
6. **No changes to login** — Authentication and session management remain as-is.

---

*Document created: 2026-05-16 | Version: 1.0*  
*Author: TetraEdge Development Team*  
*Approved by: CEO (verbal, 2026-05-16)*
