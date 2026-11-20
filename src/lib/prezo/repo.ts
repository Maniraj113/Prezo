// All Prezo database access. Explicit columns only. Each screen loads its data with parallel queries.
import type { PoolClient } from 'pg'
import { prezoConfig } from './config'
import { getPool, q } from './db'
import type { Angle, AngleType, DoctorRow, PlanRow, ReadTheRoom, RepRow, ServiceCard, StoredCard } from './types'
import type { DoctorFacts } from './contextPack'

const REP_COLS = 'id, emp_code, name, status, headquarters, division, preferred_language, languages, strengths'

export const listReps = () =>
  q<RepRow>(`SELECT ${REP_COLS} FROM employees WHERE role = 'rep' ORDER BY name`)

export async function getRepByCode(code: string): Promise<RepRow | null> {
  return (await q<RepRow>(`SELECT ${REP_COLS} FROM employees WHERE emp_code = $1 AND role = 'rep'`, [code]))[0] ?? null
}

export async function getRepById(id: string): Promise<RepRow | null> {
  return (await q<RepRow>(`SELECT ${REP_COLS} FROM employees WHERE id = $1`, [id]))[0] ?? null
}

/** The rep's working day: DEMO_TODAY if set, else the latest date with pending plans. */
export async function getPlanDate(repId: string): Promise<string | null> {
  const forced = prezoConfig.demoToday()
  if (forced) return forced
  const r = await q<{ d: string | null }>(`SELECT to_char(max(plan_date), 'YYYY-MM-DD') AS d FROM daily_plans WHERE rep_id = $1 AND status = 'pending'`, [repId])
  return r[0]?.d ?? null
}

export const getTodayPlan = (repId: string, date: string) =>
  q<PlanRow>(
    `SELECT d.id AS doctor_id, d.name, d.specialty, d.area, d.city, d.workload, d.best_time_window, d.commitment_status,
            p.status AS plan_status, p.sort_order,
            EXISTS (SELECT 1 FROM talk_cards c WHERE c.doctor_id = d.id AND c.rep_id = p.rep_id AND c.card_date = p.plan_date) AS has_card,
            (SELECT count(*)::int FROM doctor_signals s WHERE s.doctor_id = d.id AND s.status = 'open') AS open_signals
       FROM daily_plans p JOIN doctors d ON d.id = p.doctor_id
      WHERE p.rep_id = $1 AND p.plan_date = $2
      ORDER BY p.sort_order, d.name`, [repId, date])

/** A rep's own doctors, for the days when nothing is planned yet. Same shape as the plan rows. */
export const getAssignedDoctors = (repId: string, date: string, limit = 12) =>
  q<PlanRow>(
    `SELECT d.id AS doctor_id, d.name, d.specialty, d.area, d.city, d.workload, d.best_time_window, d.commitment_status,
            'none' AS plan_status, 0 AS sort_order,
            EXISTS (SELECT 1 FROM talk_cards c WHERE c.doctor_id = d.id AND c.rep_id = $1 AND c.card_date = $2::date) AS has_card,
            (SELECT count(*)::int FROM doctor_signals s WHERE s.doctor_id = d.id AND s.status = 'open') AS open_signals
       FROM doctors d WHERE d.assigned_rep_id = $1 AND d.status = 'active'
      ORDER BY d.name LIMIT $3`, [repId, date, limit])

