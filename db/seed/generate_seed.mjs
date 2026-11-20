// Generates db/alloydb/02_seed.sql. Deterministic: same file every run.
// Run: node db/seed/generate_seed.mjs
// SYNTHETIC DATA ONLY. All people, clinics, phones and numbers are made up.
// The link between "value shared" and "committed" is built in to show the manager view.
// It is NOT evidence that sharing converts doctors. The pilot has to prove that.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const TODAY = '2026-11-19'
const START = '2026-08-24'

// ---------- helpers ----------
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const rnd = mulberry32(20261119)
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1))
const pick = (arr) => arr[Math.floor(rnd() * arr.length)]
const chance = (p) => rnd() < p
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const q = (v) => v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? 'true' : 'false') : `'${String(v).replace(/'/g, "''")}'`
const arr = (a) => a.length ? `ARRAY[${a.map(q).join(',')}]::text[]` : `'{}'::text[]`
const json = (o) => `${q(JSON.stringify(o))}::jsonb`
const cnt = {}
const uid = (prefix) => { cnt[prefix] = (cnt[prefix] || 0) + 1; return `${prefix}-0000-4000-8000-${String(cnt[prefix]).padStart(12, '0')}` }
const d2 = (n) => String(n).padStart(2, '0')
const toDate = (s) => new Date(s + 'T00:00:00Z')
const fmt = (dt) => `${dt.getUTCFullYear()}-${d2(dt.getUTCMonth() + 1)}-${d2(dt.getUTCDate())}`
const addDays = (s, n) => { const dt = toDate(s); dt.setUTCDate(dt.getUTCDate() + n); return fmt(dt) }
const dow = (s) => toDate(s).getUTCDay()
const nextWeekday = (s) => { while (dow(s) === 0 || dow(s) === 6) s = addDays(s, 1); return s }
const prevWeekday = (s) => { while (dow(s) === 0 || dow(s) === 6) s = addDays(s, -1); return s }
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000)
const ts = (date, window) => `${date} ${window === 'morning' ? '10:' + d2(ri(0, 59)) : window === 'afternoon' ? '14:' + d2(ri(0, 59)) : '17:' + d2(ri(0, 59))}:00+05:30`

const out = []
const emit = (s) => out.push(s)
function insert(table, cols, rows) {
  if (!rows.length) return
  emit(`INSERT INTO ${table} (${cols.join(', ')}) VALUES`)
  emit(rows.map((r) => `  (${r.join(', ')})`).join(',\n') + ';\n')
}

// ---------- divisions, headquarters ----------
const DIV = { Alpha: 'Alpha', Beta: 'Beta' }
const HQ = {
  Chennai: { id: 'Chennai', div: 'Alpha' }, Madurai: { id: 'Madurai', div: 'Alpha' },
  Coimbatore: { id: 'Coimbatore', div: 'Beta' }, Kochi: { id: 'Kochi', div: 'Beta' },
}

// ---------- employees ----------
const E = {}
const emps = []
function addEmp(key, code, name, role, div, hq, mgr, lang, phoneN) {
  E[key] = { id: uid('30000000'), code, name, role, div, hq, mgr, lang }
  emps.push(key)
  E[key].phone = `90000 0${String(phoneN).padStart(4, '0')}`
  E[key].email = `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@prezo.example.com`
}
addEmp('ceo', 'EMP-001', 'Kavitha Raman', 'ceo', null, null, null, 'en', 1)
addEmp('dmA', 'EMP-002', 'Suresh Iyer', 'division_manager', 'Alpha', 'Chennai', 'ceo', 'en', 2)
addEmp('dmB', 'EMP-003', 'Meena Pillai', 'division_manager', 'Beta', 'Kochi', 'ceo', 'en', 3)
addEmp('amA', 'EMP-004', 'Ramesh Babu', 'area_manager', 'Alpha', 'Chennai', 'dmA', 'ta', 4)
addEmp('amB', 'EMP-005', 'Latha Menon', 'area_manager', 'Beta', 'Kochi', 'dmB', 'ml', 5)
addEmp('karthik', 'EMP-101', 'Karthik S', 'rep', 'Alpha', 'Chennai', 'amA', 'ta', 101)
addEmp('divya', 'EMP-102', 'Divya M', 'rep', 'Alpha', 'Madurai', 'amA', 'ta', 102)
addEmp('rahul', 'EMP-103', 'Vignesh Rajan', 'rep', 'Alpha', 'Chennai', 'amA', 'hi', 103)
addEmp('anita', 'EMP-104', 'Anita Joseph', 'rep', 'Beta', 'Kochi', 'amB', 'ml', 104)
addEmp('faisal', 'EMP-105', 'Faisal K', 'rep', 'Beta', 'Kochi', 'amB', 'ml', 105)
addEmp('priyanka', 'EMP-106', 'Lakshmi Priya R', 'rep', 'Beta', 'Coimbatore', 'amB', 'ta', 106)
const REPS = { Alpha: ['karthik', 'divya', 'rahul'], Beta: ['anita', 'faisal', 'priyanka'] }
const AM = { Alpha: 'amA', Beta: 'amB' }
const REP_STRENGTHS = {
  karthik: { languages: ['ta', 'en'], strengths: ['cricket', 'tech'] },
  divya: { languages: ['ta', 'en'], strengths: ['temples', 'travel', 'heritage'] },
  rahul: { languages: ['hi', 'en'], strengths: ['movies', 'fitness', 'cricket'] },
  anita: { languages: ['ml', 'en'], strengths: ['travel', 'music', 'family'] },
  faisal: { languages: ['ml', 'en'], strengths: ['cricket', 'football'] },
  priyanka: { languages: ['ta', 'en'], strengths: ['tech', 'gaming', 'startups'] },
}

