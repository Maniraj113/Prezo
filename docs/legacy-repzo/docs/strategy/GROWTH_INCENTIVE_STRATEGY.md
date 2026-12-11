# 📈 MeuAmor Field Intelligence & Growth Transformation Plan
**Data-Driven Audit, Process Engineering, and Joint Rep-Manager Incentive Architecture**

---

## 🔍 Part 1: Hard Data Audit & Root Cause Findings

We executed direct SQL audits on the active database (`meu-amor-local.db`) across all 915 doctors, 3,388 visits, and 1,000+ sales transactions.

### 1. Doctor Relationship Profile Hygiene
* **Total Doctors in Master:** **915 doctors**
* **Missing Date of Birth (DOB):** **698 doctors (76.3% missing)**
* **Missing Wedding Anniversary:** **811 doctors (88.6% missing)**
* **Impact:** Reps lack relationship-building triggers (e.g. personalized birthday cakes, WhatsApp greetings, anniversary gifts) that build emotional loyalty with Tier-A prescribers.

---

### 2. The Conversion-to-Revenue Leak (211 Committed Doctors)
While **211 doctors** are marked as committed or converted in the system:

```mermaid
pie title Committed Doctors Revenue Distribution (211 Doctors)
    "Zero Sales (₹0)" : 59
    "Micro Rx (< ₹1,000)" : 20
    "Low Rx (₹1,000 - ₹2,000)" : 54
    "Medium Rx (₹2,000 - ₹5,000)" : 54
    "Core Prescribers (> ₹5,000)" : 24
```

* **59 Committed Doctors have generated EXACTLY ₹0 in Sales (28.0% Failure-to-Prescribe Rate).**
* **Only 24 Doctors (11.4%) generate > ₹5,000** in sales volume.
* **74 Doctors (35.1%) generate < ₹2,000**, meaning commitments are merely token verbal promises that fizzle out without chemist follow-up.

---

### 3. Wasted Field Effort (High Visits, Zero Sales)
Reps are repeatedly burning time and travel expenses visiting doctors who yield zero revenue:

| Doctor Name | City / Territory | Division | Assigned Rep | Total Visits Logged | Total Sales (₹) | Problem Analysis |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **GOBINATH** | MADURAI | Pace | VISHNU | **10 visits** | **₹0** | Complete blockage / competitor tie-up |
| **DR. MANGANARAVINDRAN**| TIRUNELVELI | Inspira | M.ESAKKI MUTHU | **10 visits** | **₹0** | Repeated calls without objection solve |
| **VENGADASUBIRAMANIYAN** | MADURAI | Pace | VISHNU | **9 visits** | **₹0** | No chemist availability check |
| **JOTHI** | ANNA NAGAR | Inspira | ASHOK KUMAR | **9 visits** | **₹0** | Needs joint Area Manager intervention |
| **MOHAN RAM** | VADAPALANI | Inspira | G.SELVAKUMAR | **9 visits** | **₹0** | 9 visits logged, 0 conversion |
| **DR.SIVA SUBRAMANIAN** | ERODE | Pace | SUMAN | **9 visits** | **₹0** | Unaddressed molecule preference |
| **SATHYA** | MADURAI | Pace | VISHNU | **9 visits** | **₹0** | Rep visited 9 times without progress |

---

### 4. Rep Performance Contrast (Activity vs Commercial Yield)
Data shows that raw visit volume does **not** correlate with commercial revenue:

* **Top Commercial Performers:**
  * **G.SAJI (Nagercoil - Inspira):** 88 visits $\rightarrow$ **₹53,737 sales** (**₹610.60 per visit**).
  * **ASHOK KUMAR (Anna Nagar - Inspira):** 105 visits $\rightarrow$ **₹51,620 sales** (**₹491.60 per visit**).
  * **MABIN (Tirunelveli - Pace):** 99 visits $\rightarrow$ **₹47,989 sales** (**₹484.70 per visit**).
* **High Activity, Zero/Low Conversion Lag:**
  * **R.SARAVANAN (Mylapore - Inspira):** 91 visits $\rightarrow$ Only **1 committed doctor (4% conversion)** $\rightarrow$ **₹10,248 sales**.
  * **PARTHIBAN (T.Nagar - Pace):** 79 visits $\rightarrow$ Only **2 committed doctors (8% conversion)** $\rightarrow$ **₹3,408 sales** (**₹43.10 per visit**).
  * **AKASH (Adayar - Pace):** 59 visits $\rightarrow$ **₹1,511 total sales** (**₹25.60 per visit**).
  * **R PREM KUMAR (Cudalore - Inspira):** 27 visits $\rightarrow$ **0 commitments, ₹0 sales**.

---

### 5. Day-of-Week Drop-off Pattern
Field activity shows severe weekly slump and front-loading issues:
* **Monday Slump:** Only **7.0% of visits (237 visits)** happen on Mondays (lost day due to uncoordinated planning).
* **Mid-Week Surge:** Tuesday (25.9%), Thursday (22.6%), Friday (23.0%).
* **Saturday Drop:** 1.5% of activity.
* **Missed / Incomplete Plans:** Out of scheduled plans, over **131 plans** sat in unresolved pending status.

---

## 🏗️ Part 2: The New Role-Based Process & System Architecture

