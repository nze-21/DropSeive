import { describe, expect, it } from 'vitest'
import { classifyHolding, findNewRealDrops, mintSet, sieveHoldings } from './sieve'
import type { Holding } from './types'

function holding(overrides: Partial<Holding> = {}): Holding {
  return {
    mint: 'Mint1111111111111111111111111111111111111111',
    tokenAccount: 'Acct11111111111111111111111111111111111111',
    symbol: 'TKN',
    name: 'Token',
    balanceRaw: '1000000000',
    decimals: 9,
    balanceUi: 1,
    usdValue: 50,
    liquidityUsd: 100_000,
    priceUsd: 50,
    ...overrides,
  }
}

describe('classifyHolding', () => {
  it('marks a liquid holding above both floors as real', () => {
    expect(classifyHolding(holding()).kind).toBe('real')
  })
  it('marks a holding at exactly the value floor as spam', () => {
    expect(classifyHolding(holding({ usdValue: 5 })).kind).toBe('spam')
  })
  it('marks a holding at exactly the liquidity floor as spam', () => {
    expect(classifyHolding(holding({ liquidityUsd: 10_000 })).kind).toBe('spam')
  })
  it('marks a low-value holding as spam even with high liquidity', () => {
    expect(classifyHolding(holding({ usdValue: 0.02, liquidityUsd: 500_000 })).kind).toBe('spam')
  })
  it('marks an illiquid holding as spam even with high value', () => {
    expect(classifyHolding(holding({ usdValue: 100, liquidityUsd: 240 })).kind).toBe('spam')
  })
  it('marks a zero-balance holding as dead with rent', () => {
    const result = classifyHolding(holding({ balanceUi: 0, balanceRaw: '0', usdValue: 0, liquidityUsd: 0 }))
    expect(result.kind).toBe('dead')
    expect(result.rentSol).toBeCloseTo(0.00203928, 8)
  })
  it('treats missing liquidity as spam, never as real', () => {
    expect(classifyHolding(holding({ liquidityUsd: null })).kind).toBe('spam')
  })
  it('treats zero liquidity as spam', () => {
    expect(classifyHolding(holding({ liquidityUsd: 0 })).kind).toBe('spam')
  })
  it('gives a real holding a reason that states value and liquidity', () => {
    expect(classifyHolding(holding()).reason).toContain('$50.00')
  })
  it('gives a dead holding no rent when it is not dead', () => {
    expect(classifyHolding(holding()).rentSol).toBe(0)
  })
  it('marks a holding with no price and no liquidity as pending', () => {
    const res = classifyHolding(holding({ usdValue: 0, priceUsd: null, liquidityUsd: null }))
    expect(res.kind).toBe('pending')
    expect(res.reason).toBe('No market yet — cannot verify value or liquidity.')
    expect(res.rentSol).toBe(0)
  })
  it('moves a watched holding into pending until it passes the real sieve', () => {
    const watched = new Set(['WatchMint11111111111111111111111111111111111'])
    const stillPending = classifyHolding(
      holding({ mint: 'WatchMint11111111111111111111111111111111111', usdValue: 1, liquidityUsd: 200 }),
      watched,
    )
    expect(stillPending.kind).toBe('pending')

    const launched = classifyHolding(
      holding({ mint: 'WatchMint11111111111111111111111111111111111', usdValue: 25, liquidityUsd: 50_000 }),
      watched,
    )
    expect(launched.kind).toBe('real')
  })
})

describe('sieveHoldings', () => {
  it('splits real, pending, spam, and dead and totals real value and dead rent', () => {
    const result = sieveHoldings([
      holding({ mint: 'A', usdValue: 50, liquidityUsd: 100_000 }),
      holding({ mint: 'P', usdValue: 0, priceUsd: null, liquidityUsd: null }),
      holding({ mint: 'B', usdValue: 0.02, liquidityUsd: 12 }),
      holding({ mint: 'C', balanceUi: 0, balanceRaw: '0', usdValue: 0, liquidityUsd: 0 }),
      holding({ mint: 'D', balanceUi: 0, balanceRaw: '0', usdValue: 0, liquidityUsd: 0 }),
    ])
    expect(result.real).toHaveLength(1)
    expect(result.pending).toHaveLength(1)
    expect(result.spam).toHaveLength(1)
    expect(result.dead).toHaveLength(2)
    expect(result.realUsdTotal).toBe(50)
    expect(result.deadRentSolTotal).toBeCloseTo(0.00407856, 8)
  })
  it('returns empty groups for an empty wallet', () => {
    const result = sieveHoldings([])
    expect(result.real).toHaveLength(0)
    expect(result.pending).toHaveLength(0)
    expect(result.realUsdTotal).toBe(0)
    expect(result.deadRentSolTotal).toBe(0)
  })
})

describe('findNewRealDrops', () => {
  it('returns only real holdings not seen before', () => {
    const result = sieveHoldings([holding({ mint: 'A' }), holding({ mint: 'B' })])
    expect(findNewRealDrops(new Set(['A']), result).map((h) => h.mint)).toEqual(['B'])
  })
  it('returns nothing when every real holding was seen before', () => {
    const result = sieveHoldings([holding({ mint: 'A' })])
    expect(findNewRealDrops(new Set(['A']), result)).toHaveLength(0)
  })
  it('never returns spam or pending as a new drop', () => {
    const result = sieveHoldings([
      holding({ mint: 'B', usdValue: 0.01, liquidityUsd: 1 }),
      holding({ mint: 'P', usdValue: 0, priceUsd: null, liquidityUsd: null }),
    ])
    expect(findNewRealDrops(new Set(), result)).toHaveLength(0)
  })
  it('notifies when a pending holding flips to real on a later scan', () => {
    const firstScan = sieveHoldings([holding({ mint: 'LAUNCH', usdValue: 0, priceUsd: null, liquidityUsd: null })])
    expect(firstScan.pending).toHaveLength(1)
    expect(findNewRealDrops(new Set(), firstScan)).toHaveLength(0)

    const seenRealMints = mintSet(firstScan.real)
    const secondScan = sieveHoldings([holding({ mint: 'LAUNCH', usdValue: 32, liquidityUsd: 85_000 })])
    expect(secondScan.real).toHaveLength(1)
    expect(findNewRealDrops(seenRealMints, secondScan).map((h) => h.mint)).toEqual(['LAUNCH'])
  })
})

describe('mintSet', () => {
  it('collects mints', () => {
    expect(mintSet([holding({ mint: 'A' }), holding({ mint: 'B' })])).toEqual(new Set(['A', 'B']))
  })
})
