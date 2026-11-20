import Link from 'next/link'
import './prezo.css'

export const metadata = { title: 'Prezo' }

export default function PrezoLayout({ children }: { children: React.ReactNode }) {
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