emit('-- Prezo demo seed. SYNTHETIC DATA ONLY: every person, clinic, phone and number is made up.')
emit('-- Generated by db/seed/generate_seed.mjs (deterministic). Demo date: ' + TODAY + '.')
emit('-- The link between "value shared" and "committed" is built in for the demo. It is not evidence.')
emit("SET client_encoding = 'UTF8';\nBEGIN;\n")

// employees: insert without manager first, then set manager (self reference)
insert('employees', ['id', 'emp_code', 'name', 'role', 'division', 'headquarters', 'email', 'phone', 'preferred_language', 'languages', 'strengths', 'status'],
  emps.map((k) => { const e = E[k]; const rs = REP_STRENGTHS[k]; return [q(e.id), q(e.code), q(e.name), q(e.role), q(e.div), q(e.hq), q(e.email), q(e.phone), q(e.lang), arr(rs ? rs.languages : []), arr(rs ? rs.strengths : []), q(k === 'rahul' ? 'on_leave' : 'active')] }))
for (const k of emps) if (E[k].mgr) emit(`UPDATE employees SET manager_id = ${q(E[E[k].mgr].id)} WHERE id = ${q(E[k].id)};`)
emit('')
// ---------- products (fictional names) ----------
const PRODUCTS = [
  ['Calcigrow Syrup', 'Calcium', 'syrup', 118, 'Alpha', true], ['Vitaboost D3 Drops', 'Vitamin D', 'drops', 135, 'Alpha', false],
  ['Zincoplus Drops', 'Zinc', 'drops', 92, 'Alpha', false], ['Rehydra Sachet', 'ORS', 'sachet', 24, 'Alpha', false],
  ['Glucorin MR 500', 'Antidiabetic', 'tablet', 86, 'Beta', true], ['Sugarlite 10', 'Antidiabetic', 'tablet', 142, 'Beta', false],
  ['Neurovita Plus', 'Neuropathy', 'capsule', 118, 'Beta', false], ['Metrofit SR', 'Antidiabetic', 'tablet', 74, 'Beta', false],
].map((p) => ({ id: uid('50000000'), name: p[0], category: p[1], form: p[2], mrp: p[3], div: p[4], focus: p[5] }))
insert('products', ['id', 'name', 'category', 'form', 'mrp', 'division', 'is_focus', 'notes'],
  PRODUCTS.map((p) => [q(p.id), q(p.name), q(p.category), q(p.form), p.mrp, q(DIV[p.div]), p.focus, q('Fictional demo product')]))
const prodsOf = (div) => PRODUCTS.filter((p) => p.div === div)

