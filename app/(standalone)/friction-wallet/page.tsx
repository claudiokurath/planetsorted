import { redirect } from 'next/navigation'
import { getStandaloneMetadata } from '@/lib/standaloneMetadata'

export async function generateMetadata() {
  return getStandaloneMetadata(
    'friction-wallet',
    'The Friction Wallet',
    'Biometric spend-lock concept simulation: pause payments when stress markers are high and take a 1-minute breathing reset.'
  )
}

export default function FrictionWalletPage() {
  redirect('/tools/friction-wallet')
}
