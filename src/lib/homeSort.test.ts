import { describe, it, expect } from 'vitest'
import { defaultHomeSort } from './homeSort'

describe('defaultHomeSort', () => {
  it('reps open on most visits', () => expect(defaultHomeSort('rep')).toBe('calls_desc'))
  it('managers open on most not met', () => expect(defaultHomeSort('ceo')).toBe('never_desc'))
  it('anyone viewing one rep opens on most visits', () => expect(defaultHomeSort('ceo', true)).toBe('calls_desc'))
})
