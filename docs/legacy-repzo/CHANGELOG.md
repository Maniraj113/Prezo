# Changelog

All notable changes to the Meu Amor Field Intelligence System (FIS) are documented in this file.

## [1.29.0] - 2026-08-25

### Added (AI Architecture — Prompt Versioning, Reports Digest & SDK Migration)
- **Versioned Prompt Registry (`src/prompts/`)**: Extracted all AI prompts from `route.ts` into a structured versioned registry. Each prompt now lives in its own file (`v1_0.ts`, `v1_1.ts`) with full audit documentation (what changed, when, and which emails it produced). The `getPrompt(name, ctx)` registry enforces version-pinned retrieval and throws loudly on unknown versions — no silent fallbacks.
- **Executive Reports Digest Prompt (`reportsSummary/v1_0.ts`)**: New AI prompt that processes pre-aggregated KPIs from all 7 Executive Reports (Unbilled Doctors, Zero-Return Calls, Rep Sales, Non-Converting Accounts) and returns a structured JSON identifying the Top 3 operational revenue leaks. Uses `responseSchema`-constrained output at 2048 max tokens — cost-effective and deterministic.
- **`@google/genai` SDK Migration (`src/services/aiService.ts`)**: Replaced raw Vertex AI REST `fetch()` calls with the official `@google/genai` SDK. Centralized auth token resolution (GCP Metadata Server in production, gcloud CLI in dev), regional fallback, JSON structured outputs, and audit logging in one typed service layer.
- **Combined CEO Email with Digest Card (`sendBriefingEmailWithDigest`)**: The ALL-division daily briefing email now opens with a dark amber "⚠ Operational Risk Digest" card showing the 3 CEO-actionable revenue leaks (each with headline, details, and a direct action directive) before the full field intelligence report. Risk level is color-coded (🔴 High / 🟡 Medium / 🟢 Low) in the email subject.
- **Parallel AI Generation**: Executive Reports data is fetched in parallel with the field briefing generation (using `Promise.all`) to eliminate waterfall latency. Digest generation is non-fatal — if it fails, the fallback is the standard briefing-only email.
- **Prompt Audit Logging**: Every AI call logs `{ event, prompt_name, prompt_version, model, location, timestamp }` as structured JSON to Cloud Run stdout, searchable in Cloud Logging. This enables exact reproduction of any historical email by matching its `prompt_version`.

### Removed
- Removed ~800 lines of inline prompt template literals from `route.ts` (moved to `src/prompts/executiveBriefing/v1_1.ts`).
- Removed raw Vertex AI REST `fetch()` calls and manual auth token management from `route.ts` (replaced by `aiService.ts`).

## [1.28.0] - 2026-08-25

### Added & Enhanced (Doctor 360 Modal & Intelligence Tabs)
- **Doctor Activity Pagination (5 Per Page)**: Replaced infinite vertical scrolling in Doctor 360 View (`DoctorDetailsModal.tsx` & `DoctorProfileClient.tsx`) with a clean 5-record-per-page pagination strip (`Previous` / `Next` controls and counter badges), eliminating mobile scroll traps.
- **Dedicated "Sales & Orders" Tab**: Replaced low-utility static Pre-Visit checklists with an actionable Sales & Orders tab displaying Lifetime Sales Revenue (₹), Total Units Prescribed, and paginated order history with product, quantity, unit price, rep, and notes breakdown.
- **Dynamic Sales & Visit Loading**: Scoped live doctor profile queries to load real-time doctor sales logs and role-scoped visits on demand using Supabase parallel fetches.

### Added (Executive Reports Suite & 1-Click PDF Export)
- **Executive Audit Reports Suite**: Built 7 comprehensive audit reports (`/dashboard/reports`) covering Zero-Return Field Calls, Non-Converting Doctors, Dormant Accounts, and Unbilled Committed Targets.
- **Doctor-Level Transparent Drilldowns**: Integrated interactive search, full doctor lists, and CSV export for every report audit card.
- **1-Click Executive PDF Generator**: Created high-resolution branded PDF generator (`executivePdfGenerator.ts`) for executive meetings.

