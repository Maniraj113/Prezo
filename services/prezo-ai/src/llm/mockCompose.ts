// Deterministic card writer for MOCK mode. No network, so it cannot know real news: the evidence it receives is
// clearly marked "[Demo]" and shows the SHAPE of a real card (headline, facts, link, opening line).
// Live mode (Gemini) writes the real thing from real evidence. Only the opening line is translated here.
import type { AngleType, Language } from '../contract.js'
import type { ComposeInput, ComposeOut } from '../agent/compose.js'
import { momentSignals } from '../agent/scoring.js'
import type { Evidence } from '../agent/types.js'

type Tpl = (x: string) => string
const SEE: Record<Language, Tpl> = {
  en: (h) => `Did you see this? ${h}`,
  ta: (h) => `இதைப் பார்த்தீர்களா? ${h}`,
  ml: (h) => `ഇത് കണ്ടോ? ${h}`,
  hi: (h) => `क्या आपने यह देखा? ${h}`,
}
const MOMENT: Record<string, Record<Language, string>> = {
  new_clinic: {
    en: 'I heard you are planning a new clinic. How is it going?',
    ta: 'புதிய கிளினிக் தொடங்குவதாகக் கேள்விப்பட்டேன். எப்படி போகிறது?',
    ml: 'പുതിയ ക്ലിനിക് തുടങ്ങുന്നതായി കേട്ടു. എങ്ങനെ പോകുന്നു?',
    hi: 'सुना है आप नया क्लिनिक शुरू कर रहे हैं। कैसा चल रहा है?',
  },
  conference: {
    en: 'You are attending a conference soon. What are you looking forward to?',
    ta: 'விரைவில் ஒரு மாநாட்டில் கலந்துகொள்கிறீர்கள். எதை எதிர்பார்க்கிறீர்கள்?',
    ml: 'ഉടൻ ഒരു കോൺഫറൻസിൽ പങ്കെടുക്കുന്നു. എന്താണ് പ്രതീക്ഷ?',
    hi: 'आप जल्द एक कॉन्फ्रेंस में जा रहे हैं। किसका इंतज़ार है?',
  },
  generic: {
    en: 'How have things been since we last met?',
    ta: 'கடந்த முறை சந்தித்ததிலிருந்து எப்படி இருக்கிறீர்கள்?',
    ml: 'കഴിഞ്ഞ തവണ കണ്ടതിനു ശേഷം എങ്ങനെയുണ്ട്?',
    hi: 'पिछली मुलाकात के बाद कैसा चल रहा है?',
  },
}

function bestEvidence(type: AngleType, evidence: Evidence[]): Evidence | undefined {
  const pool = evidence.filter((e) => e.angle === type)
  if (type === 'moment') return pool.find((e) => e.kind === 'official') ?? pool[0]
  if (type === 'personal') return pool.find((e) => e.kind === 'news') ?? pool[0] // the real story about the interest
  if (type === 'news') return pool.find((e) => e.id.includes(':local_trending:')) ?? pool[0]
  return pool[0]
}

export function mockCompose(input: ComposeInput): ComposeOut {
  const lang = input.language
  const angles: ComposeOut['angles'] = []
  const noteFor = (type: AngleType) => input.evidence.find((e) => e.angle === type && e.kind === 'visit_note')
  for (const type of input.wanted) {
    const ev = bestEvidence(type, input.evidence)
    if (!ev) continue
    const facts = (ev.facts && ev.facts.length ? ev.facts : [ev.snippet]).slice(0, 4)
    const headline = ev.title
    const moment = type === 'moment'
    const sig = momentSignals(input.doctor)[0]?.type
    const key = sig === 'new_clinic' || sig === 'conference' ? sig : 'generic'
    const spark = moment ? MOMENT[key][lang] : SEE[lang](headline)
    let know = [...facts]
    if (moment) {
      const mine = noteFor('moment')?.snippet ?? 'Something is happening for the doctor right now (from your visit notes).'
      know = key === 'new_clinic'
        ? [mine, 'A new clinic needs registrations and approvals. Rules differ by state: verify with the authority.', ...(ev.kind === 'official' ? [ev.snippet] : [])]
        : key === 'conference' ? [mine, 'Ask which sessions the doctor is looking forward to. Do not assume the topic.'] : [mine, 'Ask one open question about it.']
    }
    if (type === 'personal') {
      const n = noteFor('personal')
      know.push(input.guessed_interests ? 'This is only a guess from the age band. Offer two options and follow the doctor\'s lead.' : `Why this one: ${n?.snippet ?? 'the doctor shared this interest'}`)
    }
    angles.push({
      type, evidence_id: ev.id, headline, spark, know: know.slice(0, 4),
      quick: `${headline}. ${facts[0] ?? ''}`.trim(),
      deeper: `${headline}. ${facts.slice(0, 3).join('. ')}. What do you think?`,
      relevance: { score: 3, reason: 'demo content' },
      bring_next_time: type === 'academic' ? 'Bring the full paper link and open it on your own phone if asked.' : type === 'moment' ? 'Ask how it went at the next visit.' : 'Follow up on this story next visit.',
    })
  }
  return { why: input.why_hint, angles }
}
