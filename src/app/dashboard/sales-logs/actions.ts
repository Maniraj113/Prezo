'use server'
// src/app/dashboard/sales-logs/actions.ts
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { trackEventServer, logApiMetricServer } from '@/lib/analytics-server'
import { requireActor, assertTeamAccess, doctorDivisionAllowed } from '@/lib/withAuth'
import { logSalesSchema, logBatchSalesSchema, updateSalesLogSchema } from '@/lib/validations/sales'
import { formatZodError } from '@/lib/validations'
import { todayISTStr } from '@/lib/dates'

export async function logSalesAction(rawInput: {
  doctor_id: string
  rep_id?: string
  pharmacy_name: string
  product_id: string
  quantity: number
  log_date?: string | null
}) {
  // SEC-03: Verify caller identity
  const auth = await requireActor()
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  const parseResult = logSalesSchema.safeParse(rawInput)
  if (!parseResult.success) {
    return { success: false, error: formatZodError(parseResult.error) }
  }

  const data = parseResult.data
  // SEC-03: Reps can only log under their own rep_id
  const repId = actor.role === 'rep' ? actor.employeeId : (data.rep_id || actor.employeeId)

  // Validate manager can only log for reps within their managed team
  if (actor.role !== 'admin' && actor.role !== 'ceo' && actor.role !== 'rep') {
    if (data.rep_id && data.rep_id !== actor.employeeId) {
      const hasRepAccess = await assertTeamAccess(actor, data.rep_id)
      if (!hasRepAccess) {
        return { success: false, error: 'Forbidden: You can only log sales for representatives within your managed team.' }
      }
    }
  }

  const supabase = await createClient()

  // Verify doctor is committed or partially committed and within team boundary
  const { data: docRecord } = await supabase
    .from('doctors')
    .select('id, name, converted_date, prescribing_status, assigned_rep_id, division')
    .eq('id', data.doctor_id)
    .eq('status', 'active')
    .maybeSingle()

  // Sales can only be logged against an active doctor
  if (!docRecord) {
    return { success: false, error: 'Doctor not found or inactive.' }
  }

  if (actor.role !== 'admin' && actor.role !== 'ceo') {
    if (docRecord) {
      const hasDocAccess = await assertTeamAccess(actor, docRecord.assigned_rep_id)
      if (!hasDocAccess) {
        return { success: false, error: 'Forbidden: You can only log sales for doctors assigned to your managed team.' }
      }
      if (!doctorDivisionAllowed(actor, docRecord)) {
        return { success: false, error: 'Forbidden: Doctor belongs to a different division.' }
      }
    }
  }

  // Auto-convert doctor if sales are recorded and doctor was not previously converted
  if (docRecord && !docRecord.converted_date) {
    await supabase
      .from('doctors')
      .update({
        converted_date: data.log_date || todayISTStr(),
        prescribing_status: 'committed',
        updated_at: new Date().toISOString()
      })
      .eq('id', data.doctor_id)
  }

  // Fetch product MRP to calculate total value
  const { data: product, error: productError } = await supabase
    .from('products')
    .select('mrp')
    .eq('id', data.product_id)
    .single()

  if (productError || !product) {
    console.error('Error fetching product for MRP:', productError)
    return { success: false, error: 'Failed to fetch product details for pricing.' }
  }

  const mrp = Number(product.mrp) || 0
  const quantity = Math.max(0, Number(data.quantity) || 0)
  const totalValue = quantity * mrp
  const logDate = data.log_date || todayISTStr()
  const nowStr = new Date().toISOString()

  // Insert sales log with tenant_id
  const { error: insertError } = await supabase.from('sales_logs').insert([{
    tenant_id: actor.tenantId,
    doctor_id: data.doctor_id,
    rep_id: repId,
    pharmacy_name: data.pharmacy_name.trim(),
    product_id: data.product_id,
    quantity,
    unit_price: mrp,
    total_value: totalValue,
    log_date: logDate,
    created_at: nowStr,
    updated_at: nowStr
  }])

  if (insertError) {
    console.error('Sales Logging Error:', insertError)
    return { success: false, error: insertError.message }
  }

  trackEventServer('Created Sales Log', repId, null, { doctor_id: data.doctor_id, total_value: totalValue }, '/dashboard/sales-logs').catch(() => {})
  logApiMetricServer('/api/sales/log', 'POST', 200, 95, repId, null).catch(() => {})

  revalidatePath('/dashboard/sales-logs')
  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/secondary-sales')
  revalidatePath('/dashboard')
  
  return { success: true }
}