### Added (BigQuery Data Warehouse & Scale Architecture)
- **1-Click BigQuery Sync Batch Script (`sync_to_bigquery.bat`)**: Automated pipeline allowing instant ingestion of Supabase transactional tables (`doctors`, `visits`, `products`, `employees`, `sales_logs`, `daily_plans`, `announcements`) into Google Cloud BigQuery (`meu_amor_analytics`).
- **PostgreSQL Server-Side Aggregations & Composite Indexing (`v16`)**: Added PostgreSQL RPC aggregation functions (`get_executive_analytics`, `get_division_performance_summary`, `get_rep_performance_summary`) and composite B-tree indexes, ensuring sub-15ms response times.

### Fixed & Standardized
- **Universal Committed Doctor Highlighting**: Standardized orange highlights (`#EA580C`) and legend indicators across all managerial drilldowns and doctor roster views.
- **Zero-Shortcut TypeScript Compliance**: Enforced strict typing across all data queries and report calculations.

## [1.27.1] - 2026-08-12

### Fixed (Analytics Data Integrity & Accuracy)
- **Active Users Count Bug (Critical Fix)**: `Active Users` KPI was always showing a fixed number (42) regardless of timeframe selection. Root cause: `userMetricsQuery` in BigQuery service was hardcoded to `INTERVAL 30 DAY` instead of using the selected timeframe window. Fixed — each timeframe button now queries the correct time window independently.
- **Hourly Chart Missing for "Today"**: When selecting the "Today" timeframe, the active users chart was showing a single daily bar instead of an hourly breakdown. Fixed — `dailyTrendQuery` now switches to `GROUP BY hour` when timeframe = `today`, producing up to 24 hourly bars.
- **Inactive Users Wrong Data**: Inactive users section was incorrectly flagging users who had logged in (non-rep roles like area managers, division managers) as "No Recorded Activity" because the query only looked at the Supabase `visits` table (which only tracks rep field visits). Fixed — now also queries BigQuery `user_events` table for last event timestamp per employee and merges both sources, taking the most recent date.
- **API Errors Not Timeframe-Filtered**: API errors list was always showing the last 50 errors ever recorded, regardless of timeframe. Fixed — errors are now filtered within the selected timeframe window.
- **KPI Card Label Accuracy**: Cards now show correct labels that change dynamically per timeframe: "Active Users (Today)", "Active Users (This Week)", "MAU (30 Days)", "Events (Today)", "API Errors (This Week)", etc.
- **Chart X-Axis Labels**: When viewing "Today" timeframe, x-axis now correctly shows `00:00 (midnight) → 23:00` instead of YYYY-MM-DD date strings.

## [1.27.0] - 2026-08-12

### Refactored & Enhanced (BigQuery Analytics & Offloading)
- **BigQuery Telemetry Migration**: Completely offloaded feature tracking and API telemetry logging from Supabase PostgreSQL to Google BigQuery (`meu_amor_analytics`), freeing database IOPS and memory on transactional tables.
- **Historical Logs Backfill**: Migrated 10,486 historical event log records from Supabase `event_logs` directly to BigQuery dataset `meu_amor_analytics`.
- **Non-Blocking Telemetry Ingestion Route**: Added `/api/analytics/track` API endpoint with browser `sendBeacon` and fail-safe async fallback streaming.
- **BigQuery Analytical Queries Integration**: Implemented `bigqueryAnalyticsService.ts` to power the CEO Analytics Dashboard directly from BigQuery partitioned/clustered tables (`user_events`, `api_telemetry`, `user_sessions`).

## [1.26.0] - 2026-08-03

### Refactored & Enhanced
- **Analytics Component Refactoring**: Restructured `AnalyticsDashboardClient` into clean modular sub-components for improved maintainability and fast rendering.
- **Analytics Server Actions Overhaul**: Optimized server action logic in `analytics/actions.ts` with clean data aggregation, robust error handling, and parallel Supabase query execution.
- **Performance & Executive Overview Cleanups**: Improved layout responsiveness, state handling, and telemetry integration across CEO and executive analytics dashboards.
- **Roster & Doctor Action Scoping**: Fixed doctor actions and employee user updates to revalidate dependent paths cleanly.

## [1.25.0] - 2026-07-29

