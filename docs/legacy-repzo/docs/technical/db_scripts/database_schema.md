# 📊 Database Schema: Meu Amor FIS (V3)

This schema is optimized for field intelligence tracking, supporting hierarchical reporting and detailed product/doctor profiling. It uses UUIDs for technical stability while maintaining Excel IDs for business mapping.

## 1. Employees Table (Team Master)
Stores all employees including Division Managers, Area Managers, and Medical Reps.
| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `uuid` | PK | Unique identifier (linked to Auth) |
| `name` | `text` | NOT NULL | Full name of the employee |
| `role` | `user_role` | NOT NULL | Enum: `admin`, `division_manager`, `area_manager`, `rep` |
| `manager_id` | `uuid` | FK -> employees.id | Reporting manager |
| `territory` | `text` | | HQ Name / Territory Managed |
| `phone` | `text` | **VALIDATED** | Contact number (numeric validation) |
| `email` | `text` | **VALIDATED** | Official email (format validation) |
| `employee_id`| `text` | UNIQUE | Mapping key from Excel (e.g., MGR001) |
| `manager_employee_id`| `text` | | Manager's Excel ID (Self-referential mapping) |
| `auth_user_id`| `uuid` | UNIQUE | Direct link to `auth.users` |
| `created_at` | `timestamptz`| | Creation timestamp |

## 2. Products Table
Stores the portfolio of medicines/products.
| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `uuid` | PK | Unique identifier |
| `name` | `text` | NOT NULL | Product brand name |
| `category` | `text` | | e.g., Pediatric, Gynac |
| `form` | `text` | | e.g., Syrup, Tablet |
| `mrp` | `numeric`| | Maximum Retail Price |
| `is_high_selling`| `boolean`| DEFAULT FALSE | Priority focus flag |
| `notes` | `text` | | Additional product info |

## 3. Distributors Table
Stores supply chain partner details.
| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `uuid` | PK | Unique identifier |
| `distributor_id`| `text` | UNIQUE | Excel mapping key (e.g., DIST001) |
| `company_name`| `text` | NOT NULL | Company or Owner name |
| `contact_person`| `text` | | Primary contact |
| `phone` | `text` | **VALIDATED** | Contact number |
| `city` | `text` | | City / Territory |
| `shops_served`| `int` | | Number of shops served |

## 4. Doctors Table (Center of Attraction)
Stores medical professional details and relationship status.
| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `uuid` | PK | Unique identifier |
| `doctor_id` | `text` | UNIQUE | Mapping key from Excel (e.g., DOC001) |
| `name` | `text` | NOT NULL | Full name (Dr. ...) |
| `specialty` | `text` | | e.g., PEAD, GYN |
| `clinic_name`| `text` | | Clinic/Hospital Name |
| `clinic_type`| `text` | | Clinic/Nursing Home/Hospital |
| `city` | `text` | | City |
| `area` | `text` | | Specific Locality |
| `phone` | `text` | **VALIDATED** | Contact number (numeric validation) |
| `priority` | `doctor_priority`| NOT NULL | Enum: `A`, `B`, `C` |
| `prescribing_status`| `text` | | Current usage level |
| `interests` | `text[]` | | Personal interests/hobbies |
| `behavior_notes`| `text` | | Mindset (Price-sensitive, Quality-focused) |
| `assigned_rep_id`| `uuid` | FK -> employees.id | The rep responsible for this doctor |
| `rep_employee_id`| `text` | | Rep's Excel ID (Mapping backup) |
| `dob` | `date` | | Date of Birth (Personal connect) |
| `anniversary`| `date` | | Wedding Anniversary (Personal connect) |
| `status` | `text` | CHECK(status) | `active` or `inactive` |
| `follow_up_date`| `date` | | Last calculated follow-up |

