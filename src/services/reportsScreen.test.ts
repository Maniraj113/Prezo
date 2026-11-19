import { describe, it, expect } from 'vitest'
import { parseReportsParams } from './reportsScreen'

describe('parseReportsParams', () => {
  it('opens on Work details', () => expect(parseReportsParams({}).tab).toBe('work_details'))
  it('keeps the Missing tab', () => expect(parseReportsParams({ tab: 'missing_details' }).tab).toBe('missing_details'))
  it('the removed continuity tab falls back to Work details', () => expect(parseReportsParams({ tab: 'continuity_matrix' }).tab).toBe('work_details'))
})