### Added & Enhanced
- **Role-Aware Follow-up & Outreach Architecture**: Overhauled Follow-up tracking screen for CEO, Division Manager, Area Manager, and Representative roles.
- **Top Generic Executive Filters**: Positioned Division, Role, and Representative filters at the top level above tab viewports, dynamically scoping Compliance, Visit History, and Overdue tracking.
- **Visit-Driven Outreach Log Engine**: Refactored `historyRoster` calculation to be visit-driven, correctly capturing and listing all doctors visited by Area Managers and Division Managers irrespective of doctor rep assignment.
- **Visit History Visited Dates Modal**: Rendered clean visited date badges with a high-contrast `+X` button opening a popup modal listing all logged visit dates for doctors with > 2 visits.
- **14+ Days Overdue Threshold**: Enforced strict 14+ days overdue cutoff (`follow_up_date <= today - 14d`) for overdue account listings.

### Refactored & Fixed
- **Clean Doctor Roster Aesthetics**: Removed clutter, extra badge pills, and text underlines. Highlighted committed doctors in vibrant orange (`#EA580C`) with a bottom legend indicator.
- **Single-Line Mobile Grid Tab Bar**: Applied responsive CSS Grid (`repeat(3, 1fr)`) with compact labels (`Compliance`, `Visit History`, `Overdue`), ensuring 100% mobile viewport fit without horizontal scrollbars.
- **Wording Standard**: Updated header banner from `Overdue Accounts` to `Overdue Doctors`.
- **CEO Doctor Pool Scoping**: Excluded operational Doctor Pool component from CEO and Admin views in Daily Planner.
- **Team Roster Clean Names**: Removed role bracket suffixes (`(REP)`, `(AM)`, `(DM)`) from employee dropdowns and roster tables.

---

## [1.24.0] - 2026-07-29

### Added
- **Daily Plans Ledger Table (`daily_plans`) — Migration v15**: Introduced explicit daily visit plan tracking table preserving historical planned vs. visited audit logs without overwriting schedules.
- **Un-overwritten Planned vs. Visited Compliance Tracking**: Real-time tracking comparing scheduled `daily_plans` against completed `visits` logs over selected date windows (`Today`, `Tomorrow`, or custom dates).
- **Overdue Age Badges & Quick Route Planning**: Enhanced Overdue accounts view with real-time age badges (e.g. `3d overdue`) and 1-tap `+ Plan Today` buttons.
- **Toast Notifications & Interactive Visual Feedback**: Added instant green confirmation toast banners (`✅ Added Dr. X to plan for Today!`) and `Adding...` loading button states in the Daily Planner.
- **Manager Default Selection & Smart Doctor Pool Fallback**: Defaulted Rep dropdown selector to the logged-in manager's name (`MANIKANDARAJA (AM)`), and added smart Doctor Pool fallback so Area Managers, Division Managers, and CEOs can pick any doctor in their managed team/territory without facing empty pools.
- **App Analytics & Telemetry Integration**: Integrated `trackEventServer` logging for `add_daily_plan` and `remove_daily_plan` actions, feeding real-time feature adoption metrics into App Analytics.

### Refactored & Fixed
- **Mobile-First Ultra-Compact UX**: Replaced vertical multi-line KPI cards with a 4-item inline metric strip (`PLANNED`, `VISITED`, `PENDING`, `MISSED`) fitting cleanly in one row on mobile viewports.
- **Bounded Client-Side Pagination**: Implemented 10-item page controls across Planned Rosters, Doctor Pools, and Overdue Queues to prevent endless vertical scrolling for executives managing high rep & doctor counts.
- **Strict Single-Line Text Ellipsis Alignment**: Applied `whiteSpace: 'nowrap'`, `overflow: 'hidden'`, `textOverflow: 'ellipsis'`, and `minWidth: 0` to doctor names, eliminating multi-line text wrapping and button overlap.
- **Zero Horizontal Scrolling Table Layout**: Streamlined Team Rep Roster table to 4 compact columns (`REP`, `PLAN`, `DONE`, `MISS`), removing `PENDING` and `RATE` for 100% mobile screen compatibility.
- **Executive Roster Filtering**: Filtered out CEO and Admin user profiles from the field rep compliance table.
- **Removed Duplicate Action Buttons**: Cleaned up Daily Planner and Follow-up views by removing duplicate "Log Visit" buttons, keeping route planning focused on completion status (`Pending`, `Visited`, `Missed`).
- **SQLite Upsert & Conflict Compatibility**: Enhanced local SQLite proxy builder (`src/lib/sqlite.ts`) with native `ON CONFLICT` upsert and chainable delete query handling.

