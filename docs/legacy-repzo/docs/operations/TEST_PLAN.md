# 🧪 MEU AMOR — End-to-End Test Plan

**Version:** 1.0  
**Date:** May 17, 2026  
**Tester:** Admin (Solo — all roles)  
**Test Environment:** localhost:3000 + Supabase dev project

---

## Setup Before Testing

### 1. Run the test user seed script
In Supabase SQL Editor, run:
```sql
-- docs/Db Scripts/seed_test_users.sql
```

This creates: `TEST-REP`, `TEST-MGR`, `TEST-DM`, `TEST-CEO`

### 2. Start the dev server
```bash
cd meu-amor-app
npm run dev
```

### 3. Open the app
Go to `http://localhost:3000/login` — you should see the "🧪 Dev Mode" tab.

---

## How to Switch Roles During Testing

**Method A (Login page):** Click "🧪 Dev Mode" tab → Enter Employee ID → Sign in.  
**Method B (Dashboard):** Use the floating **"🧪 TEST MODE"** panel in the bottom-right corner.

---

## Test Checklist

Use ✅ / ❌ / ⚠️ to track results.

### 🔐 Section 1 — Authentication

| # | Test Case | Role | Expected | Result |
|---|-----------|------|----------|--------|
| 1.1 | Sign in with Google (production flow) | Any | Redirects to /dashboard with correct name and role shown | |
| 1.2 | Dev Mode login with TEST-REP | rep | Dashboard loads, shows rep view | |
| 1.3 | Dev Mode login with TEST-MGR | manager | Dashboard loads, shows manager view | |
| 1.4 | Dev Mode login with TEST-DM | division_manager | Dashboard loads, shows division manager view | |
| 1.5 | Dev Mode login with TEST-CEO | admin | Dashboard loads, shows full CEO view | |
| 1.6 | Role switcher switches role instantly | dev | Page refreshes with new role, no full sign-out | |
| 1.7 | Sign out | Any | Redirected to /login, session cleared | |
| 1.8 | Invalid Employee ID in Dev Mode | dev | Clear error message shown, no crash | |

---

### 📊 Section 2 — Dashboard (Home)

| # | Test Case | Role | Expected | Result |
|---|-----------|------|----------|--------|
| 2.1 | KPI cards show real data | rep | "Visits Today", "Doctors Managed" show non-zero numbers | |
| 2.2 | KPI cards show team-wide data | manager | Visit counts reflect full team | |
| 2.3 | Executive KPI panel visible | admin | Additional revenue/territory cards visible | |
| 2.4 | Executive KPI panel hidden | rep | No executive KPI cards shown | |
| 2.5 | Today's agenda shows planned doctors | rep | Doctors planned for today appear | |
| 2.6 | Quick Log Visit button opens modal | rep | LogVisitModal opens | |

---

### 🩺 Section 3 — Doctor List

| # | Test Case | Role | Expected | Result |
|---|-----------|------|----------|--------|
| 3.1 | Rep sees only their assigned doctors | rep | No doctors from other reps visible | |
| 3.2 | Manager sees all team's doctors | manager | Doctors from all direct reps visible | |
| 3.3 | CEO sees all doctors | admin | All doctors in system visible | |
| 3.4 | Rep filter dropdown visible for managers | manager | "Filter by Rep" dropdown appears at top | |
| 3.5 | Rep filter shows only direct reports | manager | Dropdown only shows reps under this manager | |
| 3.6 | Selecting a rep filters the doctor list | manager | Doctor list filters to only that rep's doctors | |
| 3.7 | Selecting "All" shows full team | manager | All team doctors visible | |
| 3.8 | Doctor profile opens on click | Any | Doctor 360 modal opens with correct data | |
| 3.9 | Search bar filters by doctor name | Any | Search results are accurate | |

---

### 📝 Section 4 — Log Visit Modal

