// mcp-server/index.js
// MeuAmor Field Intelligence MCP Server v3.0
// ─────────────────────────────────────────────────────────────
// Transport 1: SSE  → /sse               (Claude Desktop, Cursor)
// Transport 2: REST → /api/tools/:name   (ChatGPT Custom Actions + CEO HTML)
// Transport 3: Meta → /openapi.json      (OpenAPI schema for ChatGPT config)
// Serves CEO UI  → /                     (ceo_ai_assistant.html)
// ─────────────────────────────────────────────────────────────

import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { z } from 'zod';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─── Supabase Config ──────────────────────────────────────────
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://fsucejexfigcaohbfwli.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY     || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZzdWNlamV4ZmlnY2FvaGJmd2xpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NzYzNDQzNCwiZXhwIjoyMDkzMjEwNDM0fQ.o6ZPX1etgY1gANFC97AIYsrTtmdHlhp-vd5O6WyVoOA';

// ─── Supabase Paginated Fetch ──────────────────────────────────
async function fetchAll(table, selectStr = '*', filters = []) {
  let allRows = [], offset = 0;
  const limit = 1000;
  while (true) {
    let url = `${SUPABASE_URL}/rest/v1/${table}?select=${encodeURIComponent(selectStr)}&limit=${limit}&offset=${offset}&order=created_at.desc`;
    for (const f of filters) url += `&${f}`;
    const res = await fetch(url, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, Accept: 'application/json' }
    });
    if (!res.ok) break;
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) break;
    allRows = allRows.concat(data);
    if (data.length < limit) break;
    offset += limit;
  }
  return allRows;
}

