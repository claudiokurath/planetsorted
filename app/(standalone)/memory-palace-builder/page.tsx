import { redirect } from 'next/navigation'
import { getStandaloneMetadata } from '@/lib/standaloneMetadata'

export async function generateMetadata() {
  return getStandaloneMetadata(
    'memory-palace-builder',
    'The Memory Palace Builder',
    'Build a personalised memory palace by linking what you want to remember to vivid images along an imagined route.'
  )
}

export default function MemoryPalaceBuilderPage() {
  redirect('/tools/memory-palace-builder')
}
