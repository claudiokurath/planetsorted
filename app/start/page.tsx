import type { Metadata } from 'next'
import Link from 'next/link'
import { S7Page, S7Cover, S7Text, S7Cards, S7ActionCard } from '@/components/page/ContentPage'

export const metadata: Metadata = {
  title: 'Start Here — Planet Sorted',
  description:
    'Choose the closest match to what would help right now. Planet Sorted will point you to the right tool.',
}

const CARDS = [
  {
    id: 'start-task',
    emoji: '🎯',
    heading: 'Help me start a task',
    body: 'Break a task you\'re avoiding into a first step you can work with.',
    cta: 'Break down a task',
    href: '/task-breakdown-wizard',
  },
  {
    id: 'start-admin',
    emoji: '📋',
    heading: 'Help me deal with life admin',
    body: 'Choose one thing to deal with and work out where to begin.',
    cta: 'Find an admin tool',
    href: '/embed/brain-dump-sorter',
  },
  // Guide card hidden until ≥5 solid guides exist
  // {
  //   id: 'start-understand',
  //   emoji: '📖',
  //   heading: 'Help me understand something',
  //   body: 'Find a plain-English explanation and something practical to try.',
  //   cta: 'Explore guides',
  //   href: '/guidebooks',
  // },
] as const

export default function StartHerePage() {
  return (
    <S7Page>
      <S7Cover title="What would help right now?" eyebrow="Start here" lede="Choose the closest match. You can change direction whenever you need to." />
      <S7Cards>
        {CARDS.map(card => (
          <Link key={card.id} id={card.id} href={card.href} className="s7g-card">
            <span className="s7g-card-big" aria-hidden="true">{card.emoji}</span>
            <h2>{card.heading}</h2>
            <p>{card.body}</p>
            <span className="s7g-card-cta">{card.cta} →</span>
          </Link>
        ))}
      </S7Cards>
      <p className="s7g-back"><Link id="start-browse-all" href="/tools">Nothing quite fits? Browse all topics</Link></p>
    </S7Page>
  )
}
