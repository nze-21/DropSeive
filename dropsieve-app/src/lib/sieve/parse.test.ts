import { describe, expect, it } from 'vitest'
import { parseBalancesResponse, parsePnlResponse, parseTradesResponse, parseTransfersResponse } from './parse'

describe('parseBalancesResponse', () => {
  it('parses the GeckoTerminal shape', () => {
    const body = {
      data: [
        {
          id: 'solana_Mint1111111111111111111111111111111111111111',
          attributes: {
            balance: '2500000000',
            decimals: 9,
            symbol: 'SKR',
            name: 'Seeker',
            value_usd: '42.50',
            total_reserve_in_usd: '1240000',
            price_usd: '17',
          },
        },
      ],
    }
    const holdings = parseBalancesResponse(body)
    expect(holdings).toHaveLength(1)
    expect(holdings[0].mint).toBe('Mint1111111111111111111111111111111111111111')
    expect(holdings[0].usdValue).toBe(42.5)
    expect(holdings[0].liquidityUsd).toBe(1_240_000)
    expect(holdings[0].balanceUi).toBe(2.5)
  })
  it('parses the flat shape', () => {
    const holdings = parseBalancesResponse({
      data: [
        {
          token_address: 'Mint2222222222222222222222222222222222222222',
          balance: '100',
          value_usd: 1,
          liquidity_usd: 5,
        },
      ],
    })
    expect(holdings[0].mint).toBe('Mint2222222222222222222222222222222222222222')
    expect(holdings[0].liquidityUsd).toBe(5)
  })
  it('drops rows without a mint instead of guessing', () => {
    expect(parseBalancesResponse({ data: [{ attributes: { balance: '1' } }] })).toHaveLength(0)
  })
  it('returns an empty list for a missing data field', () => {
    expect(parseBalancesResponse({})).toHaveLength(0)
    expect(parseBalancesResponse(null)).toHaveLength(0)
  })
  it('parses the live CoinGecko wallet_balance attributes.balances shape', () => {
    const holdings = parseBalancesResponse({
      data: {
        id: '86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY',
        type: 'wallet_balance',
        attributes: {
          wallet_address: '86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY',
          balances: [
            {
              network: 'solana',
              address: 'SPCXxcqXj6e5dJDVNovHN8744zkbhM2bYudU45BimGb',
              token_type: 'spl',
              name: 'SpaceX - Backpack Securities',
              symbol: 'SPCX',
              decimals: 6,
              balance_raw: '44510305',
              balance: '44.510305',
              price_usd: '138.17',
              value_usd: '6150.05',
              h24_price_change_percentage: '5.7175',
              total_reserve_in_usd: '4002662.0',
            },
          ],
        },
      },
    })
    expect(holdings).toHaveLength(1)
    expect(holdings[0].mint).toBe('SPCXxcqXj6e5dJDVNovHN8744zkbhM2bYudU45BimGb')
    expect(holdings[0].balanceRaw).toBe('44510305')
    expect(holdings[0].balanceUi).toBeCloseTo(44.510305, 6)
    expect(holdings[0].usdValue).toBeCloseTo(6150.05, 2)
    expect(holdings[0].liquidityUsd).toBe(4_002_662)
    expect(holdings[0].priceChange24hPct).toBeCloseTo(5.7175, 4)
  })
  it('keeps null liquidity when the field is absent', () => {
    const holdings = parseBalancesResponse({
      data: [
        { id: 'solana_Mint3333333333333333333333333333333333333333', attributes: { balance: '1', value_usd: 10 } },
      ],
    })
    expect(holdings[0].liquidityUsd).toBeNull()
  })
})

describe('parseTransfersResponse', () => {
  it('parses inbound and outbound transfers', () => {
    const transfers = parseTransfersResponse({
      data: [
        {
          id: 'solana_Mint1111111111111111111111111111111111111111',
          attributes: { direction: 'in', amount: '5', tx_hash: 'abc' },
        },
        { id: 'solana_Mint2222222222222222222222222222222222222222', attributes: { direction: 'out', amount: '2' } },
      ],
    })
    expect(transfers).toHaveLength(2)
    expect(transfers[0].direction).toBe('in')
    expect(transfers[1].direction).toBe('out')
    expect(transfers[0].txHash).toBe('abc')
  })
  it('returns an empty list for bad input', () => {
    expect(parseTransfersResponse(null)).toHaveLength(0)
  })
})

describe('parseTradesResponse', () => {
  it('parses buy and sell trades with volume in USD', () => {
    const trades = parseTradesResponse({
      data: [
        {
          id: 'trade-1',
          attributes: {
            kind: 'sell',
            from_token_symbol: 'SKR',
            volume_in_usd: '42.50',
            tx_hash: 'tx111',
            block_timestamp: '2026-12-11T10:00:00Z',
          },
        },
        {
          id: 'trade-2',
          attributes: {
            kind: 'buy',
            to_token_symbol: 'USDC',
            volume_in_usd: '15.00',
          },
        },
      ],
    })
    expect(trades).toHaveLength(2)
    expect(trades[0].side).toBe('sell')
    expect(trades[0].tokenSymbol).toBe('SKR')
    expect(trades[0].volumeUsd).toBe(42.5)
    expect(trades[1].side).toBe('buy')
    expect(trades[1].tokenSymbol).toBe('USDC')
  })
  it('returns an empty list for bad input', () => {
    expect(parseTradesResponse(null)).toEqual([])
  })
})

describe('parsePnlResponse', () => {
  it('parses realized and unrealized PnL', () => {
    const pnl = parsePnlResponse({
      data: { attributes: { total_realized_pnl_usd: '12.5', total_unrealized_pnl_usd: '-3' } },
    })
    expect(pnl.realizedUsd).toBe(12.5)
    expect(pnl.unrealizedUsd).toBe(-3)
  })
  it('returns nulls when the fields are absent', () => {
    expect(parsePnlResponse({})).toEqual({ realizedUsd: null, unrealizedUsd: null })
  })
})