---

## [1.23.0] - 2026-07-28

### Fixed
- **Visit Trends Mon-Sun Fixed Weeks**: Updated `VisitTrendsChart.tsx` to render fixed Monday to Sunday calendar weeks, enabling clean past week navigation without sliding 7-day position drift.
- **Analytics RPC Override & Infinity Latency Fix**: Bypassed legacy SQL procedure `get_ceo_analytics_summary`, fixed division math and non-finite numbers in `actions.ts`, and ensured API volume bar graphs compute properly across event logs.
- **Safe Doctor Schema Column Cleanup**: Removed unused columns (`planned_by_role`, `clinic_type`, `interests`, `prescribing_status`) from all explicit `.select(...)` queries across `doctors/page.tsx`, `planner/page.tsx`, `followups/page.tsx`, `visits/page.tsx`, and `dashboard/page.tsx`.

---

## [1.22.0] - 2026-07-27

### Added
- **Representative Behavior Telemetry Pipeline**: Integrated client and server telemetry (`AnalyticsTracker`, `analytics-server`) mapping screen visits and actions to business features (Daily Planner, My Doctors, Visit Log, Sales Logs, Follow-ups, Products Catalog, Employee Directory, Admin Panel, App Analytics).
- **API Latency & Performance Telemetry**: Enabled `logApiMetric` across route navigation and transaction server actions (`logVisitAction`, `logSalesAction`) to populate API Requests, Avg Latency, Success Rate, and API Metrics endpoint performance views.

### Fixed
- **Sidebar & Mobile Navigation Alignment**: Resolved dual-route selection bug in `Sidebar.tsx` preventing parent routes from highlighting on child pages, and added "App Analytics" to the mobile slide-out navigation menu for CEO users.
- **Zero-Waterfall Layout Concurrency**: Refactored `DashboardLayout` in `layout.tsx` to execute session verification and announcements database queries concurrently in parallel (`Promise.all`), eliminating sequential network database waterfalls during screen navigation.
- **Service Worker Cache Busting & SQLite Proxy Safety**: Automated `bust_sw_cache.js` execution inside `deploy_prod_auto.bat` to guarantee Service Worker cache busting on release, updated SQLite proxy insert handler for single object payloads, and synced `event_logs` table locally.

---

## [1.21.0] - 2026-07-26

### Added
- **Lightweight CEO Application Analytics Dashboard**: Real-time telemetry monitoring for active users (DAU/MAU), top features used, role-based feature adoption breakdown, API throughput, slow endpoints, recent 4xx/5xx API errors, and 7-day inactive representatives radar.

### Fixed
- **Clean Analytics UX Refactoring**: Streamlined header, removed redundant text & long paragraph descriptions, enforcing clean title formatting and compact metric cards across all telemetry views.
- **Strict Database Type Safety**: Registered `event_logs` table schema in database types definitions to support asynchronous event logging cleanly.

---

## [1.20.0] - 2026-07-24

### Fixed
- **Inactive Members Exclusion across App**: Filtered out inactive (`status === 'inactive'`) representatives and managers from Rep Performance tables, Executive View team metrics, WhatsApp sharing image export cards/modals, doctor detail rep selectors, visit planners, followups, and sales log breakdown lists, while preserving historical totals for financial audit.
- **Sales Contributions Entity Modal Filtering**: Fixed pop-up modal on Manager & Rep cards to filter strictly from active date range (`contribFilteredLogs`) and respect active cross-filters (`productFilter`, `doctorFilter`, `repFilter`, `managerFilter`).

### Added
- **Multi-Month & Date Range Sales Filtering**: Added `Timeframe` dropdown selector with quick presets (`This Month`, `Last 2 Months`, `Last 3 Months`, `Last 6 Months`, `This Year`, `Custom Range`) and aligned HTML5 date pickers for custom date spans in Sales Contributions.
- **Mobile-First PWA Visit Trends Refactoring**: Refactored Executive Visit Trends widget with 1-line crisp title, 2nd-line week navigation bar with 32px touch targets (`<` `This Week` / `1 Wk Ago` `>`), and compact 2-column grid cards for Weekly Total Visits and Committed Doctor Conversions.

