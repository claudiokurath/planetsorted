import Link from 'next/link'
import { AppInstall } from '@/components/AppInstall'
import { publicPageMetadata } from '@/lib/seo'
import { S7Page, S7Cover, S7Text, S7ActionCard } from '@/components/page/ContentPage'

export const metadata = publicPageMetadata({ title: 'SOR7ED on your phone', path: '/install', description: 'Add SOR7ED to your iPhone or Android home screen for quick access to tools and guidebooks.' })

export default function InstallPage() {
  return (
    <S7Page>
      <S7Cover title="One tap. One clear next step." eyebrow="SOR7ED on your phone" lede="Keep the tools and guidebooks on your home screen, with your SOR7ED scribble icon. Free to add. No app-store download needed." />
      <S7Text>
        <div className="s7g-install"><AppInstall /></div>
        <p>This is the live website in a home-screen app. You need an internet connection. WhatsApp opens separately. Sign in inside this version if needed; a sign-in link opened in another browser may only sign in that browser.</p>
      </S7Text>
      <S7ActionCard tag="Start here" heading="Not sure where to begin?">
        <Link className="s7g-btn" href="/brain-type">Find your starting point →</Link>
      </S7ActionCard>
    </S7Page>
  )
}