// ─── Helpers ──────────────────────────────────────────────────
const todayISO   = () => new Date().toISOString().split('T')[0];
const daysAgoISO = (n) => new Date(Date.now() - n * 86400000).toISOString();
const formatINR  = (v) => `\u20b9${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const pct        = (num, den) => den > 0 ? `${Math.round((num / den) * 100)}%` : '0%';

// ═══════════════════════════════════════════════════════════════
// TOOL HANDLER FUNCTIONS
// These are pure async functions — shared by both MCP SSE and REST adapter.
// ═══════════════════════════════════════════════════════════════

// ── Tool 1: Daily Briefing ────────────────────────────────────
async function handle_get_daily_briefing() {
  const today        = todayISO();
  const yesterday    = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const sevenDaysAgo = daysAgoISO(7);
  const monthStart   = today.slice(0, 7) + '-01';

  const [visits, doctors, employees, salesLogs] = await Promise.all([
    fetchAll('visits',    'id,doctor_id,rep_id,visit_date,committed,reaction,created_at'),
    fetchAll('doctors',   'id,name,priority,status,follow_up_date,assigned_rep_id,city,division'),
    fetchAll('employees', 'id,name,role,territory,division,status'),
    fetchAll('sales_logs','id,rep_id,total_value,log_date,created_at'),
  ]);

  const visitsToday     = visits.filter(v => (v.visit_date || v.created_at || '').startsWith(today));
  const visitsYesterday = visits.filter(v => (v.visit_date || v.created_at || '').startsWith(yesterday));
  const visits7d        = visits.filter(v => (v.created_at || '') >= sevenDaysAgo);
  const activeDoctors   = doctors.filter(d => d.status === 'active');
  const activeReps      = employees.filter(e => e.role === 'rep' && e.status === 'active');

  const recentlyVisitedIds = new Set(visits7d.map(v => v.doctor_id));
  const overdueFollowups   = activeDoctors.filter(
    d => d.follow_up_date && d.follow_up_date < today && !recentlyVisitedIds.has(d.id)
  );

  const salesThisMonth   = salesLogs.filter(s => (s.log_date || s.created_at || '') >= monthStart);
  const revenueThisMonth = salesThisMonth.reduce((s, r) => s + Number(r.total_value || 0), 0);

  const repVisitCounts = {};
  visitsToday.forEach(v => { repVisitCounts[v.rep_id] = (repVisitCounts[v.rep_id] || 0) + 1; });
  const repMap = Object.fromEntries(employees.map(e => [e.id, e.name]));

  const topRepsToday = Object.entries(repVisitCounts)
    .map(([id, cnt]) => ({ name: repMap[id] || id, visits: cnt }))
    .sort((a, b) => b.visits - a.visits).slice(0, 5);

  const repsWithVisitToday = new Set(visitsToday.map(v => v.rep_id));
  const repsZeroToday = activeReps
    .filter(r => !repsWithVisitToday.has(r.id))
    .map(r => ({ name: r.name, territory: r.territory, division: r.division }));

  const visitedIn30d = new Set(
    visits.filter(v => (v.created_at || '') >= daysAgoISO(30)).map(v => v.doctor_id)
  );

  return {
    briefing_date: today,
    field_activity: {
      visits_today:                visitsToday.length,
      visits_yesterday:            visitsYesterday.length,
      change_vs_yesterday:         visitsToday.length - visitsYesterday.length,
      top_reps_today:              topRepsToday,
      reps_with_zero_visits_today: repsZeroToday,
    },
    follow_up_compliance: {
      overdue_count:       overdueFollowups.length,
      priority_a_overdue:  overdueFollowups.filter(d => d.priority === 'A').length,
      overdue_sample:      overdueFollowups.slice(0, 5).map(d => ({
        doctor:       d.name,
        priority:     d.priority,
        city:         d.city,
        overdue_since: d.follow_up_date,
        days_overdue:  Math.floor((Date.now() - new Date(d.follow_up_date).getTime()) / 86400000),
      })),
    },
    revenue_snapshot: {
      this_month:        formatINR(revenueThisMonth),
      this_month_raw_inr: revenueThisMonth,
    },
    doctor_health: {
      total_active_doctors: activeDoctors.length,
      total_active_reps:    activeReps.length,
      cold_doctors_30d:     activeDoctors.filter(d => !visitedIn30d.has(d.id)).length,
    },
  };
}

// ── Tool 2: Planned vs Actual ─────────────────────────────────
async function handle_get_planned_vs_actual({ days = 30, division } = {}) {
  const since = daysAgoISO(days).split('T')[0];
  const today = todayISO();

  const doctorFilters = [`follow_up_date=gte.${since}`, `follow_up_date=lte.${today}`, 'status=eq.active'];
  if (division) doctorFilters.push(`division=eq.${encodeURIComponent(division)}`);

  const [doctors, visits, employees] = await Promise.all([
    fetchAll('doctors',   'id,name,priority,follow_up_date,assigned_rep_id,city,division', doctorFilters),
    fetchAll('visits',    'id,doctor_id,rep_id,visit_date,committed,created_at', [`created_at=gte.${since}T00:00:00`]),
    fetchAll('employees', 'id,name,role,territory,division'),
  ]);

  const empMap         = Object.fromEntries(employees.map(e => [e.id, e]));
  const WINDOW_DAYS    = 3;
  const visitsByDoctor = {};
  visits.forEach(v => {
    if (!visitsByDoctor[v.doctor_id]) visitsByDoctor[v.doctor_id] = [];
    visitsByDoctor[v.doctor_id].push(v);
  });

  const repStats = {}, drilldown = [];

  for (const doc of doctors) {
    const plannedTs  = new Date(doc.follow_up_date).getTime();
    const docVisits  = visitsByDoctor[doc.id] || [];
    let closestVisit = null, minGap = Infinity;

    for (const v of docVisits) {
      const vDate = (v.visit_date || v.created_at).split('T')[0];
      const gap   = Math.abs(new Date(vDate).getTime() - plannedTs) / 86400000;
      if (gap < minGap) { minGap = gap; closestVisit = v; }
    }

    const status = !closestVisit ? 'MISSED' : minGap <= WINDOW_DAYS ? 'ON_TIME' : 'LATE';
    const rep    = empMap[doc.assigned_rep_id];
    if (!rep) continue;

    if (!repStats[rep.id]) repStats[rep.id] = { rep: rep.name, territory: rep.territory, division: rep.division, planned: 0, on_time: 0, late: 0, missed: 0 };
    repStats[rep.id].planned++;
    if (status === 'ON_TIME') repStats[rep.id].on_time++;
    else if (status === 'LATE') repStats[rep.id].late++;
    else repStats[rep.id].missed++;

    drilldown.push({
      doctor:            doc.name, priority: doc.priority, city: doc.city,
      planned_date:      doc.follow_up_date,
      actual_visit_date: closestVisit ? (closestVisit.visit_date || closestVisit.created_at).split('T')[0] : null,
      gap_days:          closestVisit ? Math.round(minGap) : null,
      status, rep: rep.name, division: doc.division,
    });
  }

  const repLeaders = Object.values(repStats)
    .map(r => ({ ...r, compliance_rate: pct(r.on_time, r.planned) }))
    .sort((a, b) => (b.on_time / (b.planned || 1)) - (a.on_time / (a.planned || 1)));

  const totalOnTime = drilldown.filter(d => d.status === 'ON_TIME').length;
  const totalMissed = drilldown.filter(d => d.status === 'MISSED').length;

  return {
    window_days:             days,
    overall_compliance_rate: pct(totalOnTime, doctors.length),
    summary: { total_planned: doctors.length, on_time: totalOnTime, late: drilldown.filter(d => d.status === 'LATE').length, missed: totalMissed },
    rep_compliance_leaderboard: repLeaders,
    missed_visits_sample:       drilldown.filter(d => d.status === 'MISSED').slice(0, 10),
  };
}

// ── Tool 3: Rep Leaderboard ───────────────────────────────────
async function handle_get_rep_leaderboard({ days = 30, division } = {}) {
  const since = daysAgoISO(days);
  const [visits, employees, salesLogs] = await Promise.all([
    fetchAll('visits',    'id,rep_id,committed,reaction,created_at,visit_date'),
    fetchAll('employees', 'id,name,role,territory,division,status'),
    fetchAll('sales_logs','id,rep_id,total_value,created_at'),
  ]);

  const vp = visits.filter(v => (v.created_at || '') >= since);
  const sp = salesLogs.filter(s => (s.created_at || '') >= since);
  let reps = employees.filter(e => e.role === 'rep' && e.status === 'active');
  if (division) reps = reps.filter(r => r.division === division);

  const board = reps.map(rep => {
    const rv      = vp.filter(v => v.rep_id === rep.id);
    const rs      = sp.filter(s => s.rep_id === rep.id);
    const revenue = rs.reduce((s, r) => s + Number(r.total_value || 0), 0);
    return {
      name: rep.name, territory: rep.territory, division: rep.division,
      visits: rv.length,
      commitments: rv.filter(v => v.committed).length,
      conversion:  pct(rv.filter(v => v.committed).length, rv.length),
      revenue_fmt: formatINR(revenue), revenue_inr: revenue,
      interested:  rv.filter(v => v.reaction === 'interested').length,
      resistant:   rv.filter(v => v.reaction === 'resistant').length,
    };
  }).sort((a, b) => b.visits - a.visits);

  return { period_days: days, total_reps: board.length, leaderboard: board };
}

// ── Tool 4: Overdue Follow-ups ────────────────────────────────
async function handle_get_overdue_followups({ overdue_days = 0, priority, division } = {}) {
  const today = todayISO();
  const cutoff = daysAgoISO(7).split('T')[0];
  const overdueThreshold = overdue_days > 0
    ? new Date(Date.now() - overdue_days * 86400000).toISOString().split('T')[0]
    : today;

  const [doctors, visits, employees] = await Promise.all([
    fetchAll('doctors',   'id,name,priority,follow_up_date,assigned_rep_id,city,area,specialty,division', ['status=eq.active', `follow_up_date=lte.${overdueThreshold}`]),
    fetchAll('visits',    'id,doctor_id,created_at', [`created_at=gte.${cutoff}T00:00:00`]),
    fetchAll('employees', 'id,name,territory,division'),
  ]);

  const recentlyVisited = new Set(visits.map(v => v.doctor_id));
  const empMap          = Object.fromEntries(employees.map(e => [e.id, e]));
  const priorityOrder   = { A: 0, B: 1, C: 2 };

  let overdue = doctors.filter(d => !recentlyVisited.has(d.id));
  if (priority) overdue = overdue.filter(d => d.priority === priority);
  if (division) overdue = overdue.filter(d => d.division === division);
  overdue.sort((a, b) => {
    const pDiff = (priorityOrder[a.priority] || 2) - (priorityOrder[b.priority] || 2);
    return pDiff !== 0 ? pDiff : ((a.follow_up_date || '') < (b.follow_up_date || '') ? -1 : 1);
  });

  const byPriority = { A: 0, B: 0, C: 0 };
  overdue.forEach(d => { byPriority[d.priority] = (byPriority[d.priority] || 0) + 1; });

  return {
    total_overdue: overdue.length,
    by_priority:   byPriority,
    urgency_note:  `${byPriority.A} Priority-A doctors not visited recently — immediate action required.`,
    overdue_doctors: overdue.slice(0, 25).map(d => ({
      name: d.name, priority: d.priority, specialty: d.specialty,
      city: d.city, area: d.area, division: d.division,
      planned_date: d.follow_up_date,
      days_overdue: Math.floor((Date.now() - new Date(d.follow_up_date).getTime()) / 86400000),
      assigned_rep: empMap[d.assigned_rep_id]?.name || 'Unassigned',
    })),
  };
}

// ── Tool 5: Sales Revenue ─────────────────────────────────────
async function handle_get_sales_revenue({ days = 30, division } = {}) {
  const since = daysAgoISO(days);
  const [salesLogs, products, employees] = await Promise.all([
    fetchAll('sales_logs','id,rep_id,doctor_id,product_id,pharmacy_name,quantity,unit_price,total_value,log_date,created_at'),
    fetchAll('products',  'id,name,category'),
    fetchAll('employees', 'id,name,division,territory'),
  ]);

  let logs = salesLogs.filter(s => (s.log_date || s.created_at || '') >= since.split('T')[0]);
  const prodMap = Object.fromEntries(products.map(p => [p.id, p]));
  const empMap  = Object.fromEntries(employees.map(e => [e.id, e]));
  if (division) {
    const divRepIds = new Set(employees.filter(e => e.division === division).map(e => e.id));
    logs = logs.filter(s => divRepIds.has(s.rep_id));
  }

  const totalRevenue = logs.reduce((s, r) => s + Number(r.total_value || 0), 0);
  const byProduct = {}, byRep = {};

  logs.forEach(s => {
    const prod = prodMap[s.product_id];
    const pk   = prod?.name || 'Unknown';
    if (!byProduct[pk]) byProduct[pk] = { product: pk, category: prod?.category, revenue: 0, units: 0 };
    byProduct[pk].revenue += Number(s.total_value || 0);
    byProduct[pk].units   += Number(s.quantity    || 0);

    const rep = empMap[s.rep_id];
    const rk  = rep?.name || 'Unknown';
    if (!byRep[rk]) byRep[rk] = { rep: rk, division: rep?.division, revenue: 0, transactions: 0 };
    byRep[rk].revenue      += Number(s.total_value || 0);
    byRep[rk].transactions += 1;
  });

  return {
    period_days: days, total_revenue: formatINR(totalRevenue), total_revenue_inr: totalRevenue,
    total_transactions: logs.length,
    top_products: Object.values(byProduct).sort((a, b) => b.revenue - a.revenue).slice(0, 10)
      .map(p => ({ ...p, revenue_fmt: formatINR(p.revenue) })),
    top_reps: Object.values(byRep).sort((a, b) => b.revenue - a.revenue).slice(0, 10)
      .map(r => ({ ...r, revenue_fmt: formatINR(r.revenue) })),
  };
}

// ── Tool 6: Commitment Funnel ─────────────────────────────────
async function handle_get_commitment_funnel({ days = 30 } = {}) {
  const since = daysAgoISO(days);
  const [visits, salesLogs] = await Promise.all([
    fetchAll('visits',    'id,doctor_id,rep_id,committed,reaction,created_at'),
    fetchAll('sales_logs','id,doctor_id,rep_id,total_value,created_at'),
  ]);

  const vp  = visits.filter(v => (v.created_at || '') >= since);
  const sp  = salesLogs.filter(s => (s.created_at || '') >= since);
  const com = vp.filter(v => v.committed);
  const doctorsWithSales = new Set(sp.map(s => s.doctor_id));

  return {
    period_days: days,
    funnel: {
      total_visits:       vp.length,
      interested:         vp.filter(v => v.reaction === 'interested').length,
      neutral:            vp.filter(v => v.reaction === 'neutral').length,
      resistant:          vp.filter(v => v.reaction === 'resistant').length,
      committed:          com.length,
      commitment_rate:    pct(com.length, vp.length),
      committed_with_sale:    com.filter(v => doctorsWithSales.has(v.doctor_id)).length,
      sale_conversion_rate:   pct(com.filter(v => doctorsWithSales.has(v.doctor_id)).length, com.length),
      total_revenue:      formatINR(sp.reduce((s, r) => s + Number(r.total_value || 0), 0)),
    },
    interpretation: `Of ${vp.length} visits in ${days} days, ${com.length} doctors committed (${pct(com.length, vp.length)}). ${com.filter(v => doctorsWithSales.has(v.doctor_id)).length} of those generated tracked pharmacy sales.`,
  };
}

// ── Tool 7: Unvisited Doctors ─────────────────────────────────
async function handle_get_unvisited_doctors({ days = 30, priority, division } = {}) {
  const since = daysAgoISO(days);
  const priorityOrder = { A: 0, B: 1, C: 2 };

  const [doctors, visits, employees] = await Promise.all([
    fetchAll('doctors',   'id,name,priority,specialty,city,area,assigned_rep_id,follow_up_date,division', ['status=eq.active']),
    fetchAll('visits',    'id,doctor_id,created_at', [`created_at=gte.${since}`]),
    fetchAll('employees', 'id,name,territory,division'),
  ]);

  const visitedIds = new Set(visits.map(v => v.doctor_id));
  const empMap     = Object.fromEntries(employees.map(e => [e.id, e]));
  let cold = doctors.filter(d => !visitedIds.has(d.id));
  if (priority) cold = cold.filter(d => d.priority === priority);
  if (division) cold = cold.filter(d => d.division === division);
  cold.sort((a, b) => (priorityOrder[a.priority] || 2) - (priorityOrder[b.priority] || 2));

  return {
    threshold_days: days,
    total_cold_doctors: cold.length,
    by_priority: { A: cold.filter(d => d.priority === 'A').length, B: cold.filter(d => d.priority === 'B').length, C: cold.filter(d => d.priority === 'C').length },
    cold_doctors: cold.slice(0, 20).map(d => ({
      name: d.name, priority: d.priority, specialty: d.specialty,
      city: d.city, area: d.area, division: d.division,
      follow_up_date: d.follow_up_date,
      assigned_rep: empMap[d.assigned_rep_id]?.name || 'Unassigned',
    })),
  };
}

// ── Tool 8: Product Performance ───────────────────────────────
async function handle_get_product_performance({ days = 30 } = {}) {
  const since = daysAgoISO(days);
  const [visits, salesLogs, products] = await Promise.all([
    fetchAll('visits',    'id,products_pushed,committed_product_ids,reaction,created_at'),
    fetchAll('sales_logs','id,product_id,quantity,total_value,created_at'),
    fetchAll('products',  'id,name,category,mrp,is_high_selling'),
  ]);

  const vp = visits.filter(v => (v.created_at || '') >= since);
  const sp = salesLogs.filter(s => (s.created_at || '') >= since);
  const stats = {};
  products.forEach(p => { stats[p.id] = { name: p.name, category: p.category, is_high_selling: p.is_high_selling, push_count: 0, committed_count: 0, sales_units: 0, sales_revenue: 0 }; });

  vp.forEach(v => {
    (v.products_pushed       || []).forEach(pid => { if (stats[pid]) stats[pid].push_count++; });
    (v.committed_product_ids || []).forEach(pid => { if (stats[pid]) stats[pid].committed_count++; });
  });
  sp.forEach(s => {
    if (stats[s.product_id]) {
      stats[s.product_id].sales_units   += Number(s.quantity    || 0);
      stats[s.product_id].sales_revenue += Number(s.total_value || 0);
    }
  });

  return {
    period_days: days,
    products: Object.values(stats).filter(p => p.push_count > 0 || p.sales_revenue > 0)
      .sort((a, b) => b.push_count - a.push_count)
      .map(p => ({ ...p, commitment_rate: pct(p.committed_count, p.push_count), sales_revenue_fmt: formatINR(p.sales_revenue) })),
  };
}

// ── Tool 9: Territory Heatmap ─────────────────────────────────
async function handle_get_territory_heatmap({ days = 30 } = {}) {
  const since = daysAgoISO(days);
  const [visits, employees, salesLogs] = await Promise.all([
    fetchAll('visits',    'id,rep_id,committed,created_at'),
    fetchAll('employees', 'id,name,role,territory,division,status'),
    fetchAll('sales_logs','id,rep_id,total_value,created_at'),
  ]);

  const vp = visits.filter(v => (v.created_at || '') >= since);
  const sp = salesLogs.filter(s => (s.created_at || '') >= since);
  const empMap = Object.fromEntries(employees.map(e => [e.id, e]));
  const tStats = {}, dStats = {};

  employees.forEach(e => {
    const t = e.territory || 'Unassigned';
    const d = e.division  || 'Unassigned';
    if (!tStats[t]) tStats[t] = { territory: t, reps: 0, visits: 0, commitments: 0, revenue: 0 };
    if (!dStats[d]) dStats[d] = { division:  d, reps: 0, visits: 0, commitments: 0, revenue: 0 };
    if (e.role === 'rep') { tStats[t].reps++; dStats[d].reps++; }
  });

  vp.forEach(v => {
    const rep = empMap[v.rep_id]; if (!rep) return;
    const t = rep.territory || 'Unassigned';
    const d = rep.division  || 'Unassigned';
    if (tStats[t]) { tStats[t].visits++; if (v.committed) tStats[t].commitments++; }
    if (dStats[d]) { dStats[d].visits++; if (v.committed) dStats[d].commitments++; }
  });
  sp.forEach(s => {
    const rep = empMap[s.rep_id]; if (!rep) return;
    const t = rep.territory || 'Unassigned';
    const d = rep.division  || 'Unassigned';
    if (tStats[t]) tStats[t].revenue += Number(s.total_value || 0);
    if (dStats[d]) dStats[d].revenue += Number(s.total_value || 0);
  });

  return {
    period_days:  days,
    by_territory: Object.values(tStats).sort((a, b) => b.visits - a.visits).map(t => ({ ...t, revenue_fmt: formatINR(t.revenue) })),
    by_division:  Object.values(dStats).sort((a, b) => b.visits - a.visits).map(d => ({ ...d, revenue_fmt: formatINR(d.revenue) })),
  };
}

// ═══════════════════════════════════════════════════════════════
// HANDLER REGISTRY — single source of truth for both SSE & REST
// ═══════════════════════════════════════════════════════════════
const HANDLERS = {
  get_daily_briefing:      (p) => handle_get_daily_briefing(p),
  get_planned_vs_actual:   (p) => handle_get_planned_vs_actual(p),
  get_rep_leaderboard:     (p) => handle_get_rep_leaderboard(p),
  get_overdue_followups:   (p) => handle_get_overdue_followups(p),
  get_sales_revenue:       (p) => handle_get_sales_revenue(p),
  get_commitment_funnel:   (p) => handle_get_commitment_funnel(p),
  get_unvisited_doctors:   (p) => handle_get_unvisited_doctors(p),
  get_product_performance: (p) => handle_get_product_performance(p),
  get_territory_heatmap:   (p) => handle_get_territory_heatmap(p),
};

const TOOLS_META = [
  { name: 'get_daily_briefing',      description: 'Executive morning briefing: visits today vs yesterday, overdue follow-ups, top reps, inactive reps, and revenue snapshot.',          schema: {} },
  { name: 'get_planned_vs_actual',   description: 'Rep compliance: planned visit dates (doctors.follow_up_date) vs actual visits. Returns compliance rate and missed visits per rep.',  schema: { days: z.number().optional().default(30), division: z.string().optional() } },
  { name: 'get_rep_leaderboard',     description: 'Rep performance leaderboard by visits, commitments, and revenue.',                                                                   schema: { days: z.number().optional().default(30), division: z.string().optional() } },
  { name: 'get_overdue_followups',   description: 'Doctors with overdue follow-up dates and no recent visit. Sorted by priority A→B→C.',                                               schema: { overdue_days: z.number().optional().default(0), priority: z.enum(['A','B','C']).optional(), division: z.string().optional() } },
  { name: 'get_sales_revenue',       description: 'Sales revenue by period: total INR, top products, top reps by revenue.',                                                            schema: { days: z.number().optional().default(30), division: z.string().optional() } },
  { name: 'get_commitment_funnel',   description: 'Pipeline funnel: visits → commitments → sales with conversion rates.',                                                              schema: { days: z.number().optional().default(30) } },
  { name: 'get_unvisited_doctors',   description: 'Doctors with no visit in N days, sorted by priority A→B→C.',                                                                        schema: { days: z.number().optional().default(30), priority: z.enum(['A','B','C']).optional(), division: z.string().optional() } },
  { name: 'get_product_performance', description: 'Product push frequency, commitment rates, and sales units/revenue.',                                                                 schema: { days: z.number().optional().default(30) } },
  { name: 'get_territory_heatmap',   description: 'Territory and division heatmap: visits, commitments, revenue.',                                                                      schema: { days: z.number().optional().default(30) } },
];

// ═══════════════════════════════════════════════════════════════
// MCP SERVER — Register all tools for SSE transport
// ═══════════════════════════════════════════════════════════════
const mcp = new McpServer({ name: 'meuamor-fis', version: '3.0.0' });

TOOLS_META.forEach(({ name, description, schema }) => {
  mcp.tool(name, description, schema, async (params) => {
    const data = await HANDLERS[name](params);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  });
});

// ═══════════════════════════════════════════════════════════════
// EXPRESS APP
// ═══════════════════════════════════════════════════════════════
const app = express();
app.use(express.json());
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', '*');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// ── Health ─────────────────────────────────────────────────────
app.get('/health', (_req, res) => res.send('OK'));

// ── CEO HTML UI at root ────────────────────────────────────────
app.get('/', (_req, res) => {
  const htmlPath = path.join(__dirname, 'ceo_ai_assistant.html');
  if (fs.existsSync(htmlPath)) res.sendFile(htmlPath);
  else res.json({ status: 'MeuAmor MCP Server v3.0', endpoints: ['/sse', '/api/tools/:name', '/openapi.json'] });
});

// ── SSE Transport (Claude Desktop / Cursor) ────────────────────
const sseTransports = {};

app.get('/sse', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  const transport = new SSEServerTransport('/messages', res);
  sseTransports[transport.sessionId] = transport;
  res.on('close', () => delete sseTransports[transport.sessionId]);
  await mcp.connect(transport);
});

app.post('/messages', async (req, res) => {
  const transport = sseTransports[req.query.sessionId];
  if (!transport) return res.status(404).json({ error: 'Session not found' });
  await transport.handlePostMessage(req, res, req.body);
});

// ── REST Adapter (ChatGPT / CEO HTML UI) — calls handlers directly ─
app.post('/api/tools/:name', async (req, res) => {
  const name    = req.params.name;
  const handler = HANDLERS[name];
  if (!handler) return res.status(404).json({ error: `Unknown tool: ${name}` });
  try {
    const data = await handler(req.body || {});
    // Return in MCP-compatible envelope so the HTML UI can parse either format
    return res.json({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] });
  } catch (err) {
    console.error(`[${name}]`, err.message);
    return res.status(500).json({ error: err.message });
  }
});

// ── Tool Discovery ─────────────────────────────────────────────
app.get('/api/tools', (_req, res) => {
  res.json({ tools: TOOLS_META.map(t => ({ name: t.name, endpoint: `/api/tools/${t.name}` })) });
});

// ── OpenAPI Schema ─────────────────────────────────────────────
app.get('/openapi.json', (req, res) => {
  const host = req.get('host') || 'meu-amor-mcp-service-968053831621.asia-south1.run.app';
  const protocol = req.protocol || 'https';
  const BASE = process.env.BASE_URL || `${protocol}://${host}`;
  const paramTypeMap = { days: 'number', overdue_days: 'number', division: 'string', priority: 'string' };
  const paths = {};
  TOOLS_META.forEach(t => {
    const props = {};
    Object.keys(t.schema).forEach(k => { props[k] = { type: paramTypeMap[k] || 'string' }; });
    paths[`/api/tools/${t.name}`] = {
      post: {
        operationId: t.name,
        summary: t.description,
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: props } } } },
        responses: { '200': { description: 'Tool result' } },
      },
    };
  });
  res.json({
    openapi: '3.1.0',
    info: { title: 'MeuAmor FIS Executive API', version: '3.0.0', description: 'Field Intelligence System executive tools for daily CEO insights.' },
    servers: [{ url: BASE }],
    paths,
  });
});

// ── Start ──────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`MeuAmor MCP Server v3.0 → :${PORT}`);
  console.log(`  CEO UI:  http://0.0.0.0:${PORT}/`);
  console.log(`  SSE:     http://0.0.0.0:${PORT}/sse`);
  console.log(`  REST:    http://0.0.0.0:${PORT}/api/tools/:name`);
  console.log(`  OpenAPI: http://0.0.0.0:${PORT}/openapi.json`);
});

process.on('SIGTERM', () => process.exit(0));