export async function logBatchSalesAction(rawInput: {
  doctor_id: string
  rep_id?: string
  pharmacy_name: string
  pharmacy_area?: string | null
  pharmacy_contact?: string | null
  interaction_notes?: string | null
  log_date?: string | null
  items: { product_id: string; quantity: number }[]
}) {
  const auth = await requireActor()
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  const parseResult = logBatchSalesSchema.safeParse(rawInput)
  if (!parseResult.success) {
    return { success: false, error: formatZodError(parseResult.error) }
  }

  const data = parseResult.data
  const repId = actor.role === 'rep' ? actor.employeeId : (data.rep_id || actor.employeeId)

  // Validate manager can only log for reps within their managed team
  if (actor.role !== 'admin' && actor.role !== 'ceo' && actor.role !== 'rep') {
    if (data.rep_id && data.rep_id !== actor.employeeId) {
      const hasRepAccess = await assertTeamAccess(actor, data.rep_id)
      if (!hasRepAccess) {
        return { success: false, error: 'Forbidden: You can only log sales for representatives within your managed team.' }
      }
    }
  }

  const supabase = await createClient()

  // Verify doctor is committed or partially committed and within team boundary
  const { data: docRecord } = await supabase
    .from('doctors')
    .select('id, name, converted_date, prescribing_status, assigned_rep_id, division')
    .eq('id', data.doctor_id)
    .eq('status', 'active')
    .maybeSingle()

  // Sales can only be logged against an active doctor
  if (!docRecord) {
    return { success: false, error: 'Doctor not found or inactive.' }
  }

  if (actor.role !== 'admin' && actor.role !== 'ceo') {
    if (docRecord) {
      const hasDocAccess = await assertTeamAccess(actor, docRecord.assigned_rep_id)
      if (!hasDocAccess) {
        return { success: false, error: 'Forbidden: You can only log sales for doctors assigned to your managed team.' }
      }
      if (!doctorDivisionAllowed(actor, docRecord)) {
        return { success: false, error: 'Forbidden: Doctor belongs to a different division.' }
      }
    }
  }

  const validItems = data.items.filter(it => it.product_id && Number(it.quantity) > 0)
  if (validItems.length === 0) {
    return { success: false, error: 'Please enter valid product quantities.' }
  }

  // Fetch all product MRPs in one query
  const productIds = validItems.map(it => it.product_id)
  const { data: productsData, error: productsError } = await supabase
    .from('products')
    .select('id, mrp')
    .in('id', productIds)

  if (productsError || !productsData) {
    console.error('Error fetching products for batch sales:', productsError)
    return { success: false, error: 'Failed to fetch product pricing.' }
  }

  const mrpMap = new Map<string, number>()
  productsData.forEach((p) => {
    mrpMap.set(p.id, Number(p.mrp) || 0)
  })

  const logDate = data.log_date || todayISTStr()
  const nowStr = new Date().toISOString()
  let totalOrderRevenue = 0

  const rowsToInsert = validItems.map(it => {
    const unitPrice = mrpMap.get(it.product_id) || 0
    const qty = Math.max(1, Number(it.quantity) || 1)
    const lineTotal = qty * unitPrice
    totalOrderRevenue += lineTotal

    return {
      tenant_id: actor.tenantId,
      doctor_id: data.doctor_id,
      rep_id: repId,
      pharmacy_name: data.pharmacy_name.trim(),
      pharmacy_area: data.pharmacy_area?.trim() || null,
      pharmacy_contact: data.pharmacy_contact?.trim() || null,
      interaction_notes: data.interaction_notes?.trim() || null,
      product_id: it.product_id,
      quantity: qty,
      unit_price: unitPrice,
      total_value: lineTotal,
      log_date: logDate,
      created_at: nowStr,
      updated_at: nowStr
    }
  })

  const { error: insertError } = await supabase
    .from('sales_logs')
    .insert(rowsToInsert)

  if (insertError) {
    console.error('Batch Sales Logging Error:', insertError)
    return { success: false, error: insertError.message }
  }

  // Auto-convert the doctor on the first recorded sale (only after the sale is saved)
  if (docRecord && !docRecord.converted_date) {
    const { error: convertError } = await supabase
      .from('doctors')
      .update({
        converted_date: logDate,
        prescribing_status: 'committed',
        updated_at: nowStr
      })
      .eq('id', data.doctor_id)
    if (convertError) console.error('Doctor auto-convert after sale failed:', convertError)
  }

  trackEventServer('Created Batch Sales Log', repId, null, { doctor_id: data.doctor_id, total_value: totalOrderRevenue, item_count: rowsToInsert.length }, '/dashboard/sales-logs').catch(() => {})
  logApiMetricServer('/api/sales/batch-log', 'POST', 200, 110, repId, null).catch(() => {})

  revalidatePath('/dashboard/sales-logs')
  revalidatePath('/dashboard')

  return { success: true, count: rowsToInsert.length, totalValue: totalOrderRevenue }
}

