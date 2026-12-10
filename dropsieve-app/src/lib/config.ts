// DropSieve configuration. Thresholds are the product rule, kept in one
// place so they can change without touching the sieve logic.
export const SIEVE = {
  /** A holding only counts as real if its USD value is above this. */
  realMinUsdValue: 5,
  /** A holding only counts as real if its pool liquidity is above this, in USD. */
  realMinLiquidityUsd: 10_000,
  /** Lamports reclaimed by closing one empty token account. */
  rentLamportsPerTokenAccount: 2_039_280,
  /** SOL reclaimed by closing one empty token account, stated plainly. */
  rentSolPerTokenAccount: 0.00203928,
} as const

export const SOLANA = {
  cluster: 'mainnet' as const,
  /** Wrapped SOL mint, used as the default sweep target. */
  solMint: 'So11111111111111111111111111111111111111112',
  /** USDC mint on Solana. */
  usdcMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  /** SKR, the Solana Mobile token. */
  skrMint: 'SKRskrmtL83pcL4YqLWt6iPefDqwXQWHSw9S9vz94BZ',
} as const

/** Base URL of the DropSieve proxy. Set EXPO_PUBLIC_DROPSIEVE_PROXY_URL in
 *  .env for a live run. Without it the app runs in demo mode only. */
export function getProxyBaseUrl(): string | null {
  const url = process.env.EXPO_PUBLIC_DROPSIEVE_PROXY_URL
  return url && url.trim().length > 0 ? url.replace(/\/$/, '') : null
}