// ---------- doctors ----------
// Story doctors are hand-written for the demo. The rest are generated.
const BAND_INTERESTS = {
  younger: ['tech', 'gaming', 'travel', 'fitness', 'cricket', 'startups', 'movies'],
  mid: ['cricket', 'family', 'investments', 'travel', 'education', 'football', 'music'],
  senior: ['temples', 'heritage', 'wellness', 'history', 'cricket', 'gardening', 'music'],
}
const STORY = [
  { key: 'priya', name: 'DR. PRIYA SUBRAMANIAN', spec: 'Paediatrics', hq: 'Chennai', area: 'T Nagar', dob: '1996-03-14', interests: ['cricket', 'gaming', 'travel'], lang: 'ta', rep: 'karthik', cls: 'focus', tier: 'uncommitted', visits: 4, best: 'evening', signal: 'new_clinic' },
  { key: 'raman', name: 'DR. RAMAN KRISHNAMURTHY', spec: 'Paediatrics', hq: 'Madurai', area: 'KK Nagar', dob: '1962-08-02', interests: ['temples', 'heritage'], lang: 'ta', rep: 'divya', cls: 'focus', tier: 'committed', visits: 6, best: 'morning', signal: 'conference' },
  { key: 'vinod', name: 'DR. VINOD SHARMA', spec: 'Paediatrics', hq: 'Chennai', area: 'Adyar', dob: '1984-11-25', interests: ['cricket', 'family'], lang: 'hi', rep: 'rahul', cls: 'focus', tier: 'committed', visits: 5, best: 'afternoon', unbilled: true },
  { key: 'anand', name: 'DR. ANAND THOMAS', spec: 'Diabetology', hq: 'Kochi', area: 'Edappally', dob: '1960-05-19', interests: ['cricket', 'music'], lang: 'ml', rep: 'anita', cls: 'focus', tier: 'partially_committed', visits: 5, best: 'morning', signal: 'conference' },
  { key: 'neha', name: 'DR. NEHA RAJAN', spec: 'Diabetology', hq: 'Coimbatore', area: 'RS Puram', dob: '1997-01-30', interests: ['tech', 'gaming', 'fitness'], lang: 'en', rep: 'priyanka', cls: 'focus', tier: 'uncommitted', visits: 3, best: 'afternoon', signal: 'new_clinic' },
  { key: 'salma', name: 'DR. SALMA HUSSAIN', spec: 'Diabetology', hq: 'Kochi', area: 'Kakkanad', dob: '1988-12-04', interests: ['football', 'travel'], lang: 'ml', rep: 'faisal', cls: 'focus', tier: 'committed', visits: 6, best: 'evening' },
]
const FIRST = ['ARUN', 'BALA', 'CHITRA', 'DEEPA', 'ELANGO', 'FATHIMA', 'GOKUL', 'HARINI', 'IMRAN', 'JAYA', 'KIRAN', 'LEELA', 'MOHAN', 'NIRMALA', 'OM', 'PAVITHRA', 'RAJESH', 'SANDHYA', 'TARUN', 'UMA', 'VARUN', 'YAMINI', 'ZAHEER', 'ABHAY', 'BHAVANA', 'CHANDRU', 'DIVYA', 'EZHIL', 'GAYATHRI', 'HARISH', 'INDU', 'JOSEPH', 'KAVYA', 'LOKESH', 'MALINI', 'NAVEEN', 'PRAKASH', 'REKHA', 'SUNIL', 'TARA']
const LAST = ['KUMAR', 'NAIR', 'IYER', 'REDDY', 'PILLAI', 'MENON', 'RAO', 'SHETTY', 'NAIDU', 'GOPAL', 'KRISHNAN', 'VARGHESE', 'KHAN', 'MATHEW', 'SUNDARAM', 'RAMESH', 'BABU', 'SINGH', 'DEVAN', 'PRASAD']
const AREAS = { Chennai: ['T Nagar', 'Adyar', 'Anna Nagar', 'Velachery', 'Mylapore'], Madurai: ['KK Nagar', 'Anna Nagar', 'Tallakulam'], Coimbatore: ['RS Puram', 'Gandhipuram', 'Saibaba Colony'], Kochi: ['Edappally', 'Kakkanad', 'Panampilly Nagar'] }
const CLINIC = ['Sunrise', 'Lifeline', 'Healing Touch', 'Care Plus', 'Wellness Point', 'Green Leaf', 'Sri Care', 'Bright Future', 'Hope', 'Harmony']
const used = new Set(STORY.map((s) => s.name))
function genName() { for (;;) { const n = `DR. ${pick(FIRST)} ${pick(LAST)}`; if (!used.has(n)) { used.add(n); return n } } }

const docs = []
for (const s of STORY) docs.push({ ...s })
const need = { Paediatrics: 20 - STORY.filter((s) => s.spec === 'Paediatrics').length, Diabetology: 20 - STORY.filter((s) => s.spec === 'Diabetology').length }
for (const spec of ['Paediatrics', 'Diabetology']) {
  const div = spec === 'Paediatrics' ? 'Alpha' : 'Beta'
  const hqs = Object.keys(HQ).filter((h) => HQ[h].div === div)
  for (let i = 0; i < need[spec]; i++) {
    const band = pick(['younger', 'younger', 'mid', 'mid', 'mid', 'mid', 'senior', 'senior', 'senior'])
    const year = band === 'younger' ? ri(1992, 2000) : band === 'mid' ? ri(1976, 1991) : ri(1958, 1975)
    const dob = `${year}-${d2(ri(1, 12))}-${d2(ri(1, 28))}`
    let interests = chance(0.7) ? shuffle(BAND_INTERESTS[band]).slice(0, ri(1, 3)) : []
    if (interests.length && chance(0.15)) interests[0] = pick(BAND_INTERESTS[pick(['younger', 'mid', 'senior'])])
    interests = [...new Set(interests)]
    const hq = pick(hqs)
    const rep = pick(REPS[div].filter((r) => E[r].hq === hq).concat(REPS[div]))
    const lang = rep === 'karthik' || rep === 'divya' || rep === 'priyanka' ? pick(['ta', 'ta', 'en']) : rep === 'rahul' ? pick(['hi', 'en']) : pick(['ml', 'ml', 'en'])
    docs.push({ name: genName(), spec, hq, area: pick(AREAS[hq]), dob, interests, lang, rep, cls: chance(0.5) ? 'focus' : chance(0.8) ? 'core' : 'non_prescriber', tier: 'uncommitted', best: chance(0.7) ? pick(['morning', 'afternoon', 'evening', 'anytime']) : null })
  }
}
// commitment mix: about one third committed, a few partial. Story doctors keep their own tier.
const free = docs.filter((d) => !d.key)
shuffle(free).forEach((d, i) => { if (i < 8) d.tier = 'committed'; else if (i < 13) d.tier = 'partially_committed' })
const STORY_WL = { priya: 'high', raman: 'low', vinod: 'medium', anand: 'medium', neha: 'medium', salma: 'high' }
const LOC_NOTES = ['Busy commercial street with heavy footfall', 'Residential area near a school', 'Close to a large hospital', 'Quiet neighbourhood clinic street', 'Near a market and bus stop', 'IT corridor with young families']
docs.forEach((d, i) => {
  d.workload = STORY_WL[d.key] || pick(['high', 'medium', 'medium', 'low'])
  d.locNote = `${d.area}, ${d.hq}. ${pick(LOC_NOTES)}.`
  d.id = uid('40000000'); d.div = d.spec === 'Paediatrics' ? 'Alpha' : 'Beta'
  d.clinic = `${pick(CLINIC)} ${d.spec === 'Paediatrics' ? 'Children Clinic' : 'Diabetes Centre'}`
  d.phone = `90000 1${String(i + 1).padStart(4, '0')}`
  d.visitsN = d.visits || (d.tier === 'committed' ? ri(5, 7) : d.tier === 'partially_committed' ? ri(4, 6) : ri(3, 6))
})
const bandOf = (dob) => { const age = 2026 - Number(dob.slice(0, 4)); return age < 35 ? 'younger' : age <= 50 ? 'mid' : 'senior' }

