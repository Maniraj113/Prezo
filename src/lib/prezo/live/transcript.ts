// The running conversation as shown on screen. Gemini sends the transcript in small pieces for each side.
export interface Turn { role: 'rep' | 'prezo'; text: string }

export function applyTranscript(turns: Turn[], role: Turn['role'], piece: string): Turn[] {
  if (!piece) return turns
  const last = turns[turns.length - 1]
  if (last && last.role === role) return [...turns.slice(0, -1), { role, text: last.text + piece }]
  return [...turns, { role, text: piece.replace(/^\s+/, '') }]
}
