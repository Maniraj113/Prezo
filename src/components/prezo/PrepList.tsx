'use client'
import '@/app/prezo/prezo.css'
import { useState } from 'react'
import { TalkCardClient } from './TalkCardClient'

export interface PrepRow { doctorId: string; name: string; subtitle: string; workload: string | null; signals: number; status: string }

/** Today's doctors with their talk cards. Tap a doctor to open the card right here. */
export function PrepList({ repId, rows }: { repId: string; rows: PrepRow[] }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className="pz pz-embed">
      {rows.map((r) => (
        <div key={r.doctorId} className="card" style={{ padding: 12 }}>
          <div className="row between">
            <div className="grow">
              <div className="name">{r.name}</div>
              <div className="small">{r.subtitle}</div>
              <div className="row" style={{ marginTop: 6 }}>
                {r.workload && <span className={`chip ${r.workload === 'high' ? 'amber' : ''}`}>{r.workload} workload</span>}
                {r.signals > 0 && <span className="chip blue">{r.signals} signal{r.signals > 1 ? 's' : ''}</span>}
                {r.status === 'completed' && <span className="chip green">visited</span>}
              </div>
            </div>
            <button className={`btn small ${open === r.doctorId ? 'alt' : ''}`} onClick={() => setOpen(open === r.doctorId ? null : r.doctorId)}>
              {open === r.doctorId ? 'Close' : 'Open card'}
            </button>
          </div>
          {open === r.doctorId && <div style={{ marginTop: 10 }}><TalkCardClient repId={repId} doctorId={r.doctorId} /></div>}
        </div>
      ))}
    </div>
  )
}
