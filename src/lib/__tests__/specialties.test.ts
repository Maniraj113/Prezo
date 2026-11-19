import { describe, it, expect } from 'vitest'
import {
  STANDARDIZED_SPECIALTIES,
  DEFAULT_SPECIALTY,
  normalizeSpecialty,
  isStandardizedSpecialty
} from '../specialties'

describe('Specialties Master & Normalization', () => {
  it('contains exactly the 17 approved specialties', () => {
    expect(STANDARDIZED_SPECIALTIES).toHaveLength(17)
    expect(STANDARDIZED_SPECIALTIES).toEqual([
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
    ])
  })

  it('defaults null, undefined, and empty string to General Physicians', () => {
    expect(normalizeSpecialty(null)).toBe('General Physicians')
    expect(normalizeSpecialty(undefined)).toBe('General Physicians')
    expect(normalizeSpecialty('')).toBe('General Physicians')
    expect(normalizeSpecialty('   ')).toBe('General Physicians')
  })

  it('recognizes exact approved specialties regardless of casing', () => {
    expect(normalizeSpecialty('orthopaedics')).toBe('Orthopaedics')
    expect(normalizeSpecialty('GYNAECOLOGY')).toBe('Gynaecology')
    expect(normalizeSpecialty('Diabetology')).toBe('Diabetology')
    expect(normalizeSpecialty('dental')).toBe('Dental')
  })

  it('maps legacy abbreviations and variations to approved specialties', () => {
    // Ortho
    expect(normalizeSpecialty('ORTHO')).toBe('Orthopaedics')
    expect(normalizeSpecialty('Ortho')).toBe('Orthopaedics')
    expect(normalizeSpecialty('Orthopedic')).toBe('Orthopaedics')
    expect(normalizeSpecialty('Orthopaedician')).toBe('Orthopaedics')
    expect(normalizeSpecialty('M.S,ORTHO')).toBe('Orthopaedics')

    // Gyn
    expect(normalizeSpecialty('GYN')).toBe('Gynaecology')
    expect(normalizeSpecialty('Gynecologist')).toBe('Gynaecology')
    expect(normalizeSpecialty('Gynaecologist')).toBe('Gynaecology')
    expect(normalizeSpecialty('GYNACOLOGIST')).toBe('Gynaecology')

    // Paediatrics
    expect(normalizeSpecialty('PEAD')).toBe('Paediatrics')
    expect(normalizeSpecialty('Paediatrician')).toBe('Paediatrics')
    expect(normalizeSpecialty('Pediatrician')).toBe('Paediatrics')
    expect(normalizeSpecialty('DCH')).toBe('Paediatrics')
    expect(normalizeSpecialty('Child physician')).toBe('Paediatrics')

    // Diabetology
    expect(normalizeSpecialty('DIAB')).toBe('Diabetology')
    expect(normalizeSpecialty('Diabetic')).toBe('Diabetology')
    expect(normalizeSpecialty('Diabetologists')).toBe('Diabetology')
    expect(normalizeSpecialty('diabetagist')).toBe('Diabetology')

    // Gastro
    expect(normalizeSpecialty('GASTRO')).toBe('Gastroenterology')
    expect(normalizeSpecialty('Gastrologist')).toBe('Gastroenterology')
    expect(normalizeSpecialty('GAS')).toBe('Gastroenterology')
    expect(normalizeSpecialty('M.D,D.M, GASTRO')).toBe('Gastroenterology')

    // Neuro
    expect(normalizeSpecialty('NEURO')).toBe('Neurology')
    expect(normalizeSpecialty('Neurologist')).toBe('Neurology')
    expect(normalizeSpecialty('NEURO SURGEN')).toBe('Neurology')

    // ENT
    expect(normalizeSpecialty('ENT')).toBe('ENT')
    expect(normalizeSpecialty('Ent')).toBe('ENT')
    expect(normalizeSpecialty('M.S,D.L.O')).toBe('ENT')
    expect(normalizeSpecialty('M.B.B.S,D.L.O')).toBe('ENT')

    // Surgery
    expect(normalizeSpecialty('SURG')).toBe('General Surgery')
    expect(normalizeSpecialty('Surgeon')).toBe('General Surgery')
    expect(normalizeSpecialty('SURGEN')).toBe('General Surgery')

    // Dermatology
    expect(normalizeSpecialty('DERMA')).toBe('Dermatology')
    expect(normalizeSpecialty('Dermatologist')).toBe('Dermatology')
    expect(normalizeSpecialty('M.D,D.V')).toBe('Dermatology')

    // Urology
    expect(normalizeSpecialty('UROLOGY')).toBe('Urology')
    expect(normalizeSpecialty('Urologist')).toBe('Urology')

    // Nephrology
    expect(normalizeSpecialty('NEPHRO')).toBe('Nephrology')
    expect(normalizeSpecialty('Nephrologist')).toBe('Nephrology')
    expect(normalizeSpecialty('Neprologist')).toBe('Nephrology')

    // Pulmonology
    expect(normalizeSpecialty('PULMO')).toBe('Pulmonology')
    expect(normalizeSpecialty('Chest Physician')).toBe('Pulmonology')
    expect(normalizeSpecialty('CHEST PHYSICIAN')).toBe('Pulmonology')

    // Psychiatry
    expect(normalizeSpecialty('PSY')).toBe('Psychiatry')
    expect(normalizeSpecialty('Psychiatrist')).toBe('Psychiatry')
    expect(normalizeSpecialty('PSYCHOLOGIST')).toBe('Psychiatry')
    expect(normalizeSpecialty('Phsycatist')).toBe('Psychiatry')

    // Dental
    expect(normalizeSpecialty('DENTAL')).toBe('Dental')
    expect(normalizeSpecialty('Dentist')).toBe('Dental')

    // Rheumatology
    expect(normalizeSpecialty('RHEUMATOLOGY')).toBe('Rheumatology')
    expect(normalizeSpecialty('Rheumatologist')).toBe('Rheumatology')

    // Endocrinology
    expect(normalizeSpecialty('Endocrinologist')).toBe('Endocrinology')
  })

  it('maps legacy General variations and unknown specialties to General Physicians', () => {
    expect(normalizeSpecialty('General')).toBe('General Physicians')
    expect(normalizeSpecialty('Physician')).toBe('General Physicians')
    expect(normalizeSpecialty('PHY')).toBe('General Physicians')
    expect(normalizeSpecialty('GP')).toBe('General Physicians')
    expect(normalizeSpecialty('M.B.B.S')).toBe('General Physicians')
    expect(normalizeSpecialty('Consultant Physician')).toBe('General Physicians')
    // Unknown or unlisted fallback
    expect(normalizeSpecialty('Cardiologist')).toBe('General Physicians')
    expect(normalizeSpecialty('Oncology')).toBe('General Physicians')
    expect(normalizeSpecialty('Pathology')).toBe('General Physicians')
    expect(normalizeSpecialty('RandomText123')).toBe('General Physicians')
  })

  it('correctly validates isStandardizedSpecialty', () => {
    expect(isStandardizedSpecialty('Orthopaedics')).toBe(true)
    expect(isStandardizedSpecialty('General Physicians')).toBe(true)
    expect(isStandardizedSpecialty('Cardiology')).toBe(false)
    expect(isStandardizedSpecialty('GP')).toBe(false)
  })
})
