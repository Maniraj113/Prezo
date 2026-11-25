// What Prezo can DO during a live conversation. Each tool is small, validated with zod, and none of them saves anything by itself:
// the rep sees the draft on screen and confirms. Rule: the rep confirms before anything is saved or sent.
import { z } from 'zod'
import { Type, type FunctionDeclaration } from '@google/genai'
import type { FeedbackBody } from '../feedback'

export const VisitDraft = z.object({
  note: z.string().trim().min(1).max(600),
  products: z.array(z.string().trim().min(1).max(80)).max(10).default([]),
  reaction: z.enum(['interested', 'neutral', 'resistant']),
  committed: z.boolean().default(false),
  promise: z.string().trim().max(300).nullish(),
  next_action: z.string().trim().max(300).nullish(),
})
export type VisitDraft = z.infer<typeof VisitDraft>

const HandOff = z.object({ reason: z.string().trim().min(1).max(200) })

export const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'get_last_visit',
    description: "Look up this doctor's recent visits, any open promise, and recent sales. Call this before answering any question about the doctor's history. Never guess it.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'draft_visit',
    description: 'Put a draft of the visit record on the rep\'s screen. Call it when the rep has described a visit. It does NOT save anything: the rep must check it and tap Save.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        note: { type: Type.STRING, description: 'One or two short English sentences about what happened. No phone numbers.' },
        products: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Products the rep discussed.' },
        reaction: { type: Type.STRING, enum: ['interested', 'neutral', 'resistant'], description: "The doctor's reaction." },
        committed: { type: Type.BOOLEAN, description: 'True only if the doctor clearly agreed to prescribe or try.' },
        promise: { type: Type.STRING, description: 'What the doctor or rep promised, if anything.' },
        next_action: { type: Type.STRING, description: 'The agreed next step, if any.' },
      },
      required: ['note', 'reaction'],
    },
  },
  {
    name: 'hand_off_to_rep',
    description: 'Tell the rep this needs their own judgement (pricing, discounts, samples, medical advice, a complaint, or anything unclear). Use it instead of guessing.',
    parameters: { type: Type.OBJECT, properties: { reason: { type: Type.STRING, description: 'Why, in one short sentence.' } }, required: ['reason'] },
  },
]

export interface LastVisitSummary {
  visits: { date: string; outcome: string; reaction: string | null; products: string[]; promise: string | null; note: string | null; next_action: string | null }[]
  open_promise: string | null
  sales: { product: string; last: string }[]
}

export interface ToolDeps {
  getLastVisit: () => Promise<LastVisitSummary>
  showDraft: (d: VisitDraft) => void
  handOff: (reason: string) => void
}

/** Runs one tool call from the model and returns the JSON the model should see. Never throws: a failure is told to the model so it can say so. */
export async function runTool(name: string, args: unknown, deps: ToolDeps): Promise<Record<string, unknown>> {
  try {
    if (name === 'get_last_visit') return { ...(await deps.getLastVisit()) }
    if (name === 'draft_visit') {
      const p = VisitDraft.safeParse(args)
      if (!p.success) return { error: 'The draft was not valid. Ask the rep for the missing detail, then try again.' }
      deps.showDraft(p.data)
      return { status: 'draft_on_screen', saved: false, instruction: 'Tell the rep the draft is on screen and they must check it and tap Save. Do not say it is saved.' }
    }
    if (name === 'hand_off_to_rep') {
      const p = HandOff.safeParse(args)
      if (!p.success) return { error: 'A reason is required.' }
      deps.handOff(p.data.reason)
      return { status: 'rep_notified', instruction: 'Tell the rep, briefly, that this one is theirs to decide.' }
    }
    return { error: `Unknown tool ${name}.` }
  } catch (e) {
    return { error: `That did not work: ${(e as Error).message.slice(0, 120)}. Tell the rep and carry on.` }
  }
}

/** The confirmed draft as the body the app already saves visits with. */
export function draftToFeedback(d: VisitDraft, ids: { repId: string; doctorId: string }): FeedbackBody {
  const extra = [d.promise ? `Promise: ${d.promise}` : '', d.next_action ? `Next: ${d.next_action}` : '', d.products.length ? `Products: ${d.products.join(', ')}` : ''].filter(Boolean)
  return {
    rep_id: ids.repId, doctor_id: ids.doctorId, card_id: null, angles_used: [],
    reaction: d.reaction === 'interested' ? 'engaged' : d.reaction === 'resistant' ? 'not_interested' : 'neutral',
    committed: d.committed,
    note: [d.note, ...extra].join(' ').slice(0, 1000),
  }
}
