# Prezo Public Marketing Website (Standalone)

This directory (`website/`) is completely separate from the Next.js product application (`src/`).
It is designed to be hosted independently on Netlify (or Cloudflare Pages / custom domain) and analyzed by B2B lead-generation tools such as Explee Auto-GTM.
No product login links are exposed on the public website.

## Deploy to Netlify

### Option A: Drag & Drop
1. Open https://app.netlify.com/drop
2. Drag and drop this `website/` folder.

### Option B: Netlify CLI
```bash
cd website
netlify deploy --prod --dir=.
```

## Enquiry Notifications & Lead Tracking

When a visitor submits the enquiry form (`POST /api/site/pilot`):
1. The enquiry + UTM attribution is saved in `site_leads` and visible inside the product's **Website & Leads** dashboard (`/dashboard/admin/leads`).
2. To receive **instant notifications** whenever someone enquires, set these env vars on your Cloud Run product service:
   - **Email alerts (Resend):** `RESEND_API_KEY` + `LEAD_NOTIFY_EMAIL=c.maniraj113@gmail.com` (and optional `RESEND_FROM_EMAIL`)
   - **Webhook alerts (Slack / Google Chat / Make / Zapier):** `LEAD_ALERT_WEBHOOK_URL`
   - **CORS origin allow-list:** `WEBSITE_ORIGIN=https://your-site.netlify.app`

Make sure `db/alloydb/07_site_leads.sql` and `db/alloydb/08_site_tracking.sql` have been applied to the product database.