// ---------- visits ----------
const NOTES = {
  en: { intro: 'First detailed call. Doctor listened and asked for a short update next time.', samples: 'Left samples. Doctor wants to see how patients respond.', interest: 'Good discussion. Doctor is open to trying it for new patients.', price: 'Doctor feels the price is higher than the brand used now.', stock: 'Interested, but says the nearby chemist does not always have stock.', busy: 'Doctor was busy with patients. Short meeting only.', commit: 'Doctor agreed to prescribe regularly for suitable patients.', away: 'Doctor was not available. Will try another time.' },
  ta: { interest: 'நல்ல கலந்துரையாடல். புதிய நோயாளிகளுக்கு பயன்படுத்த டாக்டர் ஆர்வமாக உள்ளார்.', samples: 'மாதிரிகள் கொடுக்கப்பட்டன. நோயாளிகள் எப்படி பதிலளிக்கிறார்கள் என்று பார்க்க விரும்புகிறார்.', busy: 'டாக்டர் நோயாளிகளுடன் பிஸியாக இருந்தார். சுருக்கமான சந்திப்பு மட்டுமே.', commit: 'பொருத்தமான நோயாளிகளுக்கு தொடர்ந்து பரிந்துரைக்க டாக்டர் ஒப்புக்கொண்டார்.', stock: 'ஆர்வம் உள்ளது, ஆனால் அருகிலுள்ள மருந்துக் கடையில் எப்போதும் இருப்பு இல்லை என்கிறார்.' },
  ml: { interest: 'നല്ല ചർച്ച. പുതിയ രോഗികൾക്ക് ഉപയോഗിക്കാൻ ഡോക്ടർക്ക് താൽപ്പര്യമുണ്ട്.', samples: 'സാമ്പിളുകൾ നൽകി. രോഗികളുടെ പ്രതികരണം കാണാൻ ഡോക്ടർ ആഗ്രഹിക്കുന്നു.', busy: 'ഡോക്ടർ രോഗികളുമായി തിരക്കിലായിരുന്നു. ചെറിയ കൂടിക്കാഴ്ച മാത്രം.', commit: 'അനുയോജ്യരായ രോഗികൾക്ക് സ്ഥിരമായി നിർദ്ദേശിക്കാൻ ഡോക്ടർ സമ്മതിച്ചു.', stock: 'താൽപ്പര്യമുണ്ട്, പക്ഷേ അടുത്തുള്ള മെഡിക്കൽ ഷോപ്പിൽ സ്റ്റോക്ക് എപ്പോഴും ഇല്ലെന്ന് പറയുന്നു.' },
  hi: { interest: 'अच्छी चर्चा हुई। डॉक्टर नए मरीजों के लिए इसे आज़माने को तैयार हैं।', samples: 'सैंपल दिए। डॉक्टर देखना चाहते हैं कि मरीज़ कैसे प्रतिक्रिया देते हैं।', busy: 'डॉक्टर मरीजों के साथ व्यस्त थे। सिर्फ़ छोटी मुलाकात हुई।', commit: 'डॉक्टर उपयुक्त मरीजों के लिए नियमित रूप से लिखने को सहमत हुए।', stock: 'रुचि है, लेकिन पास की दुकान पर हमेशा स्टॉक नहीं मिलता।' },
}
const SIGNAL_TEXT = {
  new_clinic: { en: 'Doctor is planning to open a new clinic soon.', ta: 'டாக்டர் விரைவில் புதிய கிளினிக் தொடங்க திட்டமிடுகிறார்.', ml: 'ഡോക്ടർ ഉടൻ പുതിയ ക്ലിനിക് തുടങ്ങാൻ ആലോചിക്കുന്നു.', hi: 'डॉक्टर जल्द ही नया क्लिनिक खोलने की सोच रहे हैं।' },
  conference: { en: 'Doctor is attending a medical conference next month.', ta: 'அடுத்த மாதம் ஒரு மருத்துவ மாநாட்டில் டாக்டர் கலந்து கொள்கிறார்.', ml: 'അടുത്ത മാസം ഒരു മെഡിക്കൽ കോൺഫറൻസിൽ ഡോക്ടർ പങ്കെടുക്കുന്നു.', hi: 'डॉक्टर अगले महीने एक मेडिकल कॉन्फ्रेंस में जा रहे हैं।' },
  cricket: { en: 'We chatted about cricket; the doctor follows it closely.', ta: 'கிரிக்கெட் பற்றி பேசினோம்; டாக்டர் தீவிர ரசிகர்.', ml: 'ക്രിക്കറ്റിനെക്കുറിച്ച് സംസാരിച്ചു; ഡോക്ടർ വലിയ ആരാധകനാണ്.', hi: 'क्रिकेट पर बात हुई; डॉक्टर इसके बड़े प्रशंसक हैं।' },
  temples: { en: 'Doctor mentioned a temple visit planned for the festival.', ta: 'திருவிழாவுக்கு கோவில் செல்ல திட்டமிட்டுள்ளதாக டாக்டர் கூறினார்.', ml: 'ഉത്സവത്തിന് ക്ഷേത്ര ദർശനം പ്ലാൻ ചെയ്തിട്ടുണ്ടെന്ന് ഡോക്ടർ പറഞ്ഞു.', hi: 'डॉक्टर ने त्योहार पर मंदिर जाने की योजना बताई।' },
  gaming: { en: 'Doctor enjoys gaming and talked about a new game release.', ta: 'டாக்டருக்கு கேமிங் பிடிக்கும்; புதிய கேம் வெளியீடு பற்றி பேசினார்.', ml: 'ഡോക്ടർക്ക് ഗെയിമിംഗ് ഇഷ്ടമാണ്; പുതിയ ഗെയിം റിലീസിനെക്കുറിച്ച് സംസാരിച്ചു.', hi: 'डॉक्टर को गेमिंग पसंद है; नए गेम की रिलीज़ पर बात हुई।' },
  family_event: { en: 'Doctor mentioned the daughter has board exams this month.', ta: null, ml: null, hi: null },
}
const SIGNAL_META = {
  new_clinic: { type: 'new_clinic', detail: 'Planning to open a new clinic soon' },
  conference: { type: 'conference', detail: 'Attending a medical conference next month' },
  cricket: { type: 'interest', detail: 'Follows cricket closely' },
  temples: { type: 'interest', detail: 'Plans a temple visit for the festival' },
  gaming: { type: 'interest', detail: 'Enjoys gaming, new game release' },
  family_event: { type: 'family_event', detail: 'Daughter has board exams this month' },
}
const NEXT = ['Revisit in 2 weeks', 'Share the study and call back', 'Check stock with the nearby chemist', 'Follow up on samples']
const PHARM = ['City Care Pharmacy', 'Health First Medicals', 'Family Pharmacy', 'MedPoint', 'Lifeline Chemists', 'Good Health Pharmacy']