---

## [1.19.0] - 2026-07-24

### Added
- **Employee Offboarding & Soft Deactivation**: Added CEO/Admin soft-offboarding capability to deactivate employees (`status = 'inactive'`) and revoke login access immediately without deleting historic visit logs or sales data.
- **Supabase Auth Ban Sync**: Server action automatically sets `ban_duration` on Supabase Auth accounts during offboarding and clears it upon re-onboarding.
- **Bulk Doctor Transfer Modal**: Introduced 1-click doctor transfer capability (`BulkAssignDoctorsModal.tsx`) on employee cards, enabling instantaneous bulk assignment of unassigned or former rep doctors to newly joined representatives.
- **Interactive Offboarding Confirmation Modal**: Replaced browser popups with a glassmorphism confirmation modal (`OffboardConfirmModal.tsx`) detailing safety guarantees and doctor reassignment options.

---

## [1.18.0] - 2026-07-13

### Added
- **Targeted Division for Announcements**: Added a division-scoping selector dropdown (All, Pace, Inspira) in the Admin announcement panel, restricting notification visibility to members of the respective division.
- **Natural Text Formatting for Multi-line Announcements**: Enhanced `AnnouncementPopup` to render multi-line announcements inside a premium enclosed container that respects lines, lists, and indentation using `pre-wrap` naturally, ensuring message layout is clean, neat, and highly readable.
- **Auto-Sync SQLite migration**: Updated database build scripts to automatically patch and insert columns into SQLite local databases for type compatibility.

---

## [1.17.0] - 2026-07-11

### Added
- **Daily Committed Doctors Explorer**: Introduced a click handler on the dashboard's "Committed Doctors" KPI card that opens a premium, searchable day-by-day modal showing converted doctors.
- **Planner Today/Tomorrow Toggle**: Integrated a segment control on the Daily Planner page allowing dynamic toggling between Today's and Tomorrow's planned visit schedules and stats.
- **Targeted Announcements**: Added a role-scoping selector dropdown (All, Rep, Area Manager, Division Manager, or all Managers) to the Admin panel's announcement form. Active announcements are filtered dynamically in-memory based on the logged-in user's role.

---

## [1.16.4] - 2026-07-10

### Fixed
- **PWA Service Worker Cache Statedness**: Bumped `CACHE_NAME` to `meu-amor-v4` to force the browser to invalidate outdated Next.js client-side bundles and load the new Division selector and Committed Doctor sorting features.

---

## [1.16.3] - 2026-07-10

### Fixed
- **Employee Onboarding Constraint Error**: Solved the production database insert failure (`null value in column "id" of relation "employees" violates not-null constraint`) by generating unique UUIDs on the server using `crypto.randomUUID()` during onboarding.

### Added
- **Employee Division Selection**: Added a "Division Assignment" select dropdown to the onboarding/editing modal.
- **Reporting Manager Division Auto-alignment**: Choosing a reporting manager now automatically syncs and sets the employee's division to match the manager's division.
- **On-screen Division Display**: Exposed the employee's division badge (Pace/Inspira) in the administrative Directory screen on both desktop tables and mobile cards.

---

## [1.16.2] - 2026-07-08

### Changed
- **Committed Doctor Sorting**: Updated the Doctor list directory to sort doctors by `converted_date` (committed date) in descending order (most recently committed first) when the "Committed" status filter is active, making it easier to track target conversions.

---

## [1.16.1] - 2026-07-05

### Fixed
- **WhatsApp Share Modal Layout & Rendering**:
  - Implemented a fixed `450px` width canvas for Representative and Manager report preview cards to ensure identical high-quality image generation on both desktop and mobile viewports.
  - Enabled horizontal scroll on the mobile preview screen to accommodate the fixed width card cleanly.
  - Re-allocated table column widths (52% name, 16% metrics) to give the Representative/Manager column more horizontal space, allowing long names to display beautifully without truncating.
  - Shortened metrics column headers to `REP`, `MGR`, `VISIT`, `COMMIT`, and `SALES` to prevent text overlapping.
  - Implemented non-breaking spaces between list indices and names to prevent index numbers from breaking onto separate lines.

