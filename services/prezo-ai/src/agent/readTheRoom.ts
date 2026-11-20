// Guidance for the rep. The rep reads the doctor's mood. The AI never guesses it. Plain code, not the model.
import type { DoctorContext, ReadTheRoom } from '../contract.js'

export function readTheRoom(d: DoctorContext): ReadTheRoom {
  const when = d.best_time && d.best_time !== 'anytime' ? ` Best time to meet: ${d.best_time}.` : ''
  const how = d.behavior_notes ? ` Note: ${d.behavior_notes}.` : ''
  return {
    busy: d.workload === 'high'
      ? 'This doctor is usually busy. Use one quick spark only (about 15 seconds). Ask for a better time for more.' + when + how
      : 'Use the quick version of one angle. Do not stack topics.' + when + how,
    relaxed: d.workload === 'low'
      ? 'Quiet clinic. Use the deeper version of two angles and ask for the doctor\'s view.'
      : 'Use the deeper version of one angle, then ask a question.',
    curious: 'Use the Know facts to answer. If it goes beyond the card, offer to bring more next visit.',
    low: 'Skip the small talk. Be brief and respectful. Keep this card for next time.',
  }
}
