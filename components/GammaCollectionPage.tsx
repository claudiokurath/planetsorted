import Link from 'next/link'
import { CollectionCatalog } from '@/components/CollectionCatalog'
import { COLLECTION_COPY } from '@/lib/content/collectionCopy'
import { PreviewCard } from '@/components/page/PreviewCard'
import { S7Page, S7Cover, S7Text, S7Summary, S7ActionCard } from '@/components/page/ContentPage'

/** The Guides and Tools lists, on the shared page frame. */
export function GammaCollectionPage({ collection }: { collection: keyof typeof COLLECTION_COPY }) {
  const copy = COLLECTION_COPY[collection]
  const guidebook = collection === 'guidebook'

  return (
    <S7Page wide>
      <S7Cover title={copy.title} eyebrow={guidebook ? 'Workshop · Guides' : 'Workshop · Tools'} lede={copy.description} />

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

      <S7Text>
        {guidebook ? (
          <S7Summary label="From reading to doing">
            <p>Read it here. Keep it handy.</p>
            <p>Read every guide for free. If you want its practical protocol in your WhatsApp thread, the SOR7ED button is there when you need it.</p>
            <ul>
              <li><strong>Choose a guide.</strong> Pick the topic that fits today. No account is needed to read.</li>
              <li><strong>Take a next step.</strong> Read the guide and use what helps, at your own pace.</li>
              <li><strong>Keep the protocol.</strong> Tap the SOR7ED mark below the guide. Your separate Button account keeps the protocol in your library and sends it to WhatsApp.</li>
            </ul>
          </S7Summary>
        ) : null}
        <h2 id="collection-features-heading">{copy.featureHeading}</h2>
        <ul>{copy.features.map(feature => <li key={feature.title}><strong>{feature.title}.</strong> {feature.description}</li>)}</ul>
      </S7Text>

      <S7ActionCard tag="Not sure where to start?" heading="Try the Brain Sorter">
        <Link href="/brain-type" className="s7g-btn">Find my starting point</Link>
      </S7ActionCard>
    </S7Page>
  )
}
