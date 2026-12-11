-- Website visitor tracking and lead CRM columns.
-- Run after 07_site_leads.sql: node testing/apply_sql.mjs db/alloydb/07_site_leads.sql db/alloydb/08_site_tracking.sql

ALTER TABLE site_leads
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS visitor_id text,
  ADD COLUMN IF NOT EXISTS utm_source text,
  ADD COLUMN IF NOT EXISTS utm_medium text,
  ADD COLUMN IF NOT EXISTS utm_campaign text,
  ADD COLUMN IF NOT EXISTS referrer text,
  ADD COLUMN IF NOT EXISTS landing_page text;

CREATE INDEX IF NOT EXISTS site_leads_status_idx ON site_leads (status, created_at DESC);

CREATE TABLE IF NOT EXISTS site_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at   timestamptz NOT NULL DEFAULT now(),
  visitor_id   text NOT NULL,
  session_id   text NOT NULL,
  event_type   text NOT NULL,
  page_path    text NOT NULL,
  section      text,
  label        text,
  referrer     text,
  utm_source   text,
  utm_medium   text,
  utm_campaign text,
  utm_content  text,
  utm_term     text,
  user_agent   text,
  metadata     jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS site_events_created_idx ON site_events (created_at DESC);
CREATE INDEX IF NOT EXISTS site_events_type_created_idx ON site_events (event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS site_events_visitor_idx ON site_events (visitor_id);
