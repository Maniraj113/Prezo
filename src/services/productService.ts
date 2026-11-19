// src/services/productService.ts
import { createClient } from '@/lib/supabase/server'
import { Product } from '@/types/database'

/**
 * Checks whether a given division carries the unified full product portfolio
 * (e.g. Kerala, Karnataka, all-time, or global) rather than a single dedicated product line.
 * For Kerala and Karnataka, there is no separate division like Beta and Alpha,
 * so representatives and managers in those divisions access all active products.
 */
export function isAllProductsDivision(division?: string | null): boolean {
  if (!division) return true
  const norm = division.trim().toLowerCase()
  if (norm === 'all' || norm === 'kerala' || norm === 'karnataka' || norm === 'meuamor') {
    return true
  }
  // Dedicated product lines currently manufactured: 'beta' and 'alpha'.
  // Any other geographical division without a dedicated separate line carries all products.
  return norm !== 'beta' && norm !== 'alpha'
}

/**
 * Fetches all active products, sorted by high-selling status and name.
 * Enterprise-grade service wrapper for Supabase.
 */
export async function getActiveProducts(division?: string, tenantId?: string, client?: any): Promise<Product[]> {
  const supabase = client ?? (await createClient())
  
  let query = supabase
    .from('products')
    .select('id, name, division, mrp, category, is_high_selling')
    .order('is_high_selling', { ascending: false })
    .order('name', { ascending: true })

  if (tenantId) {
    query = query.eq('tenant_id', tenantId)
  }

  // Only filter by division if it is a specific dedicated product line (e.g. 'Beta' or 'Alpha').
  // For 'Kerala', 'Karnataka', 'ALL', etc., show the full product portfolio.
  if (division && !isAllProductsDivision(division)) {
    query = query.ilike('division', division.trim())
  }

  const { data, error } = await query

  if (error) {
    console.error('Error fetching products:', error)
    return []
  }

  return (data as Product[]) || []
}