export async function getDoctorFacts(doctorId: string, repId: string, date: string): Promise<DoctorFacts | null> {
  const [docs, signals, notes, recent, prods, promise] = await Promise.all([
    q<DoctorRow>(`SELECT id, name, specialty, area, city, to_char(dob, 'YYYY-MM-DD') AS dob, interests, workload, best_time_window, preferred_language, locality_notes, behavior_notes, commitment_status FROM doctors WHERE id = $1`, [doctorId]),
    q<{ type: string; detail: string }>(`SELECT signal_type AS type, detail FROM doctor_signals WHERE doctor_id = $1 AND status = 'open' ORDER BY detected_at DESC LIMIT 5`, [doctorId]),
    q<{ personal_notes: string }>(`SELECT personal_notes FROM visits WHERE doctor_id = $1 AND personal_notes IS NOT NULL AND outcome = 'met' ORDER BY visit_date DESC LIMIT 3`, [doctorId]),
    q<{ a: AngleType }>(`SELECT DISTINCT unnest(angles_used) AS a FROM card_feedback WHERE doctor_id = $1 AND rep_id = $2 AND created_at > ($3::date - interval '21 days')`, [doctorId, repId, date]),
    // Products discussed on the last 3 visits, most recent visit first. Visits store product names (or ids in the legacy app); both are matched.
    q<{ name: string; category: string | null }>(
      `SELECT p.name, p.category
         FROM (SELECT x.prod, min(v.rn) AS rn
                 FROM (SELECT products_pushed, row_number() OVER (ORDER BY visit_date DESC, created_at DESC) AS rn
                         FROM visits WHERE doctor_id = $1 ORDER BY visit_date DESC, created_at DESC LIMIT 3) v,
                      unnest(v.products_pushed) AS x(prod)
                GROUP BY x.prod) m
         JOIN products p ON p.name = m.prod OR p.id::text = m.prod
        ORDER BY m.rn, p.name`, [doctorId]),
    q<{ promises: string }>(`SELECT promises FROM visits WHERE doctor_id = $1 AND promises IS NOT NULL ORDER BY visit_date DESC LIMIT 1`, [doctorId]),
  ])
  if (!docs[0]) return null
  return {
    doctor: docs[0], signals, lastNotes: notes.map((n) => n.personal_notes), recentAngles: recent.map((r) => r.a),
    recentProducts: prods.map((x) => ({ name: x.name, ...(x.category ? { category: x.category } : {}) })), lastPromise: promise[0]?.promises ?? null,
  }
}

export async function getAngleStats(): Promise<Record<string, { uses: number; engaged: number }>> {
  const rows = await q<{ angle_type: string; uses: string; engaged: string }>(`SELECT angle_type, uses, engaged FROM v_angle_stats`)
  return Object.fromEntries(rows.map((r) => [r.angle_type, { uses: Number(r.uses), engaged: Number(r.engaged) }]))
}

interface CardRow { id: string; doctor_id: string; rep_id: string; card_date: string; spark_language: StoredCard['spark_language']; angles: Angle[]; read_the_room: ReadTheRoom | null; why: string | null; source_mode: StoredCard['source_mode']; is_fallback: boolean }
const CARD_COLS = `id, doctor_id, rep_id, to_char(card_date, 'YYYY-MM-DD') AS card_date, spark_language, angles, read_the_room, why, source_mode, is_fallback`

export async function getCard(doctorId: string, repId: string, date: string): Promise<StoredCard | null> {
  return (await q<CardRow>(`SELECT ${CARD_COLS} FROM talk_cards WHERE doctor_id = $1 AND rep_id = $2 AND card_date = $3`, [doctorId, repId, date]))[0] ?? null
}

export async function saveCard(card: ServiceCard, repId: string): Promise<StoredCard> {
  const rows = await q<CardRow>(
    `INSERT INTO talk_cards (doctor_id, rep_id, card_date, spark_language, angles, read_the_room, why, source_mode, prompt_version, model, status, is_fallback)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8, $9, $10, 'ready', false)
     ON CONFLICT (doctor_id, rep_id, card_date) DO UPDATE SET
       spark_language = EXCLUDED.spark_language, angles = EXCLUDED.angles, read_the_room = EXCLUDED.read_the_room, why = EXCLUDED.why,
       source_mode = EXCLUDED.source_mode, prompt_version = EXCLUDED.prompt_version, model = EXCLUDED.model, status = 'ready', is_fallback = false, generated_at = now()
     RETURNING ${CARD_COLS}`,
    [card.doctor_id, repId, card.card_date, card.spark_language, JSON.stringify(card.angles), JSON.stringify({ ...card.read_the_room, ...(card.why_en ? { why_en: card.why_en } : {}) }), card.why, card.meta.mode, card.meta.prompt_version, card.meta.model])
  return rows[0]
}

const REACTION_TO_VISIT: Record<string, string> = { engaged: 'interested', neutral: 'neutral', not_interested: 'resistant' }

export interface FeedbackInput {
  repId: string; doctorId: string; cardId: string | null; date: string
  anglesUsed: AngleType[]; reaction: 'engaged' | 'neutral' | 'not_interested'
  clinicBusy: 'busy' | 'normal' | 'quiet' | null; doctorMood: 'relaxed' | 'curious' | 'rushed' | 'low' | null
  committed: boolean; confident: boolean | null; note: string | null; language: string
}

