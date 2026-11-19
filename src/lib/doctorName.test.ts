import { describe, it, expect } from 'vitest'
import { formatDoctorName, formatDoctorNameLive, doctorNameBody, DOCTOR_NAME_START } from './doctorName'

describe('formatDoctorName (stored form)', () => {
  it.each([
    ['Arun Kumar I', 'Dr. ARUN KUMAR I'],
    ['Dr. Arun Kumar I', 'Dr. ARUN KUMAR I'],
    ['dr arun kumar i', 'Dr. ARUN KUMAR I'],
    ['DR.RAJESHWARI', 'Dr. RAJESHWARI'],
    ['DR .THIYAGU', 'Dr. THIYAGU'],
    ['Dr. Dr. Meena', 'Dr. MEENA'],
    ['Doctor Ravi P', 'Dr. RAVI P'],
    ['  Lakshmi   N  ', 'Dr. LAKSHMI N'],
    ['S.RAGAVENDRA', 'Dr. S.RAGAVENDRA'],
  ])('%s → %s', (input, expected) => expect(formatDoctorName(input)).toBe(expected))

  it('names that merely start with the letters DR keep them', () => {
    expect(formatDoctorName('Dravid')).toBe('Dr. DRAVID')
    expect(formatDoctorName('Drishti S')).toBe('Dr. DRISHTI S')
    expect(formatDoctorName('Dr. Drishti S')).toBe('Dr. DRISHTI S')
  })
  it('is stable when applied twice', () => {
    for (const n of ['Arun Kumar I', 'Dr.Dr. X', 'drishti', 'DOCTOR  A']) expect(formatDoctorName(formatDoctorName(n))).toBe(formatDoctorName(n))
  })
  it('empty stays empty; a bare "Dr." is not turned into a name', () => {
    expect(formatDoctorName('')).toBe('')
    expect(formatDoctorName(null)).toBe('')
    expect(formatDoctorName('Dr.')).toBe('Dr.')
  })
})

describe('formatDoctorNameLive (typing)', () => {
  it('the first letter brings DR. and capitals', () => {
    expect(formatDoctorNameLive('a')).toBe('Dr. A')
    expect(formatDoctorNameLive('arun')).toBe('Dr. ARUN')
  })
  it('keeps the space the person just typed', () => expect(formatDoctorNameLive('DR. ARUN ')).toBe('Dr. ARUN '))
  it('typing "Dr. Arun" by hand does not double the prefix', () => {
    // each step is the previous result plus the next key
    let v = DOCTOR_NAME_START
    for (const ch of 'Dr. Arun') v = formatDoctorNameLive(v + ch)
    expect(v).toBe('Dr. ARUN')
  })
  it('a name that starts with DR survives typing: Drishti', () => {
    let v = DOCTOR_NAME_START
    for (const ch of 'Drishti') v = formatDoctorNameLive(v + ch)
    expect(v).toBe('Dr. DRISHTI')
  })
  it('pasting a full name works', () => expect(formatDoctorNameLive('dr.arun kumar i')).toBe('Dr. ARUN KUMAR I'))
  it('the box always keeps "Dr. " in front, even when emptied', () => {
    expect(DOCTOR_NAME_START).toBe('Dr. ')
    for (const v of ['', 'DR.', 'DR. ', 'Dr.', 'dr. dr.']) expect(formatDoctorNameLive(v)).toBe('Dr. ')
  })
  it('typing from the pre-filled "Dr. " works', () => {
    let v = DOCTOR_NAME_START
    for (const ch of 'arun k') v = formatDoctorNameLive(v + ch)
    expect(v).toBe('Dr. ARUN K')
  })
})

describe('doctorNameBody', () => {
  it('is the name without Dr.', () => {
    expect(doctorNameBody('Dr. Arun K')).toBe('ARUN K')
    expect(doctorNameBody('Dr. ')).toBe('')
    expect(doctorNameBody('Dr.')).toBe('')
    expect(doctorNameBody(null)).toBe('')
    expect(doctorNameBody('Dravid')).toBe('DRAVID')
  })
})
