import { getLiveContent } from '@/lib/notion/liveContent'
import { LiveContentRefresh } from '@/components/LiveContentRefresh'
import 'server-only'
import { CatalogBrowser } from '@/components/CatalogBrowser'
import { createServerClient } from '@/lib/supabase/server'
import type { Protocol } from '@/lib/types/database'

export type CollectionType = 'Tool' | 'Article'
export type CatalogItem = Pick<Protocol, 'slug' | 'title' | 'summary' | 'excerpt' | 'category' | 'type' | 'status' | 'cover_image'>
type CatalogResult = { status: 'ready'; items: CatalogItem[] } | { status: 'error' }

// Match the approved Toolbox presentation order. Content always comes from
// published Notion-synced rows; newly published tools follow these entries.
const TOOL_ORDER = [
  'biometric-state-tracker',
  'adhd-tax-calculator',
  'financial-autopilot',
  'decision-paralysis-solver',
  'task-breakdown-wizard',
  'brain-dump-sorter',
]
const TOOL_RANK = new Map(TOOL_ORDER.map((slug, index) => [slug, index]))

export async function loadCollectionCatalog(type: CollectionType): Promise<CatalogResult> {
  try {
    const snapshot = await getLiveContent(type)
    const published = type === 'Tool' ? snapshot.tools : snapshot.articles
    if (!published.length) return { status: 'ready', items: [] }
    const { data, error } = await createServerClient()
      .from('protocols')
      .select('slug, title, summary, excerpt, category, type, status, cover_image')
      .eq('status', 'Published')
      .eq('type', type)
      .in('slug', published)
      .order('title', { ascending: true })
      .abortSignal(AbortSignal.timeout(8000))

    if (error || !data) return { status: 'error' }

    const items = data.filter(item => item.status === 'Published' && item.type === type)
    if (type === 'Tool') {
      items.sort((a, b) => (TOOL_RANK.get(a.slug) ?? TOOL_ORDER.length) - (TOOL_RANK.get(b.slug) ?? TOOL_ORDER.length))
    }
    return { status: 'ready', items }
  } catch {
    // Network failures and unavailable configuration are distinct from a
    // successful query that genuinely contains no published items.
    return { status: 'error' }
  }
}

interface CollectionCatalogProps {
  type: CollectionType
  heading?: string
  description?: string
}

export async function CollectionCatalog({ type, heading, description }: CollectionCatalogProps) {
  const result = await loadCollectionCatalog(type)
  const route = type === 'Tool' ? '/tools' : '/guidebooks'
  const label = type === 'Tool' ? 'tools' : 'guidebooks'

  return (
    <section id="collection-content" aria-labelledby="collection-heading" className="w-full scroll-mt-28">
      <LiveContentRefresh />
      <header>
        <h2 id="collection-heading" className="s7g-h">
          {heading ?? (type === 'Tool' ? <>The free <span className="s7g-hl">tools</span></> : <>Library of <span className="s7g-hl">guides</span></>)}
        </h2>
        {description ? <p>{description}</p> : null}
      </header>

      {result.status === 'error' ? (
        <div className="s7g-tldr">
          <p className="s7g-lab">Something went wrong</p>
          <p role="alert">We couldn’t load the {label} right now. Please try again.</p>
          {/* A normal navigation reloads the server query rather than reusing
              an in-memory Next.js route result from the failed request. */}
          <a href={route} className="s7g-btn">
            Try again →
          </a>
        </div>
      ) : result.items.length === 0 ? (
        <div className="s7g-tldr"><p className="s7g-lab">Coming soon</p><p>No {label} have been published yet. Please check back soon.</p></div>
      ) : (
        <CatalogBrowser items={result.items} type={type} />
      )}
    </section>
  )
}
