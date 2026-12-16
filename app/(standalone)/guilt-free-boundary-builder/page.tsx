import { redirect } from 'next/navigation'
import { getStandaloneMetadata } from '@/lib/standaloneMetadata'

export async function generateMetadata() {
  return getStandaloneMetadata(
    'guilt-free-boundary-builder',
    'The Guilt-Free Boundary Builder',
    'Draft softer, neutral or firmer boundary messages, plus a no-explanation option and ready replies to likely pushback.'
  )
}

export default function GuiltFreeBoundaryBuilderPage() {
  redirect('/tools/guilt-free-boundary-builder')
}
