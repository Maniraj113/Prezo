/**
 * Instant notification helper for public website enquiries (POST /api/site/pilot).
 * Supports Resend email API and/or any JSON webhook (Slack, Google Chat, Discord, Make, Zapier).
 * Failures are logged safely (never leaking PII) and never fail the visitor's form submission.
 */
export type LeadAlertPayload = {
  name: string
  company: string
  role: string
  team_size: string
  contact: string
  message?: string | null
  utm_source?: string | null
  utm_campaign?: string | null
  referrer?: string | null
}

export function getLeadNotificationConfig() {
  const emailTo = (process.env.LEAD_NOTIFY_EMAIL || '').trim()
  const resendKey = (process.env.RESEND_API_KEY || '').trim()
  const webhookUrl = (process.env.LEAD_ALERT_WEBHOOK_URL || '').trim()
  return {
    emailConfigured: Boolean(resendKey && emailTo),
    webhookConfigured: Boolean(webhookUrl),
    emailTo: emailTo || null,
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function notifyNewLead(lead: LeadAlertPayload): Promise<{ emailed: boolean; webhooked: boolean }> {
  const resendKey = (process.env.RESEND_API_KEY || '').trim()
  const emailTo = (process.env.LEAD_NOTIFY_EMAIL || '').trim()
  const fromEmail = (process.env.RESEND_FROM_EMAIL || 'Prezo Enquiries <onboarding@resend.dev>').trim()
  const webhookUrl = (process.env.LEAD_ALERT_WEBHOOK_URL || '').trim()

  const sourceLabel = [lead.utm_source, lead.utm_campaign].filter(Boolean).join(' / ') || lead.referrer || 'Direct'
  const summaryLines = [
    `New Prezo Pilot Enquiry: ${lead.company}`,
    `Contact: ${lead.name} (${lead.role})`,
    `Team Size: ${lead.team_size}`,
    `Phone/Email: ${lead.contact}`,
    `Source: ${sourceLabel}`,
    lead.message ? `Notes: ${lead.message}` : null,
  ].filter(Boolean) as string[]

  const tasks: Array<Promise<boolean>> = []

  if (resendKey && emailTo) {
    const html = `
      <div style="font-family:system-ui,sans-serif;max-width:560px;color:#0f172a">
        <h2 style="margin:0 0 12px;color:#0f2744">New Prezo Pilot Enquiry</h2>
        <table style="width:100%;border-collapse:collapse;font-size:14px">
          <tr><td style="padding:6px 0;color:#64748b">Company</td><td style="padding:6px 0;font-weight:700">${escapeHtml(lead.company)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b">Name &amp; Role</td><td style="padding:6px 0">${escapeHtml(lead.name)} (${escapeHtml(lead.role)})</td></tr>
          <tr><td style="padding:6px 0;color:#64748b">Team Size</td><td style="padding:6px 0;font-weight:700">${escapeHtml(lead.team_size)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b">Contact</td><td style="padding:6px 0;font-weight:700">${escapeHtml(lead.contact)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b">Source</td><td style="padding:6px 0">${escapeHtml(sourceLabel)}</td></tr>
          ${lead.message ? `<tr><td style="padding:6px 0;color:#64748b">Details</td><td style="padding:6px 0">${escapeHtml(lead.message)}</td></tr>` : ''}
        </table>
      </div>
    `
    tasks.push(
      fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [emailTo],
          subject: `[Prezo Lead] ${lead.company} (${lead.team_size})`,
          text: summaryLines.join('\n'),
          html,
        }),
      })
        .then((r) => r.ok)
        .catch(() => false)
    )
  } else {
    tasks.push(Promise.resolve(false))
  }

  if (webhookUrl) {
    tasks.push(
      fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: summaryLines.join('\n'),
          lead: {
            company: lead.company,
            role: lead.role,
            team_size: lead.team_size,
            source: sourceLabel,
          },
        }),
      })
        .then((r) => r.ok)
        .catch(() => false)
    )
  } else {
    tasks.push(Promise.resolve(false))
  }

  const [emailed, webhooked] = await Promise.all(tasks)
  return { emailed, webhooked }
}