```mermaid
graph TD
    subgraph Rep Level
        R1[Step 1: Monday Route Lock & Relationship Profile Update] --> R2[Step 2: Objection Reason Tagging on Every Resistant Call]
        R2 --> R3[Step 3: 48-Hour Chemist Stock Verification on Every Commitment]
    end
    
    subgraph Area Manager Level
        M1[Step 4: Auto-Flag Doctors with 3+ Visits & 0 Sales] --> M2[Step 5: Mandatory Joint Accompanied Coaching Visit]
        M2 --> M3[Step 6: Chemist Availability & Stockist Clearing]
    end
    
    subgraph CEO & Executive Level
        C1[Step 7: Revenue per Visit SPV League Table] --> C2[Step 8: Stalled Doctor Pruning Approval]
        C2 --> C3[Step 9: Joint Rep-Manager Incentive Payout Release]
    end
```

### 1. For Field Reps: The "Zero-Downtime Monday & Chemist Link" Process
1. **Monday Route Kickoff:** Reps lock 5-day doctor visit schedule by 09:00 AM Monday.
2. **Profile Completion Drive:** Reps must capture missing DOB & Anniversary for their top 20 Tier-A doctors within 30 days to unlock travel allowances.
3. **Commitment Follow-Through Rule:** When marking a doctor as "Committed", the rep is required within 48 hours to log the **Target Chemist/Pharmacy Name** where the doctor sends prescriptions.

### 2. For Area Managers: The "3-Strike Joint Visit" Protocol
1. **Automated Red-Flagging:** Any doctor receiving **3 visits without a commitment or prescription** is placed in the AM Coaching Queue.
2. **Accompanied Co-Visiting:** Area Managers must conduct a joint visit within 10 days for these red-flagged doctors rather than letting the rep repeat the same unsuccessful pitch.
3. **Weekly Monday Morning Huddle (08:30 AM):** 15-minute review covering: (a) Committed doctors with ₹0 sales, (b) Stalled accounts.

### 3. For CEO & Division Managers: Real-Time Commercial Governance
1. **Territory Yield Matrix:** Track Revenue-per-Visit (SPV) across territories to identify underperforming zones.
2. **Doctor Roster Pruning:** Automatically deactivate or reassign doctors with $>5$ visits and ₹0 sales after a manager joint visit has failed.

---

## 🎁 Part 3: Joint Rep-Manager Incentive Plan (Win-Together Model)

To eliminate the end-of-month panic and align Reps with their Area Managers, we introduce a **Shared-Goal Incentive Architecture**:

```mermaid
flowchart TD
    subgraph Monthly Dual Target Matrix
        A[Rep Volume Target: ₹1,50,000] & B[Territory Conversion Target: 8 Converted Prescribers]
    end
    
    A & B --> C{Qualifier Check}
    C -->|Both Rep & Manager Qualify| D[100% Full Payout + Shared Multiplier 1.25x]
    C -->|Sales Met, but Conversion Failed| E[70% Payout - No Manager Bonus]
    C -->|Conversion Met, but Sales < 80%| E
```

### 1. The "Prescriber Activation" Joint Pool
* **The Problem:** Reps book verbal commitments to hit KPI quotas, but never visit the chemist to ensure prescriptions are honored.
* **The Solution:** 
  * A doctor is only considered **"Activated"** once they cross **₹3,000 in logged chemist sales**.
  * **Bonus:** ₹1,000 paid to the Rep + ₹500 added to the Area Manager pool for every newly activated doctor (> ₹3,000/mo).

### 2. The "No-Doctor-Left-Behind" Milestone Bonus
* If an Area Manager helps a rep convert a stalled doctor (previously $\ge 3$ visits, ₹0 sales) via a joint visit, **both receive an immediate ₹1,500 Co-Conversion Spot Bonus**.

### 3. Monthly Team Tier Multiplier

| Achievement Level | Rep Commission | Area Manager Override | Payout Requirement |
| :--- | :--- | :--- | :--- |
| **Tier 1 (Base Target: 100%)** | 3.0% of Net Sales | 1.0% Territory Override | $\ge 80\%$ Plan Adherence & $\ge 4$ New Active Prescribers |
| **Tier 2 (High Growth: 120%)** | 4.5% of Net Sales | 1.5% Territory Override | $\ge 85\%$ Plan Adherence & $\ge 6$ New Active Prescribers |
| **Tier 3 (Superstar: 140%+)** | 6.0% of Net Sales | 2.0% Territory Override | Top performing territory in Division |

---

## 📊 Part 4: Required Weekly & Monthly Reports

### 🗓️ Weekly Operational Digest (Delivered Every Friday at 06:00 PM)
1. **Committed vs Non-Prescribing Alert:** Names of doctors committed in the last 14 days with ₹0 sales.
2. **Monday Slump Metric:** Team-by-team comparison of Monday visit coverage.
3. **Top 5 Blocked Accounts:** Doctors visited $\ge 3$ times this month with no reaction upgrade.

### 📅 Monthly Executive Review (Delivered on the 1st of Every Month)
1. **Sales per Visit (SPV) Leaderboard:** Ranking of all 30 reps and 8 managers by revenue efficiency.
2. **Doctor Demographic Health Score:** % of doctors with complete profile (DOB, Anniversary, Chemist tie-up).
3. **Roster Pruning Candidates:** List of accounts recommended for deactivation to open territory bandwidth for new doctor acquisition.
