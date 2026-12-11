export type HoldingKind = 'real' | 'pending' | 'spam' | 'dead'

export interface Holding {
  /** Token mint address. */
  mint: string
  /** Token account address, when the API returns it. */
  tokenAccount: string | null
  symbol: string
  name: string
  /** Raw token balance, in the token's smallest unit. */
  balanceRaw: string
  decimals: number
  /** Human-readable balance. */
  balanceUi: number
  /** USD value of the holding. */
  usdValue: number
  /** Pool liquidity in USD, from CoinGecko. Null when CoinGecko returns none. */
  liquidityUsd: number | null
  /** Price in USD, when CoinGecko returns one. */
  priceUsd: number | null
  /** 24h price change percentage from CoinGecko. Null when CoinGecko returns none. */
  priceChange24hPct?: number | null
}

export interface ClassifiedHolding extends Holding {
  kind: HoldingKind
  /** Why the sieve put it here, in plain words. */
  reason: string
  /** SOL reclaimed by closing this account. 0 unless the account is empty. */
  rentSol: number
}

export interface SieveResult {
  real: ClassifiedHolding[]
  pending: ClassifiedHolding[]
  spam: ClassifiedHolding[]
  dead: ClassifiedHolding[]
  /** Total USD value of real holdings. */
  realUsdTotal: number
  /** Total SOL rent reclaimable by closing dead accounts. */
  deadRentSolTotal: number
  scannedAt: string
}

export interface Transfer {
  mint: string
  direction: 'in' | 'out'
  amount: string
  txHash: string | null
  timestamp: string | null
}

export interface Trade {
  id: string
  side: 'buy' | 'sell'
  tokenSymbol: string
  volumeUsd: number | null
  txHash: string | null
  timestamp: string | null
}

export interface PnlSummary {
  realizedUsd: number | null
  unrealizedUsd: number | null
}
