import { SIEVE } from '@/lib/config'
import { formatCompactUsd } from './format'
import type { ClassifiedHolding, Holding, SieveResult } from './types'

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/**
 * The sieve rule. A holding is real only when both conditions hold:
 * USD value above the threshold and pool liquidity above the threshold.
 * Anything else is spam, and an empty account is dead.
 *
 * Missing liquidity data never counts as real. It is treated as spam with
 * the reason stated, because the app cannot prove the token is liquid.
 */
export function classifyHolding(holding: Holding, watchedMints?: ReadonlySet<string>): ClassifiedHolding {
  const usdValue = isFiniteNumber(holding.usdValue) ? holding.usdValue : 0
  const liquidity = holding.liquidityUsd
  const balance = isFiniteNumber(holding.balanceUi) ? holding.balanceUi : 0

  if (balance === 0) {
    return {
      ...holding,
      kind: 'dead',
      reason: 'Balance is zero. The account holds nothing and can be closed.',
      rentSol: SIEVE.rentSolPerTokenAccount,
    }
  }

  if (isFiniteNumber(liquidity) && usdValue > SIEVE.realMinUsdValue && liquidity > SIEVE.realMinLiquidityUsd) {
    return {
      ...holding,
      kind: 'real',
      reason: `Worth ${formatCompactUsd(usdValue)} with ${formatCompactUsd(liquidity)} of pool liquidity.`,
      rentSol: 0,
    }
  }

  const hasNoMarket = !isFiniteNumber(liquidity) && (!isFiniteNumber(holding.priceUsd) || usdValue === 0)
  if (hasNoMarket || watchedMints?.has(holding.mint)) {
    return {
      ...holding,
      kind: 'pending',
      reason: 'No market yet — cannot verify value or liquidity.',
      rentSol: 0,
    }
  }

  if (!isFiniteNumber(liquidity)) {
    return {
      ...holding,
      kind: 'spam',
      reason: 'CoinGecko returned no liquidity for this token, so it cannot be shown to be liquid.',
      rentSol: 0,
    }
  }

  if (usdValue <= SIEVE.realMinUsdValue) {
    return {
      ...holding,
      kind: 'spam',
      reason: `Worth ${formatCompactUsd(usdValue)}, below the ${formatCompactUsd(SIEVE.realMinUsdValue)} floor.`,
      rentSol: 0,
    }
  }

  return {
    ...holding,
    kind: 'spam',
    reason: `Pool liquidity is ${formatCompactUsd(liquidity)}, below the ${formatCompactUsd(SIEVE.realMinLiquidityUsd)} floor.`,
    rentSol: 0,
  }
}

export function sieveHoldings(
  holdings: Holding[],
  scannedAt = new Date().toISOString(),
  watchedMints?: ReadonlySet<string>,
): SieveResult {
  const classified = holdings.map((h) => classifyHolding(h, watchedMints))
  const real = classified.filter((h) => h.kind === 'real')
  const pending = classified.filter((h) => h.kind === 'pending')
  const spam = classified.filter((h) => h.kind === 'spam')
  const dead = classified.filter((h) => h.kind === 'dead')
  return {
    real,
    pending,
    spam,
    dead,
    realUsdTotal: real.reduce((sum, h) => sum + h.usdValue, 0),
    deadRentSolTotal: dead.reduce((sum, h) => sum + h.rentSol, 0),
    scannedAt,
  }
}

/**
 * New real drops since the last scan. Only mints that were not in the
 * previous scan and are classified real now. This is the notification rule:
 * nothing else is allowed to ping the user.
 */
export function findNewRealDrops(previousMints: ReadonlySet<string>, current: SieveResult): ClassifiedHolding[] {
  return current.real.filter((h) => !previousMints.has(h.mint))
}

export function mintSet(holdings: readonly Holding[]): Set<string> {
  return new Set(holdings.map((h) => h.mint))
}
