// src/lib/__tests/validations.test.ts
import { describe, it, expect } from 'vitest'
import { onboardDoctorSchema, logVisitSchema, logSalesSchema, createEmployeeSchema } from '../validations'

describe('Server Action Zod Validation Schemas (SEC-13 Hardening)', () => {
  describe('Doctor Validation Schema', () => {
    it('accepts valid doctor creation payload', () => {
      const validPayload = {
        name: 'Dr. Sarah Connor',
        specialty: 'Cardiology',
        clinic_name: 'City Care Hospital',
        city: 'Chennai',
        area: 'Anna Nagar',
        phone: '9876543210',
        priority: 'A' as const,
        division: 'Beta'
      }
      const parsed = onboardDoctorSchema.safeParse(validPayload)
      expect(parsed.success).toBe(true)
    })

    it('rejects payload with doctor name shorter than 2 characters', () => {
      const invalidPayload = {
        name: 'D',
        priority: 'A' as const,
        division: 'Beta'
      }
      const parsed = onboardDoctorSchema.safeParse(invalidPayload)
      expect(parsed.success).toBe(false)
    })
  })

  describe('Visit Validation Schema', () => {
    it('accepts valid visit payload', () => {
      const validVisit = {
        doctor_id: '123e4567-e89b-12d3-a456-426614174000',
        reaction: 'interested' as const,
        follow_up_days: 7,
        committed: true,
        products_pushed: ['prod-1', 'prod-2']
      }
      const parsed = logVisitSchema.safeParse(validVisit)
      expect(parsed.success).toBe(true)
    })

    it('accepts every reaction the Log Visit modal can send', () => {
      for (const reaction of ['interested', 'neutral', 'resistant'] as const) {
        const parsed = logVisitSchema.safeParse({
          doctor_id: '123e4567-e89b-12d3-a456-426614174000',
          reaction,
          follow_up_days: 14,
        })
        expect(parsed.success).toBe(true)
      }
    })

    it('rejects reactions outside the VisitReaction type', () => {
      const parsed = logVisitSchema.safeParse({
        doctor_id: '123e4567-e89b-12d3-a456-426614174000',
        reaction: 'positive',
        follow_up_days: 14,
      })
      expect(parsed.success).toBe(false)
    })

    it('rejects visit with invalid UUID format', () => {
      const invalidVisit = {
        doctor_id: 'not-a-valid-uuid',
        reaction: 'interested' as const,
        follow_up_days: 7
      }
      const parsed = logVisitSchema.safeParse(invalidVisit)
      expect(parsed.success).toBe(false)
    })
  })

  describe('Sales Log Validation Schema', () => {
    it('validates positive sales quantities and valid UUIDs', () => {
      const validSale = {
        doctor_id: '123e4567-e89b-12d3-a456-426614174000',
        product_id: '123e4567-e89b-12d3-a456-426614174002',
        pharmacy_name: 'Apollo Pharmacy',
        quantity: 10,
        log_date: '2026-10-26'
      }
      const parsed = logSalesSchema.safeParse(validSale)
      expect(parsed.success).toBe(true)
    })

    it('rejects zero or negative sales quantities', () => {
      const invalidSale = {
        doctor_id: '123e4567-e89b-12d3-a456-426614174000',
        product_id: '123e4567-e89b-12d3-a456-426614174002',
        pharmacy_name: 'Apollo Pharmacy',
        quantity: 0
      }
      const parsed = logSalesSchema.safeParse(invalidSale)
      expect(parsed.success).toBe(false)
    })
  })

  describe('Employee Validation Schema', () => {
    it('validates roles and email format', () => {
      const validEmployee = {
        name: 'John Doe',
        email: 'john.doe@tetraedge.com',
        role: 'rep' as const,
        division: 'Alpha',
        headquarters: 'Chennai Central'
      }
      const parsed = createEmployeeSchema.safeParse(validEmployee)
      expect(parsed.success).toBe(true)
    })

    it('rejects invalid email formats', () => {
      const invalidEmployee = {
        name: 'John Doe',
        email: 'not-an-email',
        role: 'rep' as const,
        division: 'Alpha'
      }
      const parsed = createEmployeeSchema.safeParse(invalidEmployee)
      expect(parsed.success).toBe(false)
    })
  })
})

describe('visit personal touch and pharmacy details', () => {
  it('accepts personal updates and rejects malformed dates', async () => {
    const { logVisitSchema } = await import('../validations/visits')
    const base = { doctor_id: '11111111-1111-4111-8111-111111111111', reaction: 'interested', follow_up_days: 14 }
    expect(logVisitSchema.safeParse({ ...base, doctor_updates: { dob: '1975-11-02', anniversary: null, behavior_notes: 'Prefers mornings' } }).success).toBe(true)
    expect(logVisitSchema.safeParse({ ...base, doctor_updates: { dob: '02/11/1975' } }).success).toBe(false)
  })

  it('accepts optional pharmacy area, contact and interaction notes on batch sales', async () => {
    const { logBatchSalesSchema } = await import('../validations/sales')
    const base = {
      doctor_id: '11111111-1111-4111-8111-111111111111', pharmacy_name: 'Apollo',
      items: [{ product_id: '22222222-2222-4222-8222-222222222222', quantity: 2 }],
    }
    expect(logBatchSalesSchema.safeParse(base).success).toBe(true)
    expect(logBatchSalesSchema.safeParse({ ...base, pharmacy_area: 'Anna Nagar', pharmacy_contact: '9876543210', interaction_notes: 'Stock low' }).success).toBe(true)
    expect(logBatchSalesSchema.safeParse({ ...base, interaction_notes: 'x'.repeat(1001) }).success).toBe(false)
  })

  it('accepts seeded Beta product UUIDs with zeros in version group (a1000001-...)', async () => {
    const { logBatchSalesSchema, logSalesSchema, batchSalesItemSchema } = await import('../validations/sales')
    const paceId = 'a1000001-0000-0000-0000-000000000016'
    expect(batchSalesItemSchema.safeParse({ product_id: paceId, quantity: 5 }).success).toBe(true)
    expect(logSalesSchema.safeParse({
      doctor_id: '11111111-1111-4111-8111-111111111111',
      pharmacy_name: 'City Meds',
      product_id: paceId,
      quantity: 3
    }).success).toBe(true)
  })
})