---

## [1.16.0] - 2026-07-04

### Added
- **Cascading Contributions Cross-Filtering**: Integrated multi-layered cross-filtering on the Contributions page so selecting a specific Product, Doctor, or Representative automatically filters and updates all other columns.
- **Doctor Auto-Suggest Search Input**: Replaced the long scrolling Doctor dropdown filter in the Contributions tab with a responsive, searchable typeahead auto-suggest input for committed doctors.
- **WhatsApp Share Modal Upgrades**:
  - Added a new **Sales Amt** column to both Representative and Manager WhatsApp share modals.
  - Removed graphical progress bars from Visited and Committed columns to show numbers alone.
  - Appended Sales Amount details to copied clipboard text reports.
- **Header Sales Unit Indicator**: Displayed total units sold in the Contributions tab control panel header.

### Changed
- **Responsive Desktop Filter Layouts**: Replaced the stacked filter bars on the Contributions page and the Overview dashboard with desktop-optimized, single-row horizontal layouts (`min-width: 1024px`).

---

## [1.15.0] - 2026-07-03

### Added
- **Interactive Reports Period Navigation**: Refactored sub-KPI timeframe cards on the Sales Reports tab to feature dynamic navigators for Weekly, Monthly, and Annual sales. Added top-right inline navigation pills with chevron icon controls to navigate custom ranges.
- **Responsive Layout Enhancements**: Removed restrictive maximum width constraints from filter cards on both Overview and Sales Logs pages, allowing them to stretch natively on desktop viewports while retaining a clean, mobile-first design.
- **Redundant Filter Cleanup**: Hidden the secondary, floating division filter dropdown on the Contributions tab, keeping controls consolidated inside the unified card.

### Fixed
- **Overview Timeframe Month Preservation**: Resolved a month navigation bug on the Overview dashboard where switching between Yearly and Monthly mode reset the active selection to January. Added state preservation so it defaults to the current month when transitioning views.

---

## [1.14.0] - 2026-07-03

### Added
- **Dropdown Filtering in Sales Logs**: Replaced the freetext "Search Doctor or Chemist" input with a mobile-friendly Doctor select dropdown filter. Relocated dropdown filters for Representative, Product, and Doctor directly below the tab switcher in the Audit tab and inside each breakdown card in the Contributions tab.
- **Weekly Report Pagination**: Added page-by-page navigation to the Weekly Aggregated Report, displaying a maximum of 12 weeks per page with responsive Previous/Next pagination controls.
- **Excel Export Fixes**: Prepended the UTF-8 Byte Order Mark (`\ufeff`) to CSV files to resolve unrecognized characters in MS Excel. Updated currency symbols from `₹` to `INR`. Removed the `Clinic` column and doctor clinic subtitle fields.
- **Date-Based Doctor Conversions**: Refactored committed doctor metrics to count conversions using the doctor's database `converted_date` within the range instead of visit logs.
- **Split Leadership Lists**: Segmented executive leaderboard views into separate Area Managers and Division Managers (labeled "Div Manager Performance" for mobile responsiveness) with independent collapsible tables.
- **Unified Filters and Clean Headers**: Moved the date range picker and division selector below the main visit trends chart on the overview page. Simplified collapsible card headers to a single clean line showing title, Chevron, committed count, and action buttons.
- **Drilldown Modal Pagination**: Integrated search fields and a +15 "Load More" pagination system inside representative and manager drilldown details modals to optimize DOM performance.

---

## [1.13.0] - 2026-06-30

### Added
- **Dynamic Popup System for Announcements**: Created the `AnnouncementPopup` component mounted globally in the dashboard layout.
- **Database Backed Announcements Table**: Added the `announcements` table with full CRUD actions in `src/app/dashboard/admin/actions.ts`.

---

## [1.12.0] - 2026-06-25

### Added
- **Pharmacy Sales Logs & Revenue Tracking Module**: Introduced full sales logging capability for medical representatives and managers.
- **Doctor Commitment Syncing & Reversion**: Synchronized visit commitment status directly with doctor record `converted_date` fields, with CEO/Admin capability to revert commitments.

