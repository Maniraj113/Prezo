// Test doctors that stand for real situations. No real names. "Hospital" is part of the locality note, as in the app.
import type { DoctorContext } from '../src/contract.js'
import type { Fixture } from './relevance.js'

const base = (over: Partial<DoctorContext> & Pick<DoctorContext, 'doctor_id' | 'specialty'>): DoctorContext => ({
  age_band: 'mid', locality: {}, interests: [], preferred_language: 'en', open_signals: [], last_notes: [], recently_used_angles: [], recent_products: [], ...over,
})

export const FIXTURES: Fixture[] = [
  {
    id: 'ortho_coimbatore', label: 'Orthopaedic surgeon at a large trauma and joint hospital, Coimbatore (the case that failed)',
    doctor: base({ doctor_id: 'e1', specialty: 'Orthopaedics', age_band: 'senior', workload: 'high', locality: { area: 'Ganga Hospital area', city: 'Coimbatore', notes: 'Practises at Ganga Hospital, a high-volume orthopaedic and trauma centre' }, interests: ['cricket'], behavior_notes: 'Academic surgeon, writes and reviews papers. Prefers evidence and short visits.' }),
    placeWords: ['coimbatore', 'ganga', 'kovai', 'tamil nadu', 'tamilnadu'],
  },
  {
    id: 'paeds_chennai', label: 'Paediatrician, Chennai, last pitched vitamin D',
    doctor: base({ doctor_id: 'e2', specialty: 'Paediatrics', age_band: 'younger', locality: { area: 'T Nagar', city: 'Chennai' }, interests: ['cricket', 'gaming'], recent_products: [{ name: 'Vitaboost D3 Drops', category: 'Vitamin D' }] }),
    placeWords: ['chennai', 't nagar', 'tamil nadu', 'tamilnadu'],
  },
  {
    id: 'diab_kochi', label: 'Diabetologist, Kochi, worried about neuropathy',
    doctor: base({ doctor_id: 'e3', specialty: 'Diabetology', locality: { area: 'Edappally', city: 'Kochi' }, interests: ['football'], open_signals: [{ type: 'concern', detail: 'Worried about diabetic neuropathy in older patients' }] }),
    placeWords: ['kochi', 'cochin', 'ernakulam', 'kerala', 'edappally'],
  },
  {
    id: 'cardio_madurai', label: 'Cardiologist, Madurai, senior, interested in temples',
    doctor: base({ doctor_id: 'e4', specialty: 'Cardiology', age_band: 'senior', locality: { area: 'KK Nagar', city: 'Madurai' }, interests: ['temples'] }),
    placeWords: ['madurai', 'tamil nadu', 'tamilnadu'],
  },
  {
    id: 'gynae_chennai', label: 'Gynaecologist, Chennai, new clinic',
    doctor: base({ doctor_id: 'e5', specialty: 'Gynaecology', locality: { area: 'Adyar', city: 'Chennai' }, interests: ['travel'], open_signals: [{ type: 'new_clinic', detail: 'Planning to open a new clinic soon' }] }),
    placeWords: ['chennai', 'adyar', 'tamil nadu', 'tamilnadu'],
  },
]
