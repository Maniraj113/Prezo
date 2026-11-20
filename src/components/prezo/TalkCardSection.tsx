import { generateCards } from '@/lib/prezo/aiClient'
import { getOrCreateCard } from '@/lib/prezo/cardService'
import * as repo from '@/lib/prezo/repo'
import type { RepRow } from '@/lib/prezo/types'
import { CardView } from './CardView'
import { RegenerateButton } from './RegenerateButton'

/** The card for one doctor and one rep. Used inside the existing Doctor 360 page and on the standalone /prezo pages. */
export async function TalkCardSection({ rep, doctorId, date, embedded, backHref, refresh }: {
  rep: Pick<RepRow, 'id' | 'preferred_language' | 'strengths'>; doctorId: string; date: string
  embedded?: boolean; backHref?: string; refresh?: boolean
}) {
  const result = await getOrCreateCard(rep, doctorId, date, { repo, generate: (p) => generateCards(p) }, { refresh })
  return (
    <>
      {result.warning && <div className="banner">{result.warning}</div>}
      {result.card ? (
        <CardView
          repId={rep.id} doctorId={doctorId} date={date} embedded={embedded} backHref={backHref}
          card={{ id: result.card.id, angles: result.card.angles, room: result.card.read_the_room, why: result.card.why, mode: result.card.source_mode, source: result.source }}
        />
      ) : (
        <div className="banner red"><b>No card available.</b> {result.warning ?? ''} Start the AI service (see README), then try again.
          <div style={{ marginTop: 8 }}><RegenerateButton repId={rep.id} doctorId={doctorId} date={date} label="Try again" /></div></div>
      )}
    </>
  )
}
