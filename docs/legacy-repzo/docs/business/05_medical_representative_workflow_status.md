# MR Workflow: Requirements & Implementation Status

## 1. Daily Planning & Schedule
**Goal**: How the rep plans their day and knows who to visit.

| Feature | Current Implementation | Gaps / To-Be Implemented |
|:---|:---|:---|
| **Agenda View** | Dashboard shows "Daily Plan" with today/overdue doctors. | **Route Optimization**: Ability to sequence visits based on geography/proximity. |
| **Priority Targeting**| Filter doctors by Tier (A, B, C) and status (Overdue/Today). | **Visit Window**: Display "Best Time to Visit" (e.g., 10 AM - 1 PM) for each clinic. |
| **Handy Details** | Doctor 360 View centralizes profile, contact, and history. | **Offline Mode**: Ensure data is cached for use in clinics with poor network. |

## 2. Pre-Visit Intelligence (Medical Shop / Pharmacy)
**Goal**: Information to check at the pharmacy before the doctor visit.

| Feature | Current Implementation | Gaps / To-Be Implemented |
|:---|:---|:---|
| **Stock Check** | "Pharmacy Stock Check" card exists in the Pre-Visit tab. | **Structured Data**: Move from text notes to a dedicated `pharmacy_stocks` table. |
| **Product Focus** | Currently maps to generic `interests` field. | **Specific Shop Mapping**: Link specific doctors to their 2-3 "Preferred Pharmacies". |
| **Intelligence** | Preparation Checklist shows hardcoded "Verify stock" task. | **Competitor Tracking**: Field to log if a competitor's product is moving faster at that shop. |

## 3. During Doctor Visit
**Goal**: Information provided to the doctor and visit timing.

| Feature | Current Implementation | Gaps / To-Be Implemented |
|:---|:---|:---|
| **Behavioral Notes**| "Engagement Strategy" tab shows specific doctor behavior notes. | **Visual Aids**: Digital brochures/PDFs for products accessible within the 360 view. |
| **History Recall** | Activity timeline shows "Promises" and "Next Actions" from last visit. | **Sample Tracking**: Log specific samples or "leave-behinds" given during the visit. |
| **Contact Access** | Quick "Call" button for doctor contact. | **Direct Navigation**: Integration with Google Maps for "How to go" (Route guidance). |

## 4. Post-Visit & Follow-up
**Goal**: Updating details and planning the next interaction.

| Feature | Current Implementation | Gaps / To-Be Implemented |
|:---|:---|:---|
| **Interaction Log** | `LogVisitModal` captures Sentiment, Products, and Next Action. | **Voice Notes**: Speech-to-text for quick note-taking after exiting the clinic. |
| **Follow-up Date** | Setting a date updates the doctor's "Due" status on dashboard. | **Calendar Sync**: Option to add the follow-up to the phone's native calendar. |
| **Medical Shop Update**| Not implemented. | **RCPA logging**: (Retail Chemist Prescription Audit) - logging what the chemist reported. |

## 5. Urgent Queries & Communication
**Goal**: Responding to urgent queries via phone or email.

| Feature | Current Implementation | Gaps / To-Be Implemented |
|:---|:---|:---|
| **Urgent Queries** | None. | **Query Inbox**: A dedicated section for "Urgent Requests" from doctors/managers. |
| **Email/SMS Sync** | None. | **Templates**: Quick-reply buttons (e.g., "Send Study Link via WhatsApp"). |

---

### Implementation Priorities

1.  **Pharmacy Database**: Create a `pharmacies` table and link them to `doctors`.
2.  **Visit Window**: Add `best_visit_time_start` and `best_visit_time_end` to the `doctors` schema.
3.  **Navigation**: Add a "Navigate" button to the clinic address using `geo:` or Google Maps links.
4.  **Structured Stock Logging**: Add a feature to log stock availability (Available / Low / Out) per product per pharmacy.
