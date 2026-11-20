// Keyword rules in English, Tamil, Malayalam and Hindi. Stand-in for Gemini in mock mode.
import type { SignalOut } from '../contract.js'

const RULES: { type: SignalOut['type']; detail: string; re: RegExp }[] = [
  { type: 'new_clinic', detail: 'Planning to open a new clinic', re: /new clinic|open(ing)? (a )?(new )?clinic|புதிய கிளினிக்|പുതിയ ക്ലിനിക്|नया क्लिनिक|नए क्लिनिक/i },
  { type: 'expansion', detail: 'Expanding the practice or branch', re: /expan|second branch|new branch|extension|விரிவாக்க|വിപുലീകര|विस्तार/i },
  { type: 'conference', detail: 'Attending a medical conference', re: /conference|\bcme\b|symposium|மாநாடு|കോൺഫറൻസ|कॉन्फ्रेंस/i },
  { type: 'birthday', detail: 'Birthday coming up', re: /birthday|பிறந்தநாள்|ജന്മദിനം|जन्मदिन/i },
  { type: 'family_event', detail: 'Family event mentioned', re: /daughter|\bson\b|wedding|board exam|marriage|\bbaby\b|மகள்|மகன்|திருமணம்|മകൾ|വിവാഹം|बेटी|शादी/i },
  { type: 'concern', detail: 'Doctor raised a concern about price or stock', re: /price|expensive|\bstock\b|supply|விலை|இருப்பு|സ്റ്റോക്ക്|स्टॉक|महंगा/i },
]
const INTERESTS: { name: string; re: RegExp }[] = [
  { name: 'cricket', re: /cricket|கிரிக்கெட்|ക്രിക്കറ്റ്|क्रिकेट/i },
  { name: 'gaming', re: /gaming|\bgame\b|கேமிங்|ഗെയിമിംഗ്|गेमिंग/i },
  { name: 'temples', re: /temple|கோவில்|ക്ഷേത്ര|मंदिर/i },
  { name: 'travel', re: /\btrip\b|travel|holiday|பயணம்|യാത്ര|यात्रा/i },
  { name: 'football', re: /football|ഫുട്ബോൾ|फुटबॉल/i },
  { name: 'music', re: /\bmusic\b|இசை|സംഗീതം|संगीत/i },
]

export function mockSignals(note: string): SignalOut[] {
  const out: SignalOut[] = []
  for (const r of RULES) if (r.re.test(note)) out.push({ type: r.type, detail: r.detail, confidence: 0.8 })
  for (const i of INTERESTS) if (i.re.test(note)) out.push({ type: 'interest', detail: `Interested in ${i.name}`, confidence: 0.8 })
  return out
}
