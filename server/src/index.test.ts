import { describe, expect, it } from 'vitest'
import { buildCoinGeckoUrl, isValidSolanaAddress } from './coingecko.js'
import { TtlCache } from './cache.js'
import { createRateLimiter } from './rate-limit.js'

describe('isValidSolanaAddress', () => {
  it('accepts a base58 address', () => {
    expect(isValidSolanaAddress('So11111111111111111111111111111111111111112')).toBe(true)
  })
  it('rejects an empty string and an Ethereum address', () => {
    expect(isValidSolanaAddress('')).toBe(false)
    expect(isValidSolanaAddress('0x9642b23ed1e01df1092b92641051881a322f5d4e')).toBe(false)
  })
})

describe('buildCoinGeckoUrl', () => {
  it('builds a balances URL', () => {
    expect(buildCoinGeckoUrl('/onchain/wallets/abc/balances', new URLSearchParams())).toBe(
      'https://pro-api.coingecko.com/api/v3/onchain/wallets/abc/balances',
    )
  })
})

describe('TtlCache', () => {
  it('returns a stored entry and drops it after expiry', async () => {
    const cache = new TtlCache(10)
    cache.set('k', '{}', 200)
    expect(cache.get('k')?.status).toBe(200)
    await new Promise((r) => setTimeout(r, 20))
    expect(cache.get('k')).toBeNull()
  })
})

describe('createRateLimiter', () => {
  it('allows up to the limit and then blocks', () => {
    const allow = createRateLimiter({ windowMs: 60_000, max: 2 })
    expect(allow('1.2.3.4')).toBe(true)
    expect(allow('1.2.3.4')).toBe(true)
    expect(allow('1.2.3.4')).toBe(false)
    expect(allow('5.6.7.8')).toBe(true)
  })
})
