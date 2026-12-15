import { publicPageMetadata } from '@/lib/seo'
import type { Metadata } from 'next'
import Link from 'next/link'
import { S7Page, S7Cover, S7Text, S7Yellow, S7ActionCard } from '@/components/page/ContentPage'

const KLOUDAI_URL = 'https://kloudai-music.rare-pearl-4148.chatgpt.site'

export const metadata: Metadata = publicPageMetadata({
  "title": "Sounds",
  "description": "Explore Planet Sorted Sounds and its independent music project.",
  "path": "/sounds",
  "noIndex": true
})

export default function SoundsPage() {
  return (
    <S7Page>
      <S7Cover title="Sounds" eyebrow="PLANET SOR7ED PRESENTS" lede="New artists. Big feeling. No background noise." />
      <S7Text><p className="s7g-small">01 / Artist signal · Live now</p></S7Text>
      <S7Yellow label="KLOUDAI">
        <p className="s7g-yellow-tag">Artist 001 · Independent AI music artist</p>
        <h2>KLOUDAI.</h2>
        <p>Human feeling. Machine imagination. Anthems for people who refuse to fade into the background.</p>
        <p><a href={KLOUDAI_URL} className="s7g-btn">Enter KLOUDAI <span aria-hidden="true">↗</span></a></p>
        <p>Featuring “You Won’t Silence Me”</p>
      </S7Yellow>
      <S7ActionCard tag="More signals soon" heading="ONE NEW VOICE IS ONLY THE START.">
        <Link href="/contact" className="s7g-btn">Get in touch →</Link>
      </S7ActionCard>
    </S7Page>
  )
}