/** Records the visit, completes the plan, saves the rep's taps. One transaction. */
export async function saveFeedback(f: FeedbackInput): Promise<{ visitId: string }> {
  const client: PoolClient = await getPool().connect()
  try {
    await client.query('BEGIN')
    const v = await client.query<{ id: string }>(
      `INSERT INTO visits (doctor_id, rep_id, visit_date, visited_at, outcome, clinic_busy, doctor_mood, reaction, personal_notes, commitment_status, committed_at, logged_by_role, capture_method, language)
       VALUES ($1, $2, $3, now(), 'met', $4, $5, $6, $7, $8, $9, 'rep', $10, $11) RETURNING id`,
      [f.doctorId, f.repId, f.date, f.clinicBusy, f.doctorMood, REACTION_TO_VISIT[f.reaction], f.note, f.committed ? 'committed' : 'uncommitted', f.committed ? new Date() : null, f.note ? 'typed' : 'tap', f.language])
    const visitId = v.rows[0].id
    await client.query(`UPDATE daily_plans SET status = 'completed', visit_id = $1, visited_at = now() WHERE rep_id = $2 AND doctor_id = $3 AND plan_date = $4`, [visitId, f.repId, f.doctorId, f.date])
    await client.query(
      `INSERT INTO card_feedback (card_id, doctor_id, rep_id, visit_id, angles_used, doctor_reaction, clinic_busy, doctor_mood, committed, confident)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [f.cardId, f.doctorId, f.repId, visitId, f.anglesUsed, f.reaction, f.clinicBusy, f.doctorMood, f.committed, f.confident])
    if (f.committed) await client.query(`UPDATE doctors SET commitment_status = 'committed', converted_date = COALESCE(converted_date, $2::date) WHERE id = $1 AND commitment_status <> 'committed'`, [f.doctorId, f.date])
    await client.query('COMMIT')
    return { visitId }
  } catch (e) {
    await client.query('ROLLBACK')
    throw e
  } finally {
    client.release()
  }
}

export async function saveSignals(doctorId: string, visitId: string, signals: { type: string; detail: string; confidence: number }[]): Promise<void> {
  for (const s of signals) {
    // Skip a signal the doctor already has open (same type; for interests, same detail), so repeated notes do not pile up.
    const dup = await q<{ n: string }>(
      `SELECT count(*) AS n FROM doctor_signals WHERE doctor_id = $1 AND status = 'open' AND signal_type = $2 AND ($2 <> 'interest' OR detail = $3)`,
      [doctorId, s.type, s.detail])
    if (Number(dup[0].n) > 0) continue
    await q(`INSERT INTO doctor_signals (doctor_id, visit_id, signal_type, detail, source, confidence, status) VALUES ($1, $2, $3, $4, 'typed_note', $5, 'open')`, [doctorId, visitId, s.type, s.detail, s.confidence])
    if (s.type === 'interest') {
      const interest = s.detail.replace(/^Interested in\s+/i, '').toLowerCase().slice(0, 40)
      await q(`UPDATE doctors SET interests = array_append(interests, $2) WHERE id = $1 AND NOT ($2 = ANY(interests))`, [doctorId, interest])
    }
  }
}

export async function managerSummary() {
  const [angles, commit, signals, stalled, recent] = await Promise.all([
    q<{ angle_type: string; uses: string; engaged: string }>(`SELECT angle_type, uses, engaged FROM v_angle_stats ORDER BY uses DESC`),
    q<{ visit_type: string; visits: string; committed_visits: string; commit_pct: string }>(`SELECT visit_type, visits, committed_visits, commit_pct FROM v_value_vs_product_only ORDER BY visit_type`),
    q<{ name: string; signal_type: string; detail: string; rep: string }>(
      `SELECT d.name, s.signal_type, s.detail, e.name AS rep FROM doctor_signals s JOIN doctors d ON d.id = s.doctor_id JOIN employees e ON e.id = d.assigned_rep_id
        WHERE s.status = 'open' AND s.signal_type IN ('new_clinic', 'conference', 'expansion') ORDER BY s.detected_at DESC LIMIT 12`),
    q<{ name: string; visit_count: string; rep: string }>(
      `SELECT p.name, p.visit_count, e.name AS rep FROM v_doctor_profile p JOIN employees e ON e.id = p.assigned_rep_id
        WHERE p.commitment_status = 'uncommitted' AND p.visit_count >= 3 ORDER BY p.visit_count DESC, p.name LIMIT 10`),
    q<{ n: string }>(`SELECT count(*) AS n FROM card_feedback WHERE created_at > now() - interval '1 day'`),
  ])
  return { angles, commit, signals, stalled, feedbackToday: Number(recent[0]?.n ?? 0) }
}

export interface LeftOff {
  visits: { date: string; outcome: string; reaction: string | null; products: string[]; promise: string | null; note: string | null; next_action: string | null; follow_up: string | null }[]
  sales: { product: string; qty: number; value: number; last: string }[]
  open_promise: string | null
  /** What the AI suggested last time (angles the rep used, with the headline when the card is still stored) and how the doctor reacted. */
  last_prep: { date: string; reaction: string | null; busy: string | null; confident: boolean | null; angles: { type: string; headline: string | null }[] }[]
}

/** "Where you left off": last visits, what was promised, and what the doctor's patients bought recently. */
export async function getLeftOff(doctorId: string): Promise<LeftOff> {
  const [prep, visits, sales] = await Promise.all([
    q<{ date: string; reaction: string | null; busy: string | null; confident: boolean | null; angles_used: string[]; card_angles: { type: string; headline?: string }[] | null }>(
      `SELECT to_char(f.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS date, f.doctor_reaction AS reaction, f.clinic_busy AS busy, f.confident,
              f.angles_used, c.angles AS card_angles
         FROM card_feedback f LEFT JOIN talk_cards c ON c.id = f.card_id
        WHERE f.doctor_id = $1 ORDER BY f.created_at DESC LIMIT 2`, [doctorId]),
    q<{ date: string; outcome: string; reaction: string | null; products: string[]; promise: string | null; note: string | null; next_action: string | null; follow_up: string | null }>(
      `SELECT to_char(visit_date, 'YYYY-MM-DD') AS date, outcome, reaction, products_pushed AS products, promises AS promise, personal_notes AS note,
              next_action, to_char(follow_up_date, 'YYYY-MM-DD') AS follow_up
         FROM visits WHERE doctor_id = $1 ORDER BY visit_date DESC, created_at DESC LIMIT 3`, [doctorId]),
    q<{ product: string; qty: string; value: string; last: string }>(
      `SELECT p.name AS product, sum(s.quantity) AS qty, sum(s.total_value) AS value, to_char(max(s.log_date), 'YYYY-MM-DD') AS last
         FROM sales_logs s JOIN products p ON p.id = s.product_id
        WHERE s.doctor_id = $1 AND s.log_date > now() - interval '90 days'
        GROUP BY p.name ORDER BY sum(s.total_value) DESC LIMIT 4`, [doctorId]),
  ])
  return {
    last_prep: prep.map((r) => ({
      date: r.date, reaction: r.reaction, busy: r.busy, confident: r.confident,
      angles: (r.angles_used ?? []).map((t) => ({ type: t, headline: r.card_angles?.find((a) => a.type === t)?.headline ?? null })),
    })),
    visits,
    sales: sales.map((x) => ({ product: x.product, qty: Number(x.qty), value: Number(x.value), last: x.last })),
    open_promise: visits.find((v) => v.promise)?.promise ?? null,
  }
}

export interface DoctorProfile { interests: string[]; workload: 'high' | 'medium' | 'low' | null; best_time_window: 'morning' | 'afternoon' | 'evening' | 'anytime' | null; dob: string | null; locality_notes: string | null; behavior_notes: string | null }

export async function getDoctorProfile(doctorId: string): Promise<DoctorProfile | null> {
  return (await q<DoctorProfile>(
    `SELECT COALESCE(interests, '{}') AS interests, workload, best_time_window, to_char(dob, 'YYYY-MM-DD') AS dob, locality_notes, behavior_notes FROM doctors WHERE id = $1`, [doctorId]))[0] ?? null
}

export async function saveDoctorProfile(doctorId: string, p: DoctorProfile): Promise<void> {
  await q(
    `UPDATE doctors SET interests = $2, workload = $3, best_time_window = $4, dob = $5, locality_notes = $6, behavior_notes = $7 WHERE id = $1`,
    [doctorId, p.interests, p.workload, p.best_time_window, p.dob, p.locality_notes, p.behavior_notes])
}
