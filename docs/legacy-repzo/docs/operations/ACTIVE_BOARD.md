# 📋 MeuAmor Active Development Kanban Board
This is the file-based Kanban board to track active feature development, bugs, and system optimizations. Every developer joining the project must update this board as they work.

---

## 🏃 Active Board

| 📥 Backlog (New Ideas & Gaps) | 🗓️ Selected (Next Tasks) | 🛠️ In Progress | 🧪 Testing & QA |  Done |
| :--- | :--- | :--- | :--- | :--- |
| **GPS Route Optimization**: Rep travel sequence guidance | **Pharmacy DB**: Build structured `pharmacy_stocks` table | None | **CSS Standard**: Standardize remaining Tailwind+CSS tokens | **Manager Dashboard**: Multi-layer role visibility |
| **Voice Notes**: Speech-to-text logging after visit | **Best Visit Window**: Add start/end time fields to doctors schema | | | **Rep Selector & Filters**: Dynamic filters on Doctor & Visit logs |
| **Calendar Sync**: Add PWA follow-ups to native calendar | **Google Maps Link**: Quick address routing for reps | | | **Chemist Sales Logs**: Split UI & Suggestion engine |
| **PWA Notifications**: Overdue follow-up alerts | **Cross-Module Search**: Find doctors, products, or visits | | | **Committed Badges**: Gold trophies for committed doctors |

---

## 🔍 Detailed Work Items

### 1. Selected for Next Sprint

#### 💊 Item: Structured Pharmacy DB Migration
*   **Goal**: Establish a dedicated `pharmacies` and `pharmacy_stocks` table to replace unstructured text logs.
*   **Tasks**:
    1. Write Postgres SQL migration to create tables with foreign keys mapping to `doctors`.
    2. Add RLS write and read policies for reps and managers.
    3. Run `npm run generate-types` to update `src/types/database.ts`.
    4. Implement `pharmacyService.ts` to query stock availability.

#### 🕒 Item: Best Visit Window for Doctors
*   **Goal**: Show reps when a doctor's clinic is open or when they accept MR visits.
*   **Tasks**:
    1. Add `best_visit_time_start` and `best_visit_time_end` fields to the `doctors` schema.
    2. Update `DoctorDetailsModal.tsx` to display and allow updating of these fields.

---

## 📜 Development Guidelines
1.  **Prioritization**: Tasks are prioritized by the CEO requirements (e.g., core WIN criteria like the Commitment and Sales logging features take absolute priority).
2.  **State Updates**: When you start a task, move it from **Selected** to **In Progress** in this file. Once code is written, move it to **Testing & QA** before final merge to **Done**.
3.  **No Regression**: Always verify your work against the [PRODUCT_AND_SYSTEM_HANDBOOK.md](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/MeuAmor/meu-amor-app/docs/PRODUCT_AND_SYSTEM_HANDBOOK.md) checklists.