const visits = [], vprods = [], signals = [], voices = [], shares = [], commitLogs = []
const lastVisitOf = {}
let voiceBudget = 14
for (const d of docs) {
  const rep = d.rep, am = AM[d.div]
  const n = d.visitsN
  const span = daysBetween(START, '2026-11-18')
  const dates = []
  const step = Math.floor(span / n)
  for (let i = 0; i < n; i++) {
    let dt = addDays(START, i * step + ri(0, Math.max(1, step - 6)))
    if (daysBetween(dt, '2026-11-18') < 0) dt = '2026-11-18'
    dt = prevWeekday(dt)
    dates.push(dt)
  }
  dates.sort()
  const lastIdx = n - 1
  const commitIdx = d.tier === 'committed' ? Math.max(1, lastIdx - ri(0, 1)) : d.tier === 'partially_committed' ? lastIdx : -1
  const signalIdx = d.signal ? 1 : -1
  let randomSignal = null
  if (!d.signal && chance(0.3)) randomSignal = pick(['cricket', 'temples', 'gaming', 'family_event', 'conference'])
  for (let i = 0; i < n; i++) {
    const vid = uid('60000000')
    const joint = chance(0.15) && i > 0
    const visitor = joint ? am : rep
    const away = !d.key && chance(0.08) && i !== commitIdx
    const isCommit = i === commitIdx
    const status = commitIdx >= 0 && i >= commitIdx ? (d.tier === 'committed' ? 'committed' : 'partially_committed') : 'uncommitted'
    const lang = E[rep].lang === 'en' ? 'en' : chance(0.55) ? E[rep].lang : 'en'
    const theme = away ? 'away' : isCommit ? 'commit' : i === 0 ? 'intro' : pick(['samples', 'interest', 'interest', 'price', 'stock', 'busy'])
    const tmap = NOTES[lang] || NOTES.en
    let note = tmap[theme] || NOTES.en[theme]
    const noteLang = tmap[theme] ? lang : 'en'
    let sig = null
    if ((i === signalIdx && d.signal) || (randomSignal && i === Math.min(2, n - 1))) sig = d.signal || randomSignal
    if (sig && !away) note += ' ' + (SIGNAL_TEXT[sig][noteLang] || SIGNAL_TEXT[sig].en)
    const reaction = away ? null : isCommit ? 'interested' : status !== 'uncommitted' ? 'interested' : pick(['interested', 'interested', 'neutral', 'neutral', 'resistant'])
    const prods = shuffle(prodsOf(d.div)).slice(0, ri(1, 2))
    const promise = !away && reaction === 'interested' ? (noteLang === 'ta' ? `${ri(5, 15)} நோயாளிகளுக்கு பரிந்துரைப்பார்` : `Will start ${ri(5, 15)} patients on ${prods[0].name}`) : null
    const win = d.best && d.best !== 'anytime' ? d.best : pick(['morning', 'afternoon', 'evening'])
    const date = dates[i]
    const valueP = daysBetween(START, date) / span * 0.45 + (isCommit ? 0.35 : 0.1)
    const shared = !away && chance(Math.min(0.9, valueP))
    const recent = daysBetween(date, TODAY) <= 42
    const voice = recent && !away && voiceBudget > 0 && chance(0.3)
    if (voice) voiceBudget--
    const busyPick = away ? null : (d.workload === 'high' ? pick(['busy', 'busy', 'normal']) : d.workload === 'low' ? pick(['quiet', 'quiet', 'normal']) : pick(['normal', 'normal', 'busy', 'quiet']))
    const moodPick = away || chance(0.5) ? null : pick(['relaxed', 'curious', 'rushed', 'low'])
    const v = { busy: busyPick, mood: moodPick, id: vid, doctor: d, rep: E[visitor], date, win, away, reaction, promise, note, lang: noteLang, status, isCommit, next: away ? 'Try another time' : pick(NEXT), capture: voice ? 'voice' : 'typed', joint, prods }
    visits.push(v)
    if (sig) signals.push({ doctor: d.id, visit: vid, voice: voice, sig, lang: noteLang, key: SIGNAL_META[sig], date })
    if (shared) shares.push({ visit: vid, doctor: d.id, rep: E[visitor], date, win, commit: isCommit })
    if (voice) voices.push({ visit: v, sig })
    lastVisitOf[d.id] = date
  }
  if (commitIdx >= 0) {
    d.convertedDate = dates[commitIdx]
    commitLogs.push({ doctor: d.id, by: E[rep].id, to: d.tier, date: dates[commitIdx], reason: d.tier === 'committed' ? 'Agreed to prescribe after visit' : 'Interested, small trial agreed' })
  }
}

