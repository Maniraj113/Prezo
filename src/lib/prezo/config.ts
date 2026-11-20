export const prezoConfig = {
  aiUrl: () => (process.env.PREZO_AI_URL || 'https://prezo-ai-1093797978925.asia-south1.run.app').replace(/\/$/, ''),
  aiToken: () => process.env.PREZO_AI_TOKEN || '',
  aiTimeoutMs: () => Number(process.env.PREZO_AI_TIMEOUT_MS) || 150000,
  /**
   * Send the doctor's public professional name to the AI so it can research who they are (as you would by Googling them).
   * Their hospital is always sent. Set PREZO_SHARE_DOCTOR_IDENTITY=false to send neither the name nor use it.
   */
  shareDoctorIdentity: () => process.env.PREZO_SHARE_DOCTOR_IDENTITY !== 'false',
  /** Optional: force the demo "today". Otherwise the rep's latest pending plan date is used. */
  demoToday: () => process.env.DEMO_TODAY || '',
}
