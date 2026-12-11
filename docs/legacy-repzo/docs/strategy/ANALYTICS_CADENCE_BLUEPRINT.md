# 📊 MeuAmor Enterprise Analytics & Cadence Master Blueprint

This document defines the end-to-end architecture, KPI framework, "Why It Didn't Convert" learning engine, and weekly/monthly operating rhythms based on executive best practices from high-growth tech enterprises.

---

## 🧭 Executive Summary & Core Objective

The objective is to elevate **MeuAmor Field Intelligence System (FIS)** from an operational visit logging tool into a **Revenue & Conversion Intelligence Engine**.

```mermaid
flowchart LR
    A[Field Activity: Visits & Sample Push] --> B[Objection & Sentiment Capture]
    B --> C[Conversion Analytics & Funnel Tracking]
    C --> D[Sales Log Attribution]
    D --> E[Weekly & Monthly Operating Cadence]
    E --> F[Continuous Rep Coaching & Roster Optimization]
```

---

## 📈 1. Sales & Visit Analytics Architecture

### A. Core Metrics & Formulas

| Metric | Formula / Definition | Business Impact |
| :--- | :--- | :--- |
| **Sales per Visit (SPV)** | $\frac{\text{Total Sales Revenue (₹)}}{\text{Total Valid Visits Logged}}$ | Measures rep call quality and commercial effectiveness. |
| **Visit-to-Commitment Rate (VCR)** | $\frac{\text{Doctors Committed}}{\text{Unique Doctors Visited}} \times 100$ | Primary win metric: Are reps convincing doctors? |
| **Commitment-to-Prescription Lag (Days)** | $\text{Date of First Sales Log} - \text{Date of Commitment}$ | Measures conversion velocity and chemist channel friction. |
| **Dormancy / Churn Rate** | $\frac{\text{Previously Active Doctors with 0 Prescriptions in 45 Days}}{\text{Total Active Prescribers}} \times 100$ | Early warning system for lost doctor relationships. |
| **High-Selling SKU Push Ratio** | $\frac{\text{Visits Pushing High-Selling Products}}{\text{Total Visits}} \times 100$ | Aligns field effort with high-margin portfolio strategy. |

---

## 🧠 2. The "Why It Didn't Convert" Learning Engine

To understand why doctors do not convert, we introduce a **Standardized Resistance & Loss Taxonomy**:

```mermaid
graph TD
    Visit[Rep Logs Visit with Neutral or Resistant Reaction] --> Category{Select Primary Blocker}
    Category --> B1[Competitor Loyalty / Exclusive Tie-up]
    Category --> B2[Price / Margin Friction at Chemist]
    Category --> B3[Lack of Clinical Evidence / Study Demand]
    Category --> B4[Pharmacy Stockout / Supply Chain Issue]
    Category --> B5[Wrong Doctor Profile / Patient Mix Mismatch]
    
    B1 --> Action[System Suggests: Competitor Comparison Deck]
    B2 --> Action2[System Alerts: Area Manager Chemist Visit]
    B3 --> Action3[System Triggers: Auto-WhatsApp Clinical Paper]
    B4 --> Action4[System Escalates: Stockist Replenishment Ticket]
    B5 --> Action5[System Flags: Prune or De-prioritize from Roster]
```

### Structured Data Schema Addition
1. **Resistance Category:** `competitor_tieup`, `price_margin`, `clinical_evidence`, `chemist_availability`, `profile_mismatch`, `other`.
2. **Competitor Named:** Free-text / Dropdown of competing molecule or brand.
3. **Follow-Up Action Required:** Joint manager visit, WhatsApp study material, stockist follow-up, or roster de-escalation.

---

## 🔄 3. Systematic Operating Cadence (Weekly & Monthly)

### 🗓️ Weekly Cadence: Operational Execution & Course Correction

```mermaid
sequenceDiagram
    autonumber
    actor Rep as Field Rep
    actor AM as Area Manager
    actor DM as Division Manager / CEO
    
    Note over Rep,DM: MONDAY MORNING (08:30 AM)
    DM->>AM: Weekly Target & Priority SKU Briefing
    AM->>Rep: Route Review & Stalled Doctor Focus List
    
    Note over Rep,AM: MID-WEEK (Wed-Thu)
    Rep->>AM: Flags Resistant High-Priority Doctors
    AM->>Rep: Schedules Joint Accompanied Visit
    
    Note over Rep,DM: FRIDAY EVENING (05:00 PM)
    Rep->>AM: Weekly Activity & Sales Log Close
    AM->>DM: Weekly Conversion & Resistance Digest Submission
```

#### Weekly Review Checklist:
- [ ] **Visit Plan Adherence Rate:** $\ge 85\%$ of scheduled doctors visited.
- [ ] **Tier-A Doctor Coverage:** $100\%$ of assigned Tier-A doctors visited at least once every 14 days.
- [ ] **Weekly Objections Audit:** Top 3 resistance reasons discussed in Friday team sync.
- [ ] **Chemist Availability Escalations:** Stock availability verified for all newly converted doctors.

---

### 📅 Monthly Cadence: Strategic Growth & Resource Allocation

| Day of Month | Rhythm Item | Responsible | Output / Deliverable |
| :--- | :--- | :--- | :--- |
| **Day 1 - 2** | **Monthly Sales & ROI Audit** | CEO / Admin | Territory-wise Sales vs. Visits correlation report. |
| **Day 3 - 4** | **"Why Not Converted" Deep Dive** | Division Managers | Cross-division resistance heatmap (e.g. why Inspira has lower conversion in Bangalore). |
| **Day 5** | **Doctor Pool Pruning & Re-tiering** | Area Managers + Reps | Inactive doctors (>5 visits, 0 sales) moved to low-touch or replaced with fresh leads. |
| **Day 6** | **Product Push Alignment** | CEO + Product Leads | Realign high-selling SKU focus for the upcoming 30 days. |

---

## 🛠️ 4. Technical Implementation Plan in MeuAmor FIS

1. **Schema & Backend Services:**
   - Enrich `visits` table with `resistance_category`, `competitor_brand`, and `coaching_needed`.
   - Create unified aggregation queries for Sales $\times$ Visits correlation.
2. **User Interface Modules:**
   - **Sales & Conversion Analytics View:** Integrated into executive and manager dashboards.
   - **"Loss & Resistance Intelligence" Tab:** Filtering by objections, competitor trends, and coaching opportunities.
   - **Weekly & Monthly Summary Cards:** Crisp exportable summaries for team reviews.
