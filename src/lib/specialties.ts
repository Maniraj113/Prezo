/**
 * Master List of Approved Specialties for Meu Amor FIS
 *
 * Strict 17 Standardized Specialties:
 * 1. General Physicians (Default fallback for unknown/blank/unclassified)
 * 2. Diabetology
 * 3. Orthopaedics
 * 4. Neurology
 * 5. Gynaecology
 * 6. Paediatrics
 * 7. ENT
 * 8. Dermatology
 * 9. Gastroenterology
 * 10. Nephrology
 * 11. Urology
 * 12. Pulmonology
 * 13. Psychiatry
 * 14. General Surgery
 * 15. Endocrinology
 * 16. Rheumatology
 * 17. Dental
 */

export const STANDARDIZED_SPECIALTIES = [
  'General Physicians',
  'Diabetology',
  'Orthopaedics',
  'Neurology',
  'Gynaecology',
  'Paediatrics',
  'ENT',
  'Dermatology',
  'Gastroenterology',
  'Nephrology',
  'Urology',
  'Pulmonology',
  'Psychiatry',
  'General Surgery',
  'Endocrinology',
  'Rheumatology',
  'Dental'
] as const

export type StandardizedSpecialty = (typeof STANDARDIZED_SPECIALTIES)[number]

export const DEFAULT_SPECIALTY: StandardizedSpecialty = 'General Physicians'

/**
 * Checks if a string is already an exact approved standardized specialty.
 */
export function isStandardizedSpecialty(val: string): val is StandardizedSpecialty {
  return (STANDARDIZED_SPECIALTIES as readonly string[]).includes(val)
}

/**
 * Normalizes any raw, abbreviated, legacy, or blank medical specialty
 * into one of the 17 approved standardized specialties.
 *
 * Defaults unknown, blank, or unclassified values to 'General Physicians'.
 */
export function normalizeSpecialty(raw: string | null | undefined): StandardizedSpecialty {
  if (!raw || typeof raw !== 'string') return DEFAULT_SPECIALTY
  const trimmed = raw.trim()
  if (!trimmed) return DEFAULT_SPECIALTY

  // 1. Exact case-insensitive match
  const exact = STANDARDIZED_SPECIALTIES.find(
    s => s.toLowerCase() === trimmed.toLowerCase()
  )
  if (exact) return exact

  const u = trimmed.toUpperCase()

  // 2. Abbreviation & Subspecialty Mapping rules
  if (/^(ORTHO|M\.S.*ORTHO|ORTHOP)/.test(u)) return 'Orthopaedics'
  if (/^(GYN|GYNE|GYNA)/.test(u)) return 'Gynaecology'
  if (/^(PAED|PEAD|PEDIAT|DCH|CHILD|PEAC|PED\b)/.test(u)) return 'Paediatrics'
  if (/^(DIAB)/.test(u)) return 'Diabetology'
  if (/^(GASTRO|GAS\b|M\.D.*GASTRO)/.test(u) || u.includes('GASTRO')) return 'Gastroenterology'
  if (u.includes('NEURO') || /^NUO/.test(u)) return 'Neurology'
  if (/^(ENT|M\.S.*D\.?L\.?O|M\.B\.B\.S.*D\.L\.O|F\.R\.C\.S.*D\.L\.O|M\.S.*D\.LO)/.test(u)) return 'ENT'
  if (/^(SURG|SURGEN|SUR\b)/.test(u)) return 'General Surgery'
  if (/^(DERM|M\.D.*D\.?V)/.test(u)) return 'Dermatology'
  if (/^(UROLOG)/.test(u)) return 'Urology'
  if (/^(NEPHRO|NEPROLOG)/.test(u)) return 'Nephrology'
  if (u.includes('PULMO') || u.includes('CHEST')) return 'Pulmonology'
  if (/^(PSY|PHSYC)/.test(u)) return 'Psychiatry'
  if (/^(ENDOCRIN)/.test(u)) return 'Endocrinology'
  if (/^(RHEUMAT)/.test(u)) return 'Rheumatology'
  if (/^(DENT)/.test(u)) return 'Dental'

  // 3. Fallback for General / GP / MBBS / MD and all unclassified/unknown
  return DEFAULT_SPECIALTY
}
