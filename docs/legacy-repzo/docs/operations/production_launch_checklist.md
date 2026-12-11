# 🚀 Production Launch & Pre-Flight Cleanup Checklist

This document details the release notes for the current build deployed to production, along with the step-by-step checklist to clean up your Supabase database and application states before launching to live users.

---

## 📦 Release Notes: Version 1.2.0 (CEO Requirements Release)

The codebase has been successfully merged to the `main` branch and pushed to GitHub, triggering your production build and deployment pipeline! 

### Key Features Deployed:
1. 📊 **Unified Minimal CEO Dashboard**: Removed decorative banners and competition phrases. Replaced with an interactive grid of 6 clean numbers tracking Team Visits, Network Size, Active Reps, Committed Doctors, and Converting Reps.
2. 📱 **Mobile Grid Layout**: Re-engineered the KPI layout to render **exactly 2 boxes per row** on mobile devices, preventing giant vertical blocks and keeping the screen compact.
3. 📉 **Fixed Visit Trends Chart**: Resolved the CSS flex container bug that caused the vertical columns to collapse to flat 4px lines.
4. 🩺 **Committed Doctor View**: Upgraded the `Doctors` list page to accept filter routes (`?filter=committed`) and added a manual **"Committed Only"** status pill in the Filters panel.
5. 💼 **Converting Rep Logs**: Upgraded the `Visits` log page to support `?filter=committed` parameters, isolating exact core product commitments, visit goals, and representatives' performance.

---

## 🧹 Database & Application Cleanup Checklist (Pre-Launch)

Before inviting real medical representatives and area managers onto the platform, execute the following cleanups to ensure a pristine database state.

### 1. Supabase Authentication Cleanup
During testing, multiple test emails and credentials were created. You need to purge these test credentials.
* **Where**: Go to your **Supabase Dashboard** $\rightarrow$ **Authentication** $\rightarrow$ **Users**.
* **Action**: Delete all test accounts (e.g. any emails ending in `@test.com`, `@meuamor.com`, or random temp accounts used for developer switching).
* **Keep**: Keep only the real employees' invited accounts.

### 2. SQL Data Cleanup (Pruning Test/Mock Records)
Execute these SQL statements in your **Supabase SQL Editor** to clean up the operational tables.

> [!WARNING]
> Running these commands will erase test logs. Run them only when you are 100% ready to clear testing data.

```sql
-- 1. Remove all mock representative testing logs (Visits)
-- This clears mock entries so your live charts start from absolute zero.
TRUNCATE TABLE visits CASCADE;

-- 2. Delete test/developer employee profiles
-- Removes mock users (TEST-REP, TEST-MGR, TEST-DM, TEST-CEO) from the team roster.
DELETE FROM employees WHERE employee_id LIKE 'TEST-%';

-- 3. Reset Doctor statuses if altered during testing
-- Ensures all real imported doctors are set back to their default priority and 'active' status.
UPDATE doctors 
SET status = 'active', 
    prescribing_status = NULL,
    follow_up_date = NULL
WHERE status = 'active';
```

### 3. Application Security & Developer Protection
To guarantee no backdoor access remains open:
1. **Deactivate Local Testing Bypasses**: Verify that the developer bypass cards have been fully removed from the Login screen (already completed in [login/page.tsx](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/MeuAmor/meu-amor-app/src/app/login/page.tsx)).
2. **Double-Check Supabase RLS Policies**: Make sure **Row Level Security (RLS)** is active on all operational tables (`doctors`, `employees`, `visits`, `products`). This prevents representatives from inspecting other representatives' logs or querying data outside their hierarchy.

---

## 📈 Post-Launch Monitoring Tips
* **Visits Logs**: Real-time entries logged by reps in the field will immediately populate the **Team Visits** counter and update the **Visit Trends (Last 7 Days)** visual columns.
* **Product Commitments**: The second a rep marks a visit as a successful core product commitment, the **Committed Doctors** (`1 / 150`) and **Converting Reps** counters will update instantly on the CEO and Manager dashboards.