---

## [1.11.5] - 2026-06-17

### Added
- **Growth-Oriented Sales Director Briefing Engine**: Refocused the Vertex AI system prompt directives. The briefing agent now acts as a high-velocity, growth-oriented Sales Director analyzing conversion readiness, territory sales drive, and joint-call efficiency.
- **Data Deduplication & Noise Pruning**: Implemented pre-processing logic to detect and merge duplicate joint calls, preventing inflated visit metrics.
- **Jargon-Free Executive Sanitizer**: Added post-processing rules to strictly prune technical references (`DB`, `database`, `cloud`, `AI`, `Gemini`, `Vertex`, `model`, `LLM`, `API`).
- **Separated Division Visit Charts**: Refactored the CEO Overview dashboard to render side-by-side premium gradient comparison bars for Pace and Inspira division visit volumes.

### Changed
- **Dashboard Briefing Parser Improvements**: Fixed markdown parser in `ExecutiveView.tsx` so `**` headings are no longer parsed as bullet list triggers.
- **Email Briefing Styling Alignment**: Updated `src/lib/email.ts` to mirror the dashboard's parser.

---

## [1.11.4] - 2026-06-16

### Added
- **Visit History & Activity Log UX Redesign**: Redesigned doctor details Activity tab cards to match main Visit Log interface, formatting discussion notes (`personal_notes`) inside the Activity timeline.
- **Committed Doctor Trophies & Highlights**: Restored historical committed status highlighting (gold gradients, borders, trophy badges) for doctor cards.

---

## [1.11.3] - 2026-06-15

### Added
- **Standardized Dropdown Division Filter**: Added `CustomSelect` dropdown division filter on Visit Planner page for CEO/Admin roles.
- **Log Visit Discussion Field**: Added dedicated "Discussion / Visit Notes" textarea field saving to `personal_notes`.

### Fixed
- **Employee Database Sync (RLS policies)**: Added missing `INSERT` and `UPDATE` RLS policies to `employees` table in Supabase (`migration_v9_employee_policies.sql`).
- **Employee Local Development Sync**: Migrated Employee Command Center mutations to Server Actions (`actions.ts`).

---

## [1.11.2] - 2026-06-14

### Changed
- **Production Email Recipients**: Restored active recipients for live CEO intelligence briefings.

---

## [1.11.1] - 2026-06-14

### Added
- **Strategic Briefing Insights**: Updated weekly and monthly CEO briefing prompts to analyze joint-call ratios, database coverage percentages, and commitment conversion rates.

---

## [1.11.0] - 2026-06-14

### Added
- **Division-Based CEO Intelligence Briefings**: Added support in `/api/dev/ceo-briefing` to filter daily, weekly, and monthly reports by division (`Pace`, `Inspira`, or `ALL`).
- **Weekly & Monthly Briefing Timeframes**: Calculated IST date ranges and generated intelligence reports for weeks and months.
- **Dynamic Period Selector UI**: Added segmented controller for Daily, Weekly, and Monthly intelligence briefings.
- **Custom Calendar Date Selector**: Added responsive date-picker next to quick-date toggles.
- **SOP Guide for Medical Reps**: Added comprehensive SOP (`docs/operations/reporting_and_rep_guidelines.md`).

---

## [1.10.0] - 2026-06-12

### Added
- **Multi-Division Support (Pace & Inspira)**: Implemented complete isolation of doctors, employees, products, and visits between Pace and Inspira divisions.

---

## [1.9.4] - 2026-06-10

### Added
- **Doctor Birthday & Anniversary Prioritization**: Celebrated doctors sorted to the top with golden-rose gradients and instant WhatsApp wishes action.

---

## [1.9.3] - 2026-06-10

### Fixed
- **Strict Mobile PWA Filter**: Enforced double validation requiring both Mobile User Agent and viewport (<768px).

---

## [1.9.0] - 2026-06-08

### Added
- **CEO AI Field Briefing Engine**: Launched automated AI briefing engine generating structured intelligence insights for leadership.

---

## [1.0.0] - 2026-05-01

### Added
- **Initial Release**: Launched Meu Amor Field Intelligence System (FIS) MVP with Doctor CRM, Visit Logger, Follow-ups, and PWA capability.
