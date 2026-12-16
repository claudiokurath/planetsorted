import { redirect } from 'next/navigation'
import { getStandaloneMetadata } from '@/lib/standaloneMetadata'

export async function generateMetadata() {
  return getStandaloneMetadata(
    'doom-box-decoder',
    'Doom Box Decoder',
    'Label boxes with quick notes, then search a digital inventory to find packed belongings without opening every box.'
  )
}

export default function DoomBoxDecoderPage() {
  redirect('/tools/doom-box-decoder')
}
