import { publicPageMetadata } from '@/lib/seo'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ABOUT_COPY } from '@/lib/content/aboutCopy'
import { S7Page, S7Cover, S7Text, S7Cards, S7Yellow, S7ActionCard } from '@/components/page/ContentPage'

export const metadata: Metadata = publicPageMetadata({
  "title": "About SOR7ED and Planet Sorted",
  "description": "Discover why SOR7ED exists: practical, shame-free tools and guides that help neurodivergent adults take one clear next step.",
  "path": "/about"
})

export default function AboutPage() {
  const { story, differences, branches } = ABOUT_COPY
  return (
    <S7Page>
      <S7Cover title={story.title} eyebrow="About · Planet SOR7ED" />
      <S7Text>{story.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</S7Text>
      <S7Yellow label={differences.title}>
        <p className="s7g-tag">Our approach</p>
        <h2>{differences.title}</h2>
        {differences.items.map(item => <div key={item.title}><h3>{item.title}</h3><p>{item.body}</p></div>)}
      </S7Yellow>
      <S7Text><h2>{branches.title}</h2><p className="s7g-small">Everyday life, all of it</p></S7Text>
      <S7Cards>
        {branches.items.map((item, index) => (
          <Link href={`/category/${item.slug}`} key={item.slug} className="s7g-card">
            <span className="s7g-card-cta">{String(index + 1).padStart(2, '0')}</span>
            <h3>{item.title}</h3><p>{item.body}</p>
            <span className="s7g-card-cta">Open {item.title} →</span>
          </Link>
        ))}
      </S7Cards>
    </S7Page>
  )
}
