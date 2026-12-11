# Operational Guidelines: CEO Division-Level Scoping & Representative Reporting SOP

This manual establishes:
1. **Division-Level Scoping for the CEO View** (within the current system, plus a proposed clean design for a future update).
2. **A Structured Standard Operating Procedure (SOP)** to eliminate vague visit logs, utilizing real data and product examples from the last 10 entries.

---

## Part 1: Scoping Division-Level Performance in the CEO View

With **2 divisions** (Pace & Inspira), **776 active doctors**, and **33 representatives**, it is critical for the CEO to view scoped division data cleanly without having to switch accounts.

### 1. Existing System Division Scoping (Zero Code Changes)
If the CEO wants to look at division-specific details *right now* using the current system:
1. **Representative Dropdown Filter (Doctor Directory):**
   * On the **Doctor List** page (`/dashboard/doctors`), the CEO has access to a **Rep:** select dropdown at the top.
   * Selecting a representative (e.g., `SARATH` for Pace, or `G.PRAKASH` for Inspira) automatically filters the doctors, schedule status, and log history to that representative's scope (which isolates it to their division).
2. **Excel Export Analysis:**
   * Clicking **Export Excel** on the Doctor List page generates a clean CSV of all filtered or unfiltered doctors.
   * The generated file contains the `Assigned Sales Representative` and `Area / Territory` columns. The CEO can sort or filter by representative in Excel to run division analysis.
3. **Daily AI Briefing Scoping:**
   * The daily briefing email lists wins and areas needing attention. Each point mentions the representative name and city (e.g. `M.ESAKKI MUTHU (Inspira)` or `VIGNESH (Pace)`), allowing the CEO to read the report by division.

### 2. Proposed System Enhancement: CEO Division Selector Dropdown
To avoid workarounds and provide a premium executive experience, we can implement a clean, zero-risk **Division Dropdown Filter** directly on the CEO dashboard. 

Here is the proposed design:
* **The UI Component:** Add a clean, pill-shaped select button at the top of the **Executive Insights** dashboard next to the refresh button (e.g., `[ All Divisions ]` `[ Pace ]` `[ Inspira ]`).
* **The Implementation:**
  * Define a `divisionFilter` state variable on the dashboard page.
  * In-memory, filter the `stats.recentFullVisits`, `stats.allDoctorsList`, and `stats.neglectedDoctors` arrays by the selected division before passing them to the dashboard charts and KPI cards.
  * This is a simple, 15-minute change that keeps the CEO in their account while giving them complete control over division views.

---

## Part 2: Representative Reporting SOP (Visit Logs)

### 1. Analysis of Recent Visit Logs (Why they are ineffective)
An audit of the last 10 entries shows that representatives are writing generic, empty phrases or simply repeating product names:

| Rep Name | Inputted Next Action | Inputted Promises | The Problem |
| :--- | :--- | :--- | :--- |
| **RAMASAMY** (Inspira) | *"Ok sure sir we will visit regularly"* | *None* | **Generic Copy-Paste:** Rep repeated this polite placeholder three times. It contains no clinical next-action or focus brand. |
| **M.ESAKKI MUTHU** (Inspira) | *"This 2 product focused dr"* | *"EQUTRIXX PV sample promise"* | **Vague References:** Doesn't name the two products or the action. "EQUTRIXX PV sample promise" lacks quantities or timelines. |
| **VIGNESH** (Pace) | *"3D Fort"* | *"3D Fort drops"* | **Product-Name Only:** Simply types the brand name. This is redundant because the brand is already selected in the dropdown list. |
| **RAMASAMY** (Inspira) | *"Next visit order confirmed"* | *None* | **Vague Commitment:** No quantity or brand details. |

---

### 2. Standard Operating Procedure (SOP) for Representatives
Representatives must follow a strict, structured template when typing visit reports. They must be taught **not** to write long paragraphs, but to use these simple formulaic templates:

#### Rule 1: The S.B.A. Format for **Next Visit Goal**
Every Next Visit Goal entry must contain:
1. **S**pecific Brand: Which brand will you talk about next time?
2. **B**rand Activity: What will you show or discuss? (e.g., show study brochure, check stockist availability).
3. **A**ction Target: What is the goal of the meeting? (e.g., ask for 3 prescriptions, get feedback).

* **Template:** `Brand: [Name] | Activity: [What you will do] | Goal: [Target result]`

#### Rule 2: The P.D.T. Format for **Commitments / Samples**
Every Commitment/Sample entry must contain:
1. **P**romised Item: What sample, brochure, or gift did the doctor ask for?
2. **D**elivery Date: When will you deliver it?
3. **T**arget Quantity: How much or what version?

* **Template:** `Item: [Name] | Qty: [Number] | Date: [Delivery date]`

---

### 3. Vague vs. SOP Compliant Examples (Using Real Brands)

Share these examples with the representatives and Area Managers to educate them:

#### Example A: EQUTRIXX PV Discussion
* ❌ **Vague (Actual Log):** `Next Action: 'This 2 product focused' | Promises: 'EQTRIXX PV sample promise'`
* ✅ **SOP Compliant:**
  * **Next Visit Goal:** `Brand: Equtrixx PV | Activity: Present safety study details | Goal: Ask doctor to write first prescription`
  * **Commitments/Samples:** `Item: Equtrixx PV | Qty: 5 sample packs | Date: Next visit (18-Jun-2026)`

#### Example B: TENDOTRIXX Discussion
* ❌ **Vague (Actual Log):** `Next Action: 'Offer discussed the dr' | Promises: 'TENDOTRIXX sample promise'`
* ✅ **SOP Compliant:**
  * **Next Visit Goal:** `Brand: Tendotrixx | Activity: Review stockist availability near clinic | Goal: Increase monthly prescriptions from 5 to 10`
  * **Commitments/Samples:** `Item: Tendotrixx samples | Qty: 3 bottles | Date: Next visit`

#### Example C: 3D Fort Discussion
* ❌ **Vague (Actual Log):** `Next Action: '3D Fort' | Promises: '3D Fort drops'`
* ✅ **SOP Compliant:**
  * **Next Visit Goal:** `Brand: 3D Fort Drops | Activity: Detail pediatric dosage guidelines | Goal: Get commitment for infant prescriptions`
  * **Commitments/Samples:** `Item: 3D Fort Drops samples | Qty: 2 bottles | Date: 17-Jun-2026`

#### Example D: General Follow-Up
* ❌ **Vague (Actual Log):** `Next Action: 'Ok sure sir we will visit regularly'`
* ✅ **SOP Compliant:**
  * **Next Visit Goal:** `Brand: Tendotrixx | Activity: Collect feedback on patient recovery | Goal: Secure weekly prescription commitment`

---

### 4. WhatsApp Group Broadcast Template (To Educate Representatives)
Copy and paste this message to your representatives' WhatsApp groups:

```text
📢 *CRITICAL UPDATE: NEW VISIT LOGGING SOP* 📢

Team,

An audit of our recent visit logs shows extremely vague entries (e.g., "3D Fort", "regular visit", "product focused"). Moving forward, all next visit goals and commitments must be entered using the templates below. 

Area Managers will reject logs that do not follow this structure.

1️⃣ NEXT VISIT GOAL (Must use S.B.A. Format)
Format to write:
Brand: [Name] | Activity: [What you will do] | Goal: [Target result]

Example:
Brand: Equtrixx PV | Activity: Present safety study brochure | Goal: Ask doctor for first 3 Rxs

2️⃣ COMMITMENTS / SAMPLES (Must use P.D.T. Format)
Format to write:
Item: [Name] | Qty: [Number] | Date: [Delivery date/visit]

Example:
Item: Tendotrixx samples | Qty: 5 packs | Date: Next visit

Make sure your entries are specific. Let's elevate our reporting standards starting today!
```