## 5. Visits Table (Activity Logs)
Logs all interactions between Reps and Doctors.
| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `uuid` | PK | Unique identifier |
| `doctor_id` | `uuid` | FK -> doctors.id | Target doctor |
| `rep_id` | `uuid` | FK -> employees.id | Executing representative |
| `visit_date` | `timestamptz`| DEFAULT NOW() | Date and time of visit |
| `products_pushed`| `uuid[]` | | IDs of products discussed |
| `reaction` | `visit_reaction` | | Enum: `interested`, `neutral`, `resistant` |
| `promises` | `text` | | Samples promised or literature given |
| `personal_notes` | `text` | | Personal connect hooks |
| `next_action` | `text` | | Steps for the next visit |
| `follow_up_date` | `date` | | Scheduled next visit date |

## 6. Sales Logs Table (Revenue Attribution)
Tracks actual pharmaceutical sales at pharmacies, attributed to the doctor who influenced the prescription and the rep who tracked it. This is the **revenue layer** — the downstream result of successful doctor visits and commitments.

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `uuid` | PK | Unique identifier |
| `doctor_id` | `uuid` | FK → doctors.id | Doctor whose prescription influenced the sale |
| `rep_id` | `uuid` | FK → employees.id | Rep who logged the sale |
| `pharmacy_name` | `text` | NOT NULL | Name of pharmacy where the sale occurred |
| `product_id` | `uuid` | FK → products.id | Product sold |
| `quantity` | `integer` | NOT NULL | Number of units sold |
| `unit_price` | `numeric` | NOT NULL | Price per unit (INR) |
| `total_value` | `numeric` | NOT NULL | `quantity × unit_price` (INR) |
| `log_date` | `date` | DEFAULT TODAY | Date of sale |
| `created_at` | `timestamptz` | DEFAULT NOW() | Record creation timestamp |
| `tenant_id` | `uuid` | FK → tenants.id, NOT NULL | Multi-tenant isolation (added v14) |

**Business Purpose:** Creates the attribution chain `Doctor → Visit → Commitment → Sales Log`. A rep logs a sale when they confirm a pharmacy is ordering/stocking a product the linked doctor started prescribing.

---

## 7. Announcements Table (Field Comms)
Stores push announcements/banners shown to field teams in the app. Mounted globally at the app layout level so they display on first open, regardless of route.

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `uuid` | PK | Unique identifier |
| `title` | `text` | NOT NULL | Short headline |
| `content` | `text` | NOT NULL | Full announcement body |
| `priority` | `text` | CHECK | `low`, `normal`, `high`, `critical` |
| `category` | `text` | CHECK | `system`, `maintenance`, `feature`, `general` |
| `banner_type` | `text` | | Visual style of the banner |
| `is_active` | `boolean` | DEFAULT TRUE | Whether to show the banner |
| `expires_at` | `timestamptz` | NULLABLE | Auto-hide after this date |
| `start_date` | `date` | NULLABLE | Show only after this date |
| `display_priority` | `integer` | | Sort order when multiple banners active |
| `target_role` | `text` | NULLABLE | Limit to specific role (e.g., `rep`) |
| `target_division` | `text` | NULLABLE | Limit to specific division |
| `created_by` | `uuid` | FK → employees.id | Admin who created it |
| `created_at` | `timestamptz` | | Creation timestamp |
| `updated_at` | `timestamptz` | | Last modified |
| `tenant_id` | `uuid` | FK → tenants.id, NOT NULL | Multi-tenant isolation (added v14) |

---

## 8. Event Logs Table (App Telemetry)
Tracks all user actions, screen views, API calls, and errors for app analytics and inactive user detection.

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `uuid` | PK | Unique identifier |
| `employee_id` | `uuid` | NULLABLE, FK → employees.id | User who triggered the event |
| `user_role` | `text` | NULLABLE | Role at time of event |
| `event_name` | `text` | NOT NULL | e.g., `Doctor Visit Logged`, `App Opened` |
| `screen_name` | `text` | NULLABLE | Which screen/page |
| `endpoint` | `text` | NULLABLE | API endpoint hit |
| `http_method` | `text` | NULLABLE | GET / POST / PUT |
| `response_time_ms` | `integer` | NULLABLE | Latency in milliseconds |
| `status_code` | `integer` | NULLABLE | HTTP status (400+ = error) |
| `error_message` | `text` | NULLABLE | Error details if any |
| `metadata` | `jsonb` | NULLABLE | Free-form context data |
| `created_at` | `timestamptz` | DEFAULT NOW() | Event timestamp |

