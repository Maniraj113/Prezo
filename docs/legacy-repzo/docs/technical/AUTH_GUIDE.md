# 🔐 MEU AMOR — Authentication & Sign-In Guide

**Version:** 2.0  
**Date:** May 17, 2026  
**Author:** TetraEdge Development Team

---

## Overview

MEU AMOR uses **two sign-in methods**:

| Method | For Whom | How |
|--------|----------|-----|
| **Google Sign-In** | All real users (production) | Click "Continue with Google" — auto-links to employee record |
| **Dev Mode** | Developer / tester only (localhost) | Type Employee ID for instant session — no password needed |

---

## For Field Reps & Managers — Step-by-Step Sign In

### First Time Signing In

1. **Open the MEU AMOR app** in your browser or on your phone.
2. You will see the Sign In page.
3. *(Optional but recommended)* Enter your **Employee ID** in the "Employee ID or Email" field. Your ID looks like `MR-001` or `MATNABM2`.
4. Click **"Continue with Google"**.
5. Google will open — sign in with your **company/personal Google account**.
6. You will be automatically redirected to your **Dashboard**.

> [!NOTE]
> Your account is linked automatically on first sign-in. You do NOT need to create a separate account or set a password. Just sign in with Google.

### Subsequent Sign Ins

1. Click **"Continue with Google"**.
2. If you are already signed into Google on this device, you will go straight to the Dashboard.
3. That's it — no Employee ID needed after the first time.

---

## For Admins — Setting Up a New Employee

Before a new employee can log in, an admin must:

### Step 1: Add the employee to the database

```sql
INSERT INTO employees (employee_id, name, email, role, territory, division)
VALUES ('MR-042', 'Ravi Kumar', 'ravi.kumar@gmail.com', 'rep', 'Chennai South', 'Tamil Nadu');
```

**Critical:** The `email` field **must exactly match** the employee's Google account email. This is how the system links their Google login to their employee profile.

### Step 2: Notify the employee

Send them this message:

> "Your MEU AMOR account is ready. Open [app URL] and click Continue with Google to sign in with your Gmail account: **ravi.kumar@gmail.com**"

### Step 3: First login auto-links

When the employee signs in with Google for the first time, the system automatically links their Google account to their employee record. No further admin action needed.

---

## Role-Based Access

After signing in, the app shows different views based on the employee's `role` in the database:

| Role | What They See |
|------|--------------|
| `rep` | Only their own doctors, visits, and planner |
| `manager` | Their team's data + rep selector filters |
| `division_manager` | All reps in their division + manager's logs |
| `admin` / `ceo` | Everything — all divisions, all data, no filters |

---

## For Developers — Dev Mode Sign In (localhost only)

The **Dev Mode** tab is visible only when running on `localhost`. It does not appear in production.

### Using Dev Mode

1. Open `http://localhost:3000/login`
2. Click the **"🧪 Dev Mode"** tab (only visible on localhost).
3. Enter any **Employee ID** (e.g., `TEST-REP`, `TEST-MGR`, `TEST-DM`, `TEST-CEO`).
4. Click **"Sign In as This Employee"**.
5. The app instantly creates a server-side session for that employee — no password, no Google.

### Floating Role Switcher

When logged into the dashboard on localhost, you'll see a **🧪 TEST MODE** panel in the bottom-right corner. This lets you:
- See your current role and name.
- **One-click switch** between any of the 4 test roles without re-logging in.
- Sign out instantly.

### Setting Up Test Employees

Run this SQL in your Supabase dashboard before using Dev Mode:

```sql
-- File: docs/Db Scripts/seed_test_users.sql
-- Adds TEST-REP, TEST-MGR, TEST-DM, TEST-CEO
```

---

## Security Notes

- **Dev Mode is blocked in production** (`NODE_ENV === 'production'`).
- The pilot session cookie (`meu_amor_session_id`) is `httpOnly` and `sameSite=lax`.
- Google OAuth tokens are managed by Supabase Auth — tokens are never stored in client code.
- The `auth_user_id` link in the `employees` table is a one-time write — it cannot be changed once set without admin intervention.

---

## Troubleshooting

| Error | Cause | Fix |
|-------|-------|-----|
| "Your Google account is not registered" | Email in Google account ≠ email in `employees` table | Admin must update `email` field in the DB |
| "No employee found for this ID" | Employee ID doesn't exist in the DB | Admin must add the employee record |
| Redirected back to login after Google | `auth_user_id` link failed (rare) | Sign in again; the system retries on the next attempt |
| Dev Mode tab not visible | You're not on localhost | Only works on `localhost` or `127.0.0.1` |

---

*Document last updated: May 17, 2026*
