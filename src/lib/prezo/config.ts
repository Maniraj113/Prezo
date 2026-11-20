export const prezoConfig = {
  aiUrl: () => (process.env.PREZO_AI_URL || 'https://prezo-ai-1093797978925.asia-south1.run.app').replace(/\/$/, ''),
  aiToken: () => process.env.PREZO_AI_TOKEN || '',
  aiTimeoutMs: () => Number(process.env.PREZO_AI_TIMEOUT_MS) || 120000,
  /** Optional: force the demo "today". Otherwise the rep's latest pending plan date is used. */
  demoToday: () => process.env.DEMO_TODAY || '',
}
