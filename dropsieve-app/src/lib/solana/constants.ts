import { SOLANA } from '@/lib/config'

export const SOL_MINT = SOLANA.solMint
export const USDC_MINT = SOLANA.usdcMint
export const SKR_MINT = SOLANA.skrMint

export type SweepTarget = 'SOL' | 'USDC' | 'SKR'

export const SWEEP_TARGETS: Record<SweepTarget, { mint: string; label: string }> = {
  SOL: { mint: SOL_MINT, label: 'SOL' },
  USDC: { mint: USDC_MINT, label: 'USDC' },
  SKR: { mint: SKR_MINT, label: 'SKR' },
}

/** Jupiter quote API, reached through the proxy so the app never calls it directly. */
export const JUPITER_QUOTE_PATH = '/api/jupiter/quote'
export const JUPITER_SWAP_PATH = '/api/jupiter/swap'
