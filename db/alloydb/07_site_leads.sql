-- Pilot requests from the public website form. Run once: node testing/apply_sql.mjs db/alloydb/07_site_leads.sql
-- Not part of the demo reset/seed. Holds contact details people typed into the form, so keep access tight.
CREATE TABLE IF NOT EXISTS site_leads (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  name        text NOT NULL,
  company     text NOT NULL,
  role        text NOT NULL,
  team_size   text NOT NULL,
  contact     text NOT NULL,
  message     text,
  source      text NOT NULL DEFAULT 'site'
);
CREATE INDEX IF NOT EXISTS site_leads_created_idx ON site_leads (created_at DESC);
