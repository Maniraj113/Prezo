// Deterministic card writer for mock mode. No network. Spark lines are translated for the 4 languages;
// everything else is English sample text. Live mode (Gemini) writes the whole card in the rep's language.
import type { AngleType, Language } from '../contract.js'
import type { ComposeInput, ComposeOut } from '../agent/compose.js'
import type { Evidence } from '../agent/types.js'

type Tpl = (x: string) => string
const SPARK: Record<string, Record<Language, Tpl>> = {
  academic: {
    en: (t) => `There is recent work on ${t}. Have you been following it?`,
    ta: (t) => `${t} பற்றி சமீபத்தில் புதிய ஆய்வுகள் வந்துள்ளன. நீங்கள் பார்த்தீர்களா?`,
    ml: (t) => `${t} സംബന്ധിച്ച് പുതിയ പഠനങ്ങൾ വന്നിട്ടുണ്ട്. നിങ്ങൾ കണ്ടോ?`,
    hi: (t) => `${t} पर हाल ही में नए अध्ययन आए हैं। क्या आपने देखे?`,
  },
  personal: {
    en: (t) => `Have you been following ${t} lately?`,
    ta: (t) => `சமீபத்தில் ${t} பற்றி கவனித்தீர்களா?`,
    ml: (t) => `അടുത്തിടെ ${t} ശ്രദ്ധിച്ചോ?`,
    hi: (t) => `क्या आपने हाल ही में ${t} देखा?`,
  },
  local: {
    en: (t) => `How are things around ${t} this week?`,
    ta: (t) => `${t} பகுதியில் இந்த வாரம் எப்படி இருக்கிறது?`,
    ml: (t) => `${t} ഭാഗത്ത് ഈ ആഴ്ച എങ്ങനെയുണ്ട്?`,
    hi: (t) => `${t} में इस हफ्ते कैसा चल रहा है?`,
  },
  news: {
    en: (t) => `Did you see the latest on ${t}?`,
    ta: (t) => `${t} பற்றிய சமீபத்திய செய்தியைப் பார்த்தீர்களா?`,
    ml: (t) => `${t} സംബന്ധിച്ച ഏറ്റവും പുതിയ വാർത്ത കണ്ടോ?`,
    hi: (t) => `क्या आपने ${t} की ताज़ा खबर देखी?`,
  },
  new_clinic: {
    en: () => 'I heard you are planning a new clinic. How is it going?',
    ta: () => 'புதிய கிளினிக் தொடங்குவதாகக் கேள்விப்பட்டேன். எப்படி போகிறது?',
    ml: () => 'പുതിയ ക്ലിനിക് തുടങ്ങുന്നതായി കേട്ടു. എങ്ങനെ പോകുന്നു?',
    hi: () => 'सुना है आप नया क्लिनिक शुरू कर रहे हैं। कैसा चल रहा है?',
  },
  conference: {
    en: () => 'You are attending a conference soon. What are you looking forward to?',
    ta: () => 'விரைவில் ஒரு மாநாட்டில் கலந்துகொள்கிறீர்கள். எதை எதிர்பார்க்கிறீர்கள்?',
    ml: () => 'ഉടൻ ഒരു കോൺഫറൻസിൽ പങ്കെടുക്കുന്നു. എന്താണ് പ്രതീക്ഷ?',
    hi: () => 'आप जल्द एक कॉन्फ्रेंस में जा रहे हैं। किसका इंतज़ार है?',
  },
  generic: {
    en: () => 'How have things been since we last met?',
    ta: () => 'கடந்த முறை சந்தித்ததிலிருந்து எப்படி இருக்கிறீர்கள்?',
    ml: () => 'കഴിഞ്ഞ തവണ കണ്ടതിനു ശേഷം എങ്ങനെയുണ്ട്?',
    hi: () => 'पिछली मुलाकात के बाद कैसा चल रहा है?',
  },
}

function bestEvidence(type: AngleType, evidence: Evidence[]): Evidence | undefined {
  const pool = evidence.filter((e) => e.angle === type)
  if (type === 'moment') return pool.find((e) => e.kind === 'official') ?? pool[0]
  if (type === 'news') return pool.find((e) => e.id.includes(':interest:')) ?? pool[0]
  return pool[0]
}

export function mockCompose(input: ComposeInput): ComposeOut {
  const lang = input.language
  const angles: ComposeOut['angles'] = []
  for (const type of input.wanted) {
    const ev = bestEvidence(type, input.evidence)
    if (!ev) continue
    const topic = ev.topic || ev.title
    const place = [input.doctor.locality.area, input.doctor.locality.city].filter(Boolean).join(', ') || 'the clinic'
    if (type === 'academic') {
      angles.push({ type, evidence_id: ev.id, spark: SPARK.academic[lang](topic),
        know: [ev.snippet, 'Read the abstract before the visit.'],
        quick: `Ask if they have seen the recent work on ${topic}.`,
        deeper: 'Share one point from the abstract and ask how it fits their patients.',
        bring_next_time: 'Bring the abstract link and open it on your own phone if asked.' })
    } else if (type === 'personal') {
      const interest = ev.topic || 'it'
      angles.push({ type, evidence_id: ev.id, spark: SPARK.personal[lang](interest),
        know: [ev.snippet, input.guessed_interests ? 'This is only a guess. Offer two options and follow the doctor\'s lead.' : 'Let the doctor lead the conversation.'],
        quick: `One line about ${interest}, then ask what the doctor thinks.`,
        deeper: `Talk about ${interest} and ask what the doctor enjoys most about it.`,
        bring_next_time: `Ask a follow-up about ${interest} next visit.` })
    } else if (type === 'local') {
      angles.push({ type, evidence_id: ev.id, spark: SPARK.local[lang](place),
        know: [ev.title, ev.snippet],
        quick: 'Ask what the doctor is seeing more of this season.',
        deeper: 'Compare with the official update and ask how the clinic handles it.',
        bring_next_time: 'Bring a local update next time.' })
    } else if (type === 'news') {
      angles.push({ type, evidence_id: ev.id, spark: SPARK.news[lang](topic),
        know: [ev.title, ev.snippet],
        quick: 'Mention the headline in one line and ask for the doctor\'s view.',
        deeper: 'Talk about it briefly and ask what the doctor thinks. Do not argue.',
        bring_next_time: 'Follow up on it next visit.' })
    } else {
      const sig = input.doctor.open_signals[0]?.type
      const key = sig === 'new_clinic' || sig === 'conference' ? sig : 'generic'
      const official = ev.kind === 'official'
      angles.push({ type, evidence_id: ev.id, spark: SPARK[key][lang](''),
        know: key === 'new_clinic'
          ? ['New clinics need registrations and approvals.', official ? ev.snippet : 'Official rules differ by state. Verify with the authority.']
          : key === 'conference' ? ['Ask about the conference. Do not assume the topic.'] : [ev.snippet],
        quick: key === 'new_clinic' ? 'Congratulate the doctor and ask how it is going.' : 'Ask one open question about it.',
        deeper: key === 'new_clinic' ? 'Ask which part of the setup is taking the most time.' : 'Ask what the doctor hopes to bring back.',
        bring_next_time: key === 'new_clinic' ? 'Bring the official checklist links.' : 'Ask how it went at the next visit.' })
    }
  }
  return { why: input.why_hint, angles }
}