| # | Test Case | Role | Expected | Result |
|---|-----------|------|----------|--------|
| 4.1 | Submit without Visit Date | rep | Error: "Visit date is required" | |
| 4.2 | Submit without selecting Interaction Vibe | rep | Error: "Interaction vibe is required" | |
| 4.3 | Submit without selecting a product | rep | Error: "At least one product is required" | |
| 4.4 | Submit without Next Visit Goal | rep | Error: "Next visit goal is required" | |
| 4.5 | Submit with all fields filled | rep | Visit saved, modal closes, success toast | |
| 4.6 | Toggle "Doctor Committed" button | rep | Button turns gold, state saves correctly | |
| 4.7 | Committed visits show gold badge in history | rep | Gold "Committed" badge visible in Activity History | |
| 4.8 | Manager-logged visit NOT visible to rep | rep | Rep's activity history shows only rep-logged visits | |
| 4.9 | Manager-logged visit visible to manager | manager | Manager can see all visit logs including their own | |

---

### 📅 Section 5 — Daily Planner

| # | Test Case | Role | Expected | Result |
|---|-----------|------|----------|--------|
| 5.1 | Rep sees own tomorrow plan | rep | Only rep's planned doctors shown | |
| 5.2 | Rep can add doctors to plan | rep | Doctor added, plan updated | |
| 5.3 | Rep can remove doctors from plan | rep | Doctor removed, plan updated | |
| 5.4 | Manager sees Rep selector dropdown | manager | "Select a Rep" dropdown visible | |
| 5.5 | Manager selects rep — sees their plan | manager | Rep's planned doctors shown, read-only | |
| 5.6 | Manager cannot modify rep's plan | manager | No add/remove buttons visible in read-only view | |
| 5.7 | CEO sees all reps in dropdown | admin | All reps in the organization visible | |

---

### 📜 Section 6 — Activity History

| # | Test Case | Role | Expected | Result |
|---|-----------|------|----------|--------|
| 6.1 | Rep sees only own visits | rep | No visits from other reps visible | |
| 6.2 | Manager sees full team's visits | manager | All team visits visible | |
| 6.3 | Rep filter filters visit history | manager | Visit history filters to selected rep | |
| 6.4 | Search by doctor name works | Any | Results filtered correctly | |
| 6.5 | Committed visits show gold badge | Any | Visits with committed=true have gold badge | |

---

### 💊 Section 7 — Products

| # | Test Case | Role | Expected | Result |
|---|-----------|------|----------|--------|
| 7.1 | Product list loads with 51 core products | Any | Products displayed by category | |
| 7.2 | Product search returns correct results | Any | Search is accurate | |

---

### 📱 Section 8 — PWA & Mobile

| # | Test Case | Device | Expected | Result |
|---|-----------|--------|----------|--------|
| 8.1 | App installable on Android | Android Chrome | "Add to Home Screen" prompt appears | |
| 8.2 | App runs in standalone mode | Android | No browser chrome (address bar) after install | |
| 8.3 | App installable on iOS | iPhone Safari | "Add to Home Screen" works | |
| 8.4 | No Service Worker errors in console | Any | Console clean — no fetch errors | |
| 8.5 | Logo displays correctly (no aspect ratio warning) | Any | No "width or height modified" warning | |

---

### 🔒 Section 9 — Role Access Control

| # | Test Case | Role | Expected | Result |
|---|-----------|------|----------|--------|
| 9.1 | Rep cannot see Manager KPI panel | rep | Executive KPI section hidden | |
| 9.2 | Rep cannot access rep filter dropdown | rep | No filter dropdown shown | |
| 9.3 | Manager cannot see another division's data | manager | Data limited to their division | |
| 9.4 | Admin/CEO sees absolutely all data | admin | No filters, all records visible | |

---

## After Testing — Reverting for Production

1. Use the floating role switcher → **Sign Out** to clear dev session.
2. Delete test employee records:
```sql
DELETE FROM employees WHERE employee_id LIKE 'TEST-%';
```
3. Push the final branch to GitHub.
4. Merge `feature/ceo-requirements` → `main` for production deployment.

---

## Test Report Summary Template

```
Date: _______________
Tester: _______________

Section 1 — Auth:       __ / 8 passed
Section 2 — Dashboard:  __ / 6 passed
Section 3 — Doctors:    __ / 9 passed
Section 4 — Log Visit:  __ / 9 passed
Section 5 — Planner:    __ / 7 passed
Section 6 — Activity:   __ / 5 passed
Section 7 — Products:   __ / 2 passed
Section 8 — PWA:        __ / 5 passed
Section 9 — Access:     __ / 4 passed

TOTAL: __ / 55 passed
BLOCKERS: 
NOTES:
```

---

*Document version 1.0 — May 17, 2026*
