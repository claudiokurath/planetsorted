import type { ReactNode } from 'react'
import { guideBody } from '@/components/page/fonts'
import '@/components/page/s7.css'

interface StandaloneToolShellProps {
  title: string
  category: string
  children: ReactNode
}

/** Every WhatsApp tool sits in the shared SOR7ED frame. The tool's own opening block (data-s7-hero) becomes the yellow title card. */
export function StandaloneToolShell({ title, category, children }: StandaloneToolShellProps) {
  return (
    <div className={`s7g s7g-tool ${guideBody.variable}`}>
      <nav className="s7g-tool-top" aria-label="Tool">
        <a href="/tools" target="_top">← Workshop tools</a>
        <span>{category} · Tool</span>
      </nav>
      <div className="sorted-tool-app">{children}</div>
    </div>
  )
}
