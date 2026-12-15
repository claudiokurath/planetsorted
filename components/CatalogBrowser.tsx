'use client'

import { useState } from 'react'
import { CATEGORY_LIST } from '@/lib/categoryStyles'
import type { CatalogItem, CollectionType } from '@/components/CollectionCatalog'
import { PreviewCard } from '@/components/page/PreviewCard'
import { PreviewCardMotion } from '@/components/page/PreviewCardMotion'
import './CatalogBrowser.css'

export function CatalogBrowser({ items, type }: { items: CatalogItem[]; type: CollectionType }) {
  const [category, setCategory] = useState('All')
  const shown = category === 'All' ? items : items.filter(item => item.category === category)
  const route = type === 'Tool' ? '/tools' : '/guidebooks'
  const label = type === 'Tool' ? 'tools' : 'guides'
  return <div className="sorted-catalog-browser">
    <div role="group" aria-label={`Filter ${label} by topic`} className="sorted-catalog-filters">
      {['All', ...CATEGORY_LIST.filter(topic => items.some(item => item.category === topic.label)).map(item => item.label)].map(name => <button type="button" key={name} aria-pressed={name === category} onClick={() => setCategory(name)}>{name}</button>)}
    </div>
    <p className="sorted-catalog-count" role="status" aria-live="polite">{shown.length} {shown.length === 1 ? type === 'Tool' ? 'tool' : 'guide' : label}{category !== 'All' ? ` in ${category}` : ''}</p>
    {shown.length ? <div className="s7p-grid">
      <PreviewCardMotion />
      {shown.map(item => <PreviewCard key={item.slug} slug={item.slug} href={`${route}/${item.slug}`} kind={type === 'Tool' ? 'tool' : 'guide'} title={item.title}
        intro={(type === 'Article' ? item.excerpt || item.summary : item.summary || item.excerpt) || undefined} category={item.category} />)}
    </div> : <div className="sorted-catalog-empty"><p>Nothing published in {category} yet.</p><button type="button" onClick={() => setCategory('All')}>Show all {label} →</button></div>}
  </div>
}
