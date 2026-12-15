import { publicPageMetadata } from '@/lib/seo'
import type { Metadata } from 'next'
import { S7Page, S7Cover, S7Text } from '@/components/page/ContentPage'

export const metadata: Metadata = publicPageMetadata({
  "title": "Cookie policy",
  "description": "How Planet Sorted uses cookies and similar technology to support the website and your account.",
  "path": "/cookies"
})

export default function CookiesPage() {
  return (
    <S7Page>
      <S7Cover title="Cookie Policy" eyebrow="Legal" />
      <S7Text>
      <p className="s7g-small">Last updated: August 2026</p>

      <p>
        We believe in keeping things simple, fast, and secure. That applies to how we use cookies, too.
      </p>

      <h2>Only Strictly Necessary Cookies</h2>
      <p>
        SOR7ED only uses <strong>strictly necessary session cookies</strong>. These are required to keep you securely signed in to your dashboard using your magic link. Without these cookies, the site would not be able to remember your login session as you navigate between pages.
      </p>

      <h2>No Third-Party Tracking or Ads</h2>
      <p>
        We do not use analytics cookies, advertising cookies, retargeting pixels, or third-party tracking services. Your browsing activity on this site is not tracked or shared.
      </p>

      <h2>Why there is no Cookie Banner</h2>
      <p>
        Because we only use cookies that are strictly necessary for the operation of the service (under GDPR and PECR rules), we are not legally required to show a cookie consent banner. We prefer to keep your screen clean and clutter-free.
      </p>

      <p>
        If you have any questions, feel free to email us at <a href="mailto:hello@planetsorted.com">hello@planetsorted.com</a>.
      </p>
      </S7Text>
    </S7Page>
  )
}