// ---------- doctors insert (now that converted_date is known) ----------
insert('doctors', ['id', 'name', 'specialty', 'clinic_name', 'city', 'area', 'headquarters', 'division', 'assigned_rep_id', 'phone', 'dob', 'preferred_language', 'interests', 'behavior_notes', 'best_time_window', 'workload', 'locality_notes', 'classification', 'commitment_status', 'converted_date'],
  docs.map((d) => [q(d.id), q(d.name), q(d.spec), q(d.clinic), q(d.hq), q(d.area), q(HQ[d.hq].id), q(DIV[d.div]), q(E[d.rep].id), q(d.phone), q(d.dob), q(d.lang), arr(d.interests), q(d.interests.length ? null : 'Interests not known yet. Use age band as a starting guess.'), q(d.best || null), q(d.workload), q(d.locNote), q(d.cls), q(d.tier), q(d.convertedDate || null)]))

// ---------- visits insert ----------
insert('visits', ['id', 'doctor_id', 'rep_id', 'visit_date', 'visited_at', 'met_window', 'outcome', 'reaction', 'promises', 'personal_notes', 'products_pushed', 'next_action', 'follow_up_date', 'commitment_status', 'committed_at', 'logged_by_role', 'capture_method', 'language', 'audio_uri', 'transcript', 'ai_extracted', 'clinic_busy', 'doctor_mood'],
  visits.map((v) => [q(v.id), q(v.doctor.id), q(v.rep.id), q(v.date), q(v.away ? null : ts(v.date, v.win)), q(v.away ? null : v.win), q(v.away ? 'not_available' : 'met'), q(v.reaction), q(v.promise), q(v.note), arr(v.away ? [] : v.prods.map((p) => p.name)), q(v.next), q(v.status === 'committed' ? null : addDays(v.date, 14)), q(v.status), q(v.isCommit ? ts(v.date, v.win) : null), q(v.rep.role === 'rep' ? 'rep' : 'manager'), q(v.capture), q(v.lang), q(v.capture === 'voice' ? `gs://prezo-demo-audio/voice/${v.id}.m4a` : null), q(v.capture === 'voice' ? v.note + (v.promise ? ' ' + v.promise : '') : null), v.capture === 'voice' ? json({ products: v.prods.map((p) => p.name), response: v.reaction, promise: v.promise, follow_up_days: 14, signals: [] }) : 'NULL', q(v.busy), q(v.mood)]))