---

## 9. Tenants Table (Multi-Tenant Registry — v14+)
Master registry of all SaaS customers. Added in migration v14 to support multiple pharma companies on the same platform. Each customer is a tenant; all other tables have a `tenant_id` FK enforced by RLS.

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `uuid` | PK | Unique tenant identifier |
| `slug` | `text` | UNIQUE | URL-safe identifier (e.g., `meu-amor`) |
| `name` | `text` | NOT NULL | Company name |
| `logo_url` | `text` | NULLABLE | Supabase Storage URL |
| `primary_color` | `text` | DEFAULT `#6366f1` | Brand hex color |
| `plan` | `text` | NOT NULL | `starter`, `growth`, `enterprise` |
| `is_active` | `boolean` | DEFAULT TRUE | Whether the tenant is active |
| `created_at` | `timestamptz` | DEFAULT NOW() | Onboarding date |

---

## 10. Daily Plans Table (Planned vs. Visited Audit Ledger — v15+)
Tracks explicit daily visit schedules created by reps or managers, preserving un-overwritten historical compliance records.

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `uuid` | PK | Unique identifier |
| `rep_id` | `uuid` | FK → employees.id | Representative scheduled to execute the visit |
| `doctor_id` | `uuid` | FK → doctors.id | Target doctor to visit |
| `plan_date` | `date` | NOT NULL | Scheduled visit date (`YYYY-MM-DD`) |
| `planned_by_role` | `text` | DEFAULT `'rep'` | `'rep'` or `'manager'` |
| `status` | `text` | NOT NULL | `'pending'`, `'completed'`, `'missed'`, `'cancelled'` |
| `visited_at` | `timestamptz` | NULLABLE | Timestamp when visit occurred |
| `visit_id` | `uuid` | FK → visits.id | Linked visit record |
| `created_at` | `timestamptz` | DEFAULT NOW() | Record creation timestamp |

**Constraints:** `UNIQUE(rep_id, doctor_id, plan_date)` prevents duplicate scheduling for the same rep/doctor/date.

---

## 🔄 Business Data Flow

```
Rep logs visit → visits table
                 └─ follow_up_date set → doctor.follow_up_date updated (Planned)
                 └─ committed=true → Doctor committed to prescribing
                                     └─ Rep checks pharmacy → sales_logs entry (Revenue)

Manager sets plan → DailyPlanner sets doctor.follow_up_date for upcoming visits
                    └─ Overdue follow_up_dates surface in /dashboard/followups

CEO/Admin questions → "Which planned visits were missed?"
                    = doctors.follow_up_date < today
                      LEFT JOIN visits ON visit_date ≈ follow_up_date
                      WHERE visits.id IS NULL → MISSED visits
```

**Key KPIs derived from this flow:**
- **Rep Compliance Rate** = Actual visits / Planned visits
- **Commitment Rate** = `visits.committed = true` / total visits
- **Revenue Attribution** = `sales_logs.total_value` grouped by doctor / rep / product
- **Cold Doctors** = Doctors with no visit in last 30 days

---

## 🛡️ Data Validation Rules
To ensure high data integrity, the following rules are enforced:
1. **Phone Format**: Must be numeric (optional `+` prefix), length 10-15 characters.
2. **Email Format**: Must match standard email pattern.
3. **Doctor Priority**: Mandatory `A`, `B`, or `C`.
4. **Referential Integrity**: All FKs must have valid references.
5. **Search Performance**: GIN Trigram index on `doctors.name` for fast fuzzy searching; B-Tree indexes on `specialty`, `area`, and FKs.
6. **Tenant Isolation (v14+)**: All tables have `tenant_id NOT NULL` with RLS policies. The MCP server must use `SUPABASE_SERVICE_KEY` (bypasses RLS) and filter by `tenant_id` explicitly.

