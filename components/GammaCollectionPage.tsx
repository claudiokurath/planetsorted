import Link from 'next/link'
import { CollectionCatalog } from '@/components/CollectionCatalog'
import { COLLECTION_COPY } from '@/lib/content/collectionCopy'
import { PreviewCard } from '@/components/page/PreviewCard'
import { S7Page, S7Cover, S7Yellow, S7Cards, S7ActionCard } from '@/components/page/ContentPage'

/** The Guides and Tools lists, on the shared page frame. */
export function GammaCollectionPage({ collection }: { collection: keyof typeof COLLECTION_COPY }) {
  const copy = COLLECTION_COPY[collection]
  const guidebook = collection === 'guidebook'

  return (
    <S7Page>
      <S7Cover title={copy.title} eyebrow={guidebook ? 'Guides · Read at your pace' : 'Toolbox · One clear next step'} lede={copy.description} />

      <div className="s7g-catalog">
        <CollectionCatalog type={guidebook ? 'Article' : 'Tool'} />
      </div>

      {!guidebook ? (
        <section className="s7g-catalog" aria-labelledby="money-reset-heading">
          <h2 id="money-reset-heading" className="s7g-h">Money <span className="s7g-hl">Reset</span></h2>
          <div className="s7p-grid">
            <PreviewCard href="/adhd-money-reset" slug="adhd-money-reset" kind="tool" title="The ADHD Money Reset"
              intro="Bring income, bills and money leaks together into a practical plan." category="Wealth" />
          </div>
        </section>
      ) : null}

      {guidebook ? (
        <S7Yellow label="From reading to doing">
          <p className="s7g-tag">From reading to doing</p>
          <h2>Read it here. Keep it handy.</h2>
          <p>Read every guide for free. If you want its practical protocol in your WhatsApp thread, the SOR7ED button is there when you need it.</p>
          <h3>01 · Choose a guide</h3><p>Pick the topic that fits today. No account is needed to read.</p>
          <h3>02 · Take a next step</h3><p>Read the guide and use what helps, at your own pace.</p>
          <h3>03 · Keep the protocol</h3><p>Tap the SOR7ED mark below the guide. Your separate Button account keeps the protocol in your library and sends it to WhatsApp.</p>
        </S7Yellow>
      ) : null}

      <section aria-labelledby="collection-features-heading">
        <div className="s7g-article" style={{ paddingBottom: 0 }}>
          <p className="s7g-lab">{guidebook ? 'Understand your brain' : 'How it works'}</p>
          <h2 id="collection-features-heading">{copy.featureHeading}</h2>
        </div>
        <S7Cards>
          {copy.features.map(feature => (
            <div className="s7g-card" key={feature.title}><h3>{feature.title}</h3><p>{feature.description}</p></div>
          ))}
        </S7Cards>
      </section>

      <S7ActionCard tag="Not sure where to start?" heading="Try the Brain Sorter">
        <Link href="/brain-type" className="s7g-btn">Find my starting point</Link>
      </S7ActionCard>
    </S7Page>
  )
}