// ---------- daily plans ----------
const plans = []
const planned = new Set()
for (const v of visits) { // completed plans for visits in the last 10 days
  if (daysBetween(v.date, TODAY) <= 10 && !v.away && v.rep.role === 'rep') {
    const k = `${v.rep.id}|${v.doctor.id}|${v.date}`; if (planned.has(k)) continue; planned.add(k)
    plans.push({ rep: v.rep.id, doc: v.doctor.id, date: v.date, status: 'completed', visit: v.id, at: ts(v.date, v.win), order: 0, by: 'rep' })
  }
}
const REP_KEYS = ['karthik', 'divya', 'anita', 'faisal', 'priyanka'] // Rahul is on leave today
const mustToday = { karthik: 'priya', divya: 'raman', anita: 'anand', priyanka: 'neha', faisal: 'salma' }
for (const rk of REP_KEYS) {
  const mine = docs.filter((d) => d.rep === rk)
  const first = mine.filter((d) => d.key === mustToday[rk])
  const rest = mine.filter((d) => d.key !== mustToday[rk]).sort((a, b) => (lastVisitOf[a.id] > lastVisitOf[b.id] ? 1 : -1))
  ;[...first, ...rest].slice(0, 5).forEach((d, i) => plans.push({ rep: E[rk].id, doc: d.id, date: TODAY, status: 'pending', visit: null, at: null, order: i + 1, by: i < 3 ? 'ai' : 'rep' }))
}
// a few missed plans in the past
for (const d of shuffle(docs).slice(0, 4)) {
  const date = prevWeekday(addDays(TODAY, -ri(3, 8)))
  const k = `${E[d.rep].id}|${d.id}|${date}`; if (planned.has(k)) continue; planned.add(k)
  plans.push({ rep: E[d.rep].id, doc: d.id, date, status: 'missed', visit: null, at: null, order: 0, by: 'rep' })
}
insert('daily_plans', ['id', 'rep_id', 'doctor_id', 'plan_date', 'status', 'planned_by', 'sort_order', 'visit_id', 'visited_at'],
  plans.map((p) => [q(uid('70000000')), q(p.rep), q(p.doc), q(p.date), q(p.status), q(p.by), p.order, q(p.visit), q(p.at)]))

const sales = []
for (const d of docs.filter((x) => x.tier === 'committed' && !x.unbilled)) {
  for (const m of ['2026-10', '2026-11']) for (let i = 0; i < 2; i++) {
    const p = pick(prodsOf(d.div)); const qty = ri(10, 60); const price = Math.round(p.mrp * 0.8 * 100) / 100
    const day = m === '2026-11' ? ri(1, 18) : ri(1, 28)
    sales.push([q(uid('80000000')), q(d.id), q(E[d.rep].id), q(pick(PHARM)), q(d.area), q(p.id), qty, price, Math.round(qty * price * 100) / 100, q(`${m}-${d2(day)}`)])
  }
}
insert('sales_logs', ['id', 'doctor_id', 'rep_id', 'pharmacy_name', 'pharmacy_area', 'product_id', 'quantity', 'unit_price', 'total_value', 'log_date'], sales)

