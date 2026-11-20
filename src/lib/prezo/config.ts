export const prezoConfig = {
  aiUrl: () => (process.env.PREZO_AI_URL || 'http://localhost:8787').replace(/\/$/, ''),
  aiToken: () => process.env.PREZO_AI_TOKEN || '',
  aiTimeoutMs: () => Number(process.env.PREZO_AI_TIMEOUT_MS) || 30000,
  /** Optional: force the demo "today". Otherwise the rep's latest pending plan date is used. */
  demoToday: () => process.env.DEMO_TODAY || '',
}
