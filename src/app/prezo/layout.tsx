import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth-server'
import { prezoDemoOpen } from '@/lib/prezo/access'
import './prezo.css'

export const metadata = { title: 'Prezo' }

export default async function PrezoLayout({ children }: { children: React.ReactNode }) {
  // A deployed app needs a signed-in user: these pages build cards, which costs AI credits.
  if (!prezoDemoOpen() && !(await getSession())) redirect('/login?reason=session_expired')
  return (
    <div className="pz">
      <header className="pz-head">
        <Link href="/prezo" className="pz-brand">Prezo</Link>
        <span className="pz-demo">Demo · synthetic data</span>
      </header>
      <main className="pz-main">{children}</main>
      <div className="pz-foot">© 2026 Tetraedge Tech. All rights reserved.</div>
    </div>
  )
}
