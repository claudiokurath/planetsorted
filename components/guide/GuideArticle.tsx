import Image from 'next/image'
import Link from 'next/link'
import { parseGuidePost, parseInline, type GuideBlock } from '@/lib/guidePost'
import { ToolWhatsAppCta } from '@/components/ToolWhatsAppCta'
import { DeepDivePlayer } from './DeepDivePlayer'
import { ReadingProgress } from './ReadingProgress'
import { guideBody } from './fonts'
import './guide.css'

interface Props {
  slug: string
  title: string
  body: string | null
  coverImage: string | null
  audioUrl: string | null
}

/** Only https covers load; the site's own Storage copies go through the optimiser. */
function coverSource(src: string | null): { src: string; optimize: boolean } | null {
  if (!src) return null
  if (src.startsWith('/') && !src.startsWith('//')) return { src, optimize: true }
  try {
    const url = new URL(src)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    return { src, optimize: url.hostname === 'wyxvbzbqbznqjftbgcxc.supabase.co' && url.pathname.startsWith('/storage/v1/object/public/') }
  } catch { return null }
}

/** Only https or site audio plays; anything else hides the player. */
function audioSource(src: string | null): string | null {
  if (!src) return null
  if (src.startsWith('/') && !src.startsWith('//')) return src
  try { return new URL(src).protocol === 'https:' ? src : null } catch { return null }
}

function Inline({ text }: { text: string }) {
  return <>{parseInline(text).map((part, i) => {
    if (part.type === 'strong') return <strong key={i}>{part.value}</strong>
    if (part.type === 'em') return <em key={i}>{part.value}</em>
    if (part.type === 'link') {
      const external = /^https?:\/\//i.test(part.href)
      return <a key={i} href={part.href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{part.value}</a>
    }
    return <span key={i}>{part.value}</span>
  })}</>
}

function Highlighted({ text, highlight }: { text: string; highlight: string }) {
  return <>{text}{text && highlight ? ' ' : ''}{highlight ? <span className="s7g-hl">{highlight}</span> : null}</>
}

function Loop({ block }: { block: Extract<GuideBlock, { kind: 'diagram' }> }) {
  const n = block.steps.length
  const angle = (i: number) => -90 + (i * 360) / n
  return (
    <figure className="s7g-loop" aria-label={`${block.label}: ${block.steps.join(', ')}, and round again.`}>
      <p className="s7g-lab">{block.label}</p>
      <div className="s7g-ring" aria-hidden="true">
        <div className="s7g-circle" />
        {block.steps.map((_, i) => <div key={`t${i}`} className="s7g-tip" style={{ '--a': `${angle(i) + 180 / n}deg` } as React.CSSProperties} />)}
        {block.steps.map((step, i) => (
          <div key={i} className={`s7g-node${i === block.highlight ? ' s7g-hot' : ''}`} style={{ '--a': `${angle(i)}deg` } as React.CSSProperties}>
            <b>{String(i + 1).padStart(2, '0')}</b><span>{step}</span>
          </div>
        ))}
        <div className="s7g-mid">{block.centre}{block.centreNote ? <small>{block.centreNote}</small> : null}</div>
      </div>
      <ol className="s7g-stack" aria-hidden="true">
        {block.steps.map((step, i) => <li key={i} className={i === block.highlight ? 's7g-hot' : undefined}>{step}</li>)}
      </ol>
      {block.caption ? <figcaption>{block.caption}</figcaption> : null}
    </figure>
  )
}

function Block({ block }: { block: GuideBlock }) {
  switch (block.kind) {
    case 'tldr': return (
      <div className="s7g-tldr">
        <p className="s7g-lab">{block.label}</p>
        {block.paragraphs.map((p, i) => <p key={i}><Inline text={p} /></p>)}
      </div>
    )
    case 'h2': return <h2><Highlighted text={block.text} highlight={block.highlight} /></h2>
    case 'p': return <p><Inline text={block.text} /></p>
    case 'beat': return <p className="s7g-beat"><Inline text={block.text} /></p>
    case 'ul': return <ul className="s7g-list">{block.items.map((item, i) => <li key={i}><Inline text={item} /></li>)}</ul>
    case 'quote': return <blockquote className="s7g-quote"><p><Inline text={block.text} /></p></blockquote>
    case 'pull': return <blockquote className="s7g-pull"><p><Highlighted text={block.text} highlight={block.highlight} /></p></blockquote>
    case 'diagram': return <Loop block={block} />
    case 'close': return <p className="s7g-close"><Inline text={block.text} /></p>
  }
}

export function GuideArticle({ slug, title, body, coverImage, audioUrl }: Props) {
  const { blocks, minutes } = parseGuidePost(body)
  const cover = coverSource(coverImage)
  const audio = audioSource(audioUrl)
  return (
    <div className={`s7g ${guideBody.variable}`}>
      <ReadingProgress minutes={minutes} />
      <h1 className="sr-only">{title}</h1>
      {cover ? (
        <div className="s7g-cover">
          <Image src={cover.src} alt={title} width={1600} height={1000} priority unoptimized={!cover.optimize}
            sizes="(max-width: 728px) 92vw, 680px" referrerPolicy="no-referrer" />
        </div>
      ) : <p className="s7g-title" aria-hidden="true">{title}</p>}
      {audio ? <DeepDivePlayer src={audio} title={title} /> : null}
      <article className="s7g-article">
        {blocks.map((block, i) => <Block key={i} block={block} />)}
      </article>
      <section id="get-sor7ed" className="s7g-proto print:hidden" aria-labelledby="s7g-proto-h" data-content-slug={slug}>
        <p className="s7g-tag">The protocol</p>
        <h2 id="s7g-proto-h">There is a <span className="s7g-nowrap">step-by-step</span> fix for this</h2>
        <p className="s7g-proto-txt">The guide explains why it happens. The protocol walks you through what to do, one small step at a time, sent straight to your WhatsApp.</p>
        <ToolWhatsAppCta slug={slug} returnPath={`/guidebooks/${slug}`} context="article" label="Get the protocol" badge="on WhatsApp" />
        <p className="s7g-proto-note">Tap the button and we send it to your WhatsApp thread.</p>
      </section>
      <p className="s7g-back"><Link href="/guidebooks">← All guides</Link></p>
    </div>
  )
}
