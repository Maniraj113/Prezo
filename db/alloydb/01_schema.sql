-- Prezo prototype schema: 10 tables. Plain PostgreSQL (AlloyDB Express / PG 14+). No Supabase parts.
-- Single company, no tenant column. Division and headquarters are plain text, as in the existing app.
-- Words: "doctor", "headquarters". Doctor names are stored as "Dr. NAME IN CAPITALS".
-- Existing-app tables kept (6): employees, doctors, products, visits, daily_plans, sales_logs.
-- New Prezo AI tables (4): doctor_signals, content_library, talk_cards, share_events.

------------------------------------------------------------------
-- FIELD-FORCE CORE
------------------------------------------------------------------
CREATE TABLE employees (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  emp_code           text NOT NULL UNIQUE,
  name               text NOT NULL,
  role               text NOT NULL CHECK (role IN ('rep','area_manager','division_manager','ceo')),
  division           text,
  headquarters       text,
  manager_id         uuid REFERENCES employees(id),
  email              text UNIQUE,
  phone              text,
  preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en','ta','ml','hi')),
  languages          text[] NOT NULL DEFAULT '{}',   -- languages the rep speaks
  strengths          text[] NOT NULL DEFAULT '{}',   -- what the rep can talk about naturally (10-tap onboarding)
  status             text NOT NULL DEFAULT 'active' CHECK (status IN ('active','on_leave','inactive')),
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX employees_manager_idx ON employees(manager_id);

CREATE TABLE doctors (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name               text NOT NULL,
  specialty          text NOT NULL CHECK (specialty IN (
    'General Physicians','Diabetology','Orthopaedics','Neurology','Gynaecology','Paediatrics','ENT',
    'Dermatology','Gastroenterology','Nephrology','Urology','Pulmonology','Psychiatry','General Surgery',
    'Endocrinology','Rheumatology','Dental')),
  clinic_name        text,
  city               text,
  area               text,
  division           text,
  headquarters       text,
  assigned_rep_id    uuid REFERENCES employees(id),
  phone              text,
  dob                date,                           -- used to derive the age band
  preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en','ta','ml','hi')),
  interests          text[] NOT NULL DEFAULT '{}',   -- only what the doctor has shared with the rep
  behavior_notes     text,
  best_time_window   text CHECK (best_time_window IN ('morning','afternoon','evening','anytime')),
  classification     text NOT NULL DEFAULT 'core' CHECK (classification IN ('core','focus','non_prescriber')),
  commitment_status  text NOT NULL DEFAULT 'uncommitted'
                     CHECK (commitment_status IN ('committed','partially_committed','uncommitted')),
  converted_date     date,
  status             text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX doctors_rep_idx ON doctors(assigned_rep_id);

CREATE TABLE products (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name     text NOT NULL UNIQUE,
  category text,
  form     text,
  mrp      numeric(10,2),
  division text,
  is_focus boolean NOT NULL DEFAULT false,
  notes    text
);

-- One row per call. Voice capture lives here too: audio_uri, transcript and ai_extracted (Gemini output).
CREATE TABLE visits (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id         uuid NOT NULL REFERENCES doctors(id),
  rep_id            uuid NOT NULL REFERENCES employees(id),   -- whoever made the visit (rep or manager)
  visit_date        date NOT NULL,
  visited_at        timestamptz,                               -- real clock time when known (feeds best-time learning)
  met_window        text CHECK (met_window IN ('morning','afternoon','evening')),
  outcome           text NOT NULL DEFAULT 'met' CHECK (outcome IN ('met','not_available')),
  reaction          text CHECK (reaction IN ('interested','neutral','resistant')),
  products_pushed   text[] NOT NULL DEFAULT '{}',
  promises          text,
  personal_notes    text,
  next_action       text,
  follow_up_date    date,
  commitment_status text NOT NULL DEFAULT 'uncommitted'
                    CHECK (commitment_status IN ('committed','partially_committed','uncommitted')),
  committed_at      timestamptz,
  logged_by_role    text NOT NULL DEFAULT 'rep' CHECK (logged_by_role IN ('rep','manager')),
  capture_method    text NOT NULL DEFAULT 'typed' CHECK (capture_method IN ('typed','voice','tap')),
  language          text NOT NULL DEFAULT 'en' CHECK (language IN ('en','ta','ml','hi')),
  audio_uri         text,      -- Cloud Storage URI of the voice note (audio is not stored in the database)
  transcript        text,
  ai_extracted      jsonb,     -- Gemini structured output: products, response, promise, follow-up, signals
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX visits_doctor_date_idx ON visits(doctor_id, visit_date DESC);
CREATE INDEX visits_rep_date_idx    ON visits(rep_id, visit_date DESC);

CREATE TABLE daily_plans (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rep_id     uuid NOT NULL REFERENCES employees(id),
  doctor_id  uuid NOT NULL REFERENCES doctors(id),
  plan_date  date NOT NULL,
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','missed','cancelled')),
  planned_by text NOT NULL DEFAULT 'rep' CHECK (planned_by IN ('rep','manager','ai')),
  sort_order int  NOT NULL DEFAULT 0,
  visit_id   uuid REFERENCES visits(id),
  visited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rep_id, doctor_id, plan_date)
);
CREATE INDEX daily_plans_rep_date_idx ON daily_plans(rep_id, plan_date);

CREATE TABLE sales_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id     uuid NOT NULL REFERENCES doctors(id),
  rep_id        uuid NOT NULL REFERENCES employees(id),
  pharmacy_name text NOT NULL,
  pharmacy_area text,
  product_id    uuid NOT NULL REFERENCES products(id),
  quantity      int  NOT NULL CHECK (quantity > 0),
  unit_price    numeric(10,2) NOT NULL,
  total_value   numeric(12,2) NOT NULL,
  log_date      date NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sales_logs_doctor_idx ON sales_logs(doctor_id, log_date DESC);

------------------------------------------------------------------
-- PREZO AI LAYER
------------------------------------------------------------------
-- Facts about a doctor picked up from notes (new clinic, conference, interests...).
CREATE TABLE doctor_signals (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id   uuid NOT NULL REFERENCES doctors(id),
  visit_id    uuid REFERENCES visits(id),
  signal_type text NOT NULL CHECK (signal_type IN
              ('new_clinic','expansion','conference','birthday','family_event','interest','concern','other')),
  detail      text NOT NULL,
  source      text NOT NULL DEFAULT 'typed_note' CHECK (source IN ('voice_note','typed_note','manual')),
  confidence  numeric(3,2) CHECK (confidence BETWEEN 0 AND 1),
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','used','dismissed')),
  detected_at timestamptz NOT NULL DEFAULT now(),
  expires_on  date
);
CREATE INDEX doctor_signals_doctor_idx ON doctor_signals(doctor_id, status);

-- Approved pointers and summaries the cards may use. No source_url, no row (rule: no source, no card).
CREATE TABLE content_library (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lane            text NOT NULL CHECK (lane IN ('academic','interest','practical')),
  title           text NOT NULL,
  summary         text,
  source_url      text NOT NULL,
  source_name     text NOT NULL,
  source_kind     text NOT NULL CHECK (source_kind IN ('pubmed','government','society','grounded_search','company_library')),
  specialty       text,
  topic_tags      text[] NOT NULL DEFAULT '{}',
  language        text NOT NULL DEFAULT 'en' CHECK (language IN ('en','ta','ml','hi')),
  is_sample       boolean NOT NULL DEFAULT true,   -- demo pointers; live cards fetch and summarise real items
  approval_status text NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending','approved','rejected')),
  approved_by     uuid REFERENCES employees(id),
  approved_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX content_library_lane_idx ON content_library(lane, specialty, approval_status);

-- One card per doctor per rep per day. items = JSON array of {lane, title, summary, source_url, source_name, library_id}.
-- Validate the array with zod before saving (every item needs a source_url).
CREATE TABLE talk_cards (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id         uuid NOT NULL REFERENCES doctors(id),
  rep_id            uuid NOT NULL REFERENCES employees(id),
  card_date         date NOT NULL,
  spark_line        text NOT NULL,                 -- what the rep says to create curiosity
  spark_language    text NOT NULL DEFAULT 'en' CHECK (spark_language IN ('en','ta','ml','hi')),
  why               text,                          -- one line: why this was picked
  items             jsonb NOT NULL DEFAULT '[]'::jsonb,
  share_summary     text,                          -- share pack: 2-line plain summary
  share_source_url  text,
  share_source_name text,
  share_language    text NOT NULL DEFAULT 'en' CHECK (share_language IN ('en','ta','ml','hi')),
  prompt_version    text,
  model             text,
  status            text NOT NULL DEFAULT 'ready' CHECK (status IN ('draft','ready','shown','shared','dismissed')),
  is_fallback       boolean NOT NULL DEFAULT false, -- pre-made card used if the live call fails
  generated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (doctor_id, rep_id, card_date)
);

-- The two taps: Share (what was shared) and the doctor's reaction.
CREATE TABLE share_events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id         uuid REFERENCES talk_cards(id),
  doctor_id       uuid NOT NULL REFERENCES doctors(id),
  rep_id          uuid NOT NULL REFERENCES employees(id),
  visit_id        uuid REFERENCES visits(id),
  lane            text CHECK (lane IN ('academic','interest','practical')),
  channel         text NOT NULL DEFAULT 'whatsapp_preview'
                  CHECK (channel IN ('whatsapp_preview','sms','link','in_person')),
  shared_at       timestamptz NOT NULL DEFAULT now(),
  doctor_reaction text CHECK (doctor_reaction IN ('clicked','interested','neutral','not_interested','no_response')),
  recorded_at     timestamptz
);
CREATE INDEX share_events_doctor_idx ON share_events(doctor_id, shared_at DESC);
CREATE INDEX share_events_visit_idx  ON share_events(visit_id);

------------------------------------------------------------------
-- TWO VIEWS AND ONE FUNCTION (not tables)
------------------------------------------------------------------
-- Doctor with age band (a starting guess for interests, never a rule), visit stats and open signals.
CREATE VIEW v_doctor_profile AS
SELECT d.id AS doctor_id, d.name, d.specialty, d.assigned_rep_id, d.preferred_language, d.interests,
       d.best_time_window, d.commitment_status,
       date_part('year', age(current_date, d.dob))::int AS age,
       CASE WHEN d.dob IS NULL THEN 'unknown'
            WHEN date_part('year', age(current_date, d.dob)) < 35 THEN 'younger'
            WHEN date_part('year', age(current_date, d.dob)) <= 50 THEN 'mid'
            ELSE 'senior' END AS age_band,
       (SELECT count(*) FROM visits v WHERE v.doctor_id = d.id AND v.outcome = 'met') AS visit_count,
       (SELECT max(v.visit_date) FROM visits v WHERE v.doctor_id = d.id) AS last_visit_date,
       (SELECT count(*) FROM doctor_signals s WHERE s.doctor_id = d.id AND s.status = 'open') AS open_signals
FROM doctors d WHERE d.status = 'active';

-- Manager view: commitment rate for value-led visits vs product-only visits.
CREATE VIEW v_value_vs_product_only AS
SELECT CASE WHEN EXISTS (SELECT 1 FROM share_events s WHERE s.visit_id = v.id)
            THEN 'value shared' ELSE 'product only' END AS visit_type,
       count(*) AS visits,
       count(*) FILTER (WHERE v.commitment_status = 'committed') AS committed_visits,
       round(100.0 * count(*) FILTER (WHERE v.commitment_status = 'committed') / NULLIF(count(*), 0), 1) AS commit_pct
FROM visits v WHERE v.outcome = 'met' GROUP BY 1;

-- Everyone below a viewer in the reporting line, plus the viewer. Use for team-scope checks in server code.
CREATE FUNCTION app_team_scope(p_viewer uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE AS $$
  WITH RECURSIVE t AS (
    SELECT id FROM employees WHERE id = p_viewer
    UNION ALL
    SELECT e.id FROM employees e JOIN t ON e.manager_id = t.id
  ) SELECT id FROM t;
$$;
