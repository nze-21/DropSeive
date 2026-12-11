import { formatCompactUsd } from './format'
import type { ClassifiedHolding } from './types'

export interface NotificationDraft {
  title: string
  body: string
  /** Mint the notification is about, for deep-linking. */
  mint: string
}

/**
 * One notification per new real drop, nothing else. Pending, spam, and dead
 * holdings never produce a notification. The copy states the value and the
 * liquidity so the user can judge it without opening the app.
 */
export function draftRealDropNotifications(drops: readonly ClassifiedHolding[]): NotificationDraft[] {
  return drops.map((holding) => ({
    title: `New airdrop: ${holding.symbol}`,
    body: `${holding.symbol} is worth ${formatCompactUsd(holding.usdValue)} with ${formatCompactUsd(holding.liquidityUsd ?? 0)} of pool liquidity. Tap to sweep it or leave it.`,
    mint: holding.mint,
  }))
}
