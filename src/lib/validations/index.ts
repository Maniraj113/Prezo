// src/lib/validations/index.ts
import { ZodError } from 'zod'

export function formatZodError(error: ZodError): string {
  return error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ')
}

export * from './doctors'
export * from './visits'
export * from './sales'
export * from './employees'
export * from './secondary-sales'