// ---------- content sources and library (sample pointers, no invented studies) ----------
const SRC = [
  ['PubMed', 'pubmed', 'https://pubmed.ncbi.nlm.nih.gov/', 'Free official API (NCBI E-utilities). Primary for medical papers.'],
  ['National Medical Commission', 'government', 'https://www.nmc.org.in/', 'Registration and ethics rules for doctors.'],
  ['Ministry of Health and Family Welfare', 'government', 'https://main.mohfw.gov.in/', 'Health ministry notifications.'],
  ['Central Pollution Control Board', 'government', 'https://cpcb.nic.in/', 'Bio-medical waste information for clinics.'],
  ['Indian Academy of Pediatrics', 'society', 'https://iapindia.org/', 'Paediatric society guidance.'],
  ['Gemini with Google Search grounding', 'grounded_search', 'https://ai.google.dev/gemini-api/docs/grounding', 'Cited web sources for current trends. Live only.'],
].map((s) => ({ id: uid('c0000000'), name: s[0], kind: s[1], url: s[2], notes: s[3] }))
const S = Object.fromEntries(SRC.map((s) => [s.name, s]))
const pm = (t) => `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(t)}&sort=date`
const LIB = [
  ['academic', 'Paediatrics', 'Latest studies: vitamin D supplementation in children', ['vitamin d', 'children'], pm('vitamin D supplementation children'), 'PubMed'],
  ['academic', 'Paediatrics', 'Latest studies: childhood immunisation in India', ['immunisation', 'india'], pm('childhood immunization schedule India'), 'PubMed'],
  ['academic', 'Paediatrics', 'Latest studies: oral rehydration in children', ['ors', 'diarrhoea'], pm('oral rehydration therapy children'), 'PubMed'],
  ['academic', 'Diabetology', 'Latest studies: continuous glucose monitoring in type 2 diabetes', ['cgm', 't2dm'], pm('continuous glucose monitoring type 2 diabetes'), 'PubMed'],
  ['academic', 'Diabetology', 'Latest studies: SGLT2 inhibitors in Indian patients', ['sglt2', 'india'], pm('SGLT2 inhibitors type 2 diabetes India'), 'PubMed'],
  ['academic', 'Diabetology', 'Latest studies: lifestyle and diabetes prevention in India', ['lifestyle', 'prevention'], pm('diabetes prevention lifestyle India'), 'PubMed'],
  ['practical', null, 'Doctor registration and ethics rules', ['registration', 'ethics'], 'https://www.nmc.org.in/', 'National Medical Commission'],
  ['practical', null, 'Health ministry notifications for clinics and hospitals', ['clinic', 'regulation'], 'https://main.mohfw.gov.in/', 'Ministry of Health and Family Welfare'],
  ['practical', null, 'Bio-medical waste information for clinics', ['clinic setup', 'waste'], 'https://cpcb.nic.in/', 'Central Pollution Control Board'],
].map((l) => ({ id: uid('c1000000'), lane: l[0], spec: l[1], title: l[2], tags: l[3], url: l[4], src: l[5] }))
insert('content_library', ['id', 'lane', 'title', 'summary', 'source_url', 'source_name', 'source_kind', 'specialty', 'topic_tags', 'is_sample', 'approval_status', 'approved_by', 'approved_at'],
  LIB.map((l) => [q(l.id), q(l.lane), q(l.title), q('Sample pointer to a live source. The live card fetches and summarises the current items.'), q(l.url), q(l.src), q(S[l.src].kind), q(l.spec), arr(l.tags), true, q('approved'), q(E.ceo.id), q('2026-11-18 10:00:00+05:30')]))
const libBy = (lane, spec, i = 0) => LIB.filter((l) => l.lane === lane && (l.spec === spec || l.spec === null))[i]

// ---------- signals, voice notes ----------
const voiceByVisit = {}
voices.forEach((x) => { voiceByVisit[x.visit.id] = true })
insert('doctor_signals', ['id', 'doctor_id', 'visit_id', 'signal_type', 'detail', 'source', 'confidence', 'status', 'detected_at', 'expires_on'],
  signals.map((s) => [q(uid('b0000000')), q(s.doctor), q(s.visit), q(s.key.type), q(s.key.detail), q(voiceByVisit[s.visit] ? 'voice_note' : 'typed_note'), 0.9, q('open'), q(s.date + ' 19:30:00+05:30'), q(addDays(s.date, 60))]))
// birthday signals for doctors whose birthday is close to the demo date
for (const d of docs) {
  const md = d.dob.slice(5), t = TODAY.slice(5)
  if (md >= '11-19' && md <= '12-10') emit(`INSERT INTO doctor_signals (id, doctor_id, signal_type, detail, source, confidence, status, expires_on) VALUES (${q(uid('b0000000'))}, ${q(d.id)}, 'birthday', ${q('Birthday on ' + md)}, 'manual', 1.0, 'open', ${q('2026-12-31')});`)
}
emit('')

// No stored talk cards: every card is generated live by the AI service from real sources.

const ANGLES = ['academic', 'personal', 'local', 'news', 'moment']
const REACT = (commit) => commit ? pick(['engaged', 'engaged', 'neutral']) : pick(['engaged', 'neutral', 'neutral', 'not_interested'])
insert('card_feedback', ['id', 'doctor_id', 'rep_id', 'visit_id', 'angles_used', 'doctor_reaction', 'clinic_busy', 'doctor_mood', 'committed', 'confident', 'created_at'],
  shares.map((s) => { const vis = visits.find((v) => v.id === s.visit); return [q(uid('d2000000')), q(s.doctor), q(s.rep.id), q(s.visit), arr(shuffle(ANGLES).slice(0, ri(1, 2))), q(REACT(s.commit)), q(vis ? vis.busy : null), q(vis ? vis.mood : null), s.commit, chance(0.75), q(ts(s.date, s.win))] }))

emit('COMMIT;')
const here = dirname(fileURLToPath(import.meta.url))
writeFileSync(join(here, '..', 'alloydb', '02_seed.sql'), out.join('\n') + '\n')
console.log(`doctors ${docs.length}, visits ${visits.length}, shares ${shares.length}, voice ${voices.length}, signals ${signals.length}, plans ${plans.length}, sales ${sales.length}`)
