import { describe, expect, it } from 'vitest'
import { draftRealDropNotifications } from './notify'
import { sieveHoldings } from './sieve'
import type { Holding } from './types'

function holding(mint: string): Holding {
  return {
    mint,
    tokenAccount: null,
    symbol: 'SKR',
    name: 'Seeker',
    balanceRaw: '1000000000',
    decimals: 9,
    balanceUi: 1,
    usdValue: 42.5,
    liquidityUsd: 1_240_000,
    priceUsd: 42.5,
  }
}

describe('draftRealDropNotifications', () => {
  it('drafts one notification per new real drop', () => {
    const result = sieveHoldings([holding('A'), holding('B')])
    const drafts = draftRealDropNotifications(result.real)
    expect(drafts).toHaveLength(2)
    expect(drafts[0].title).toBe('New airdrop: SKR')
    expect(drafts[0].body).toContain('$42.50')
    expect(drafts[0].mint).toBe('A')
  })
  it('drafts nothing for an empty list', () => {
    expect(draftRealDropNotifications([])).toHaveLength(0)
  })
})
