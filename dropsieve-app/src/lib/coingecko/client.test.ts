import { describe, expect, it, vi } from 'vitest'
import { CoinGeckoClient } from './client'

describe('CoinGeckoClient', () => {
  it('calls the proxy balances route and parses the response', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        data: [
          {
            id: 'solana_Mint1111111111111111111111111111111111111111',
            attributes: {
              balance: '1000000000',
              decimals: 9,
              symbol: 'SKR',
              value_usd: 10,
              total_reserve_in_usd: 50000,
            },
          },
        ],
      }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    const client = new CoinGeckoClient('https://proxy.example')
    const holdings = await client.getBalances('Wallet11111111111111111111111111111111111111')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://proxy.example/api/wallets/Wallet11111111111111111111111111111111111111/balances',
      { headers: { accept: 'application/json' } },
    )
    expect(holdings).toHaveLength(1)
    expect(holdings[0].symbol).toBe('SKR')
    vi.unstubAllGlobals()
  })
  it('throws a typed error on a non-200 response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 429, json: async () => ({}) })),
    )
    const client = new CoinGeckoClient('https://proxy.example')
    await expect(client.getBalances('Wallet11111111111111111111111111111111111111')).rejects.toThrow('429')
    vi.unstubAllGlobals()
  })
  it('returns null from fromEnv when no proxy URL is set', () => {
    delete process.env.EXPO_PUBLIC_DROPSIEVE_PROXY_URL
    expect(CoinGeckoClient.fromEnv()).toBeNull()
  })
})