export async function deleteSalesAction(id: string) {
  const auth = await requireActor()
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  const supabase = await createClient()

  // Team and ownership check: Verify caller has permission to delete this sales log
  const { data: existingLog } = await supabase
    .from('sales_logs')
    .select('id, rep_id')
    .eq('id', id)
    .single()

  if (!existingLog) {
    return { success: false, error: 'Sales log record not found.' }
  }

  const hasAccess = await assertTeamAccess(actor, existingLog.rep_id)
  if (!hasAccess) {
    return { success: false, error: 'Access denied. You can only delete sales logs for representatives within your managed team.' }
  }

  const { error } = await supabase
    .from('sales_logs')
    .delete()
    .eq('id', id)

  if (error) {
    console.error('Sales Delete Error:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/dashboard/sales-logs')
  revalidatePath('/dashboard')

  return { success: true }
}

/**
 * Edit one recorded sale (doctor sales log): quantity, pharmacy and date.
 * The unit price stays as recorded; the total is recalculated.
 */
export async function updateSalesLogAction(rawInput: {
  id: string
  quantity: number
  pharmacy_name: string
  log_date: string
}) {
  const auth = await requireActor()
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  const parsed = updateSalesLogSchema.safeParse(rawInput)
  if (!parsed.success) {
    return { success: false, error: formatZodError(parsed.error) }
  }
  const input = parsed.data

  const supabase = await createClient()
  const { data: existingLog } = await supabase
    .from('sales_logs')
    .select('id, rep_id, unit_price')
    .eq('id', input.id)
    .maybeSingle()

  if (!existingLog) {
    return { success: false, error: 'Sales record not found.' }
  }

  const hasAccess = await assertTeamAccess(actor, existingLog.rep_id)
  if (!hasAccess) {
    return { success: false, error: 'Access denied. You can only edit sales for your own team.' }
  }

  const unitPrice = Number(existingLog.unit_price) || 0
  const totalValue = Math.round(input.quantity * unitPrice * 100) / 100
  const { data: updated, error } = await supabase
    .from('sales_logs')
    .update({
      quantity: input.quantity,
      pharmacy_name: input.pharmacy_name.trim(),
      log_date: input.log_date,
      total_value: totalValue,
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.id)
    .select('id, quantity, pharmacy_name, log_date, unit_price, total_value')
    .maybeSingle()

  if (error) {
    console.error('Sales Update Error:', error)
    return { success: false, error: error.message }
  }

  trackEventServer('Edited Sales Log', actor.employeeId, actor.role, { id: input.id, total_value: totalValue }, '/dashboard/doctors').catch(() => {})

  revalidatePath('/dashboard/sales-logs')
  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard')

  return { success: true, sale: updated }
}
