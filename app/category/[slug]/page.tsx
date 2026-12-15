import { getLiveContent } from '@/lib/notion/liveContent'
import { LiveContentRefresh } from '@/components/LiveContentRefresh'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PreviewCard } from '@/components/page/PreviewCard'
import { PreviewCardMotion } from '@/components/page/PreviewCardMotion'
import { createServerClient } from '@/lib/supabase/server'
import { CATEGORY_LIST, getCategoryBySlug } from '@/lib/categoryStyles'
import { publicPageMetadata } from '@/lib/seo'
import { cache } from 'react'
import { S7Page, S7Cover, S7Text, S7ActionCard } from '@/components/page/ContentPage'

interface Props {
  params: Promise<{ slug: string }>
}

const loadCategory = cache(async (label: string) => {
  const snapshot = await getLiveContent()
  const { data, error } = await createServerClient().from('protocols')
    .select('slug, title, summary, excerpt, cover_image, read_time, category, type')
    .eq('category', label).eq('status', 'Published').order('updated_at', { ascending: false })
  if (error) throw new Error('Published category content is unavailable')
  return {
    tools: (data ?? []).filter(item => item.type === 'Tool' && snapshot.tools.includes(item.slug)),
    articles: (data ?? []).filter(item => item.type === 'Article' && snapshot.articles.includes(item.slug)),
  }
})

export function generateStaticParams() {
  return CATEGORY_LIST.map((c) => ({ slug: c.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const category = getCategoryBySlug(slug)
  if (!category) return {}

  const { tools, articles } = await loadCategory(category.label)
  return publicPageMetadata({
    title: `${category.label}: neurodivergent tools and guides`,
    description: `${category.tagline}. Practical ${category.label.toLowerCase()} tools and plain-language guides for neurodivergent adults from SOR7ED.`,
    path: `/category/${category.slug}`,
    noIndex: tools.length + articles.length === 0,
  })
}

export const dynamic = 'force-dynamic'

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params
  const category = getCategoryBySlug(slug)

  if (!category) {
    notFound()
  }

  const { tools, articles } = await loadCategory(category.label)

  const currentIndex = CATEGORY_LIST.findIndex((c) => c.slug === category.slug)
  const nextCategory = CATEGORY_LIST[(currentIndex + 1) % CATEGORY_LIST.length]

  return (
    <S7Page wide backHref="/tools" backLabel="All tools">
      <LiveContentRefresh />
      <PreviewCardMotion />
      <S7Cover title={category.label} eyebrow="Pillar" lede={category.tagline || undefined} />
      {tools.length === 0 && articles.length === 0 ? (
        <S7Text><p>Nothing published in {category.label} yet.</p></S7Text>
      ) : null}
      {tools.length > 0 ? (
        <section className="s7g-catalog" aria-labelledby="category-tools">
          <h2 id="category-tools" className="s7g-h">{category.label} <span className="s7g-hl">tools</span></h2>
          <div className="s7p-grid">
            {tools.map(tool => <PreviewCard key={tool.slug} slug={tool.slug} href={`/tools/${tool.slug}`} kind="tool" title={tool.title} intro={tool.summary} category={tool.category} />)}
          </div>
        </section>
      ) : null}
      {articles.length > 0 ? (
        <section className="s7g-catalog" aria-labelledby="category-guides">
          <h2 id="category-guides" className="s7g-h">{category.label} <span className="s7g-hl">guides</span></h2>
          <div className="s7p-grid">
            {articles.map(article => <PreviewCard key={article.slug} slug={article.slug} href={`/guidebooks/${article.slug}`} kind="guide" title={article.title} intro={article.excerpt || article.summary} category={article.category} />)}
          </div>
        </section>
      ) : null}
      <S7ActionCard tag="Next pillar" heading={nextCategory.label}>
        <Link href={`/category/${nextCategory.slug}`} className="s7g-btn">Open {nextCategory.label} →</Link>
      </S7ActionCard>
    </S7Page>
  )
}
