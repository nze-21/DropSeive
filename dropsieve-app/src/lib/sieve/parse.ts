import type { Holding, PnlSummary, Trade, Transfer } from './types'

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value)
    return Number.isFinite(n) ? n : null
  }
  return null
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function attributes(item: unknown): Record<string, unknown> {
  if (!item || typeof item !== 'object') return {}
  const record = item as Record<string, unknown>
  const attrs = record.attributes
  return attrs && typeof attrs === 'object' ? (attrs as Record<string, unknown>) : record
}

function tokenId(item: unknown): string | null {
  if (!item || typeof item !== 'object') return null
  const record = item as Record<string, unknown>
  const rel = record.relationships as Record<string, unknown> | undefined
  const token = rel?.token as Record<string, unknown> | undefined
  const data = token?.data as Record<string, unknown> | undefined
  const id = asString(data?.id) ?? asString(record.id)
  if (!id) return null
  // GeckoTerminal ids look like "solana_<mint>". Keep the mint part.
  return id.includes('_') ? (id.split('_').pop() ?? id) : id
}

/**
 * Parse a CoinGecko onchain balances response into holdings.
 * The endpoint returns GeckoTerminal-shaped data; this parser accepts that
 * shape and a flat shape, and drops rows it cannot read instead of guessing.
 * See docs.coingecko.com, Onchain Wallets.
 */
export function parseBalancesResponse(body: unknown): Holding[] {
  if (!body || typeof body !== 'object') return []
  const data = (body as Record<string, unknown>).data
  let rows: unknown[]
  if (Array.isArray(data)) {
    rows = data
  } else if (data && typeof data === 'object') {
    const attrs = attributes(data)
    rows = Array.isArray(attrs.balances) ? attrs.balances : []
  } else {
    return []
  }
  const holdings: Holding[] = []
  for (const item of rows) {
    const attrs = attributes(item)
    const mint = tokenId(item) ?? asString(attrs.token_address) ?? asString(attrs.address)
    if (!mint) continue
    const hasBalanceRaw = asString(attrs.balance_raw) !== null
    const balanceRaw = asString(attrs.balance_raw) ?? asString(attrs.balance) ?? '0'
    const decimals = asNumber(attrs.decimals) ?? 0
    const balanceUi =
      asNumber(attrs.balance_ui) ??
      (hasBalanceRaw ? asNumber(attrs.balance) : null) ??
      (decimals > 0 ? Number(balanceRaw) / 10 ** decimals : Number(balanceRaw) || 0)
    holdings.push({
      mint,
      tokenAccount: asString(attrs.token_account) ?? asString(attrs.account),
      symbol: asString(attrs.symbol) ?? 'UNKNOWN',
      name: asString(attrs.name) ?? asString(attrs.symbol) ?? 'Unknown token',
      balanceRaw,
      decimals,
      balanceUi: Number.isFinite(balanceUi) ? balanceUi : 0,
      usdValue: asNumber(attrs.value_usd) ?? asNumber(attrs.usd_value) ?? 0,
      liquidityUsd:
        asNumber(attrs.total_reserve_in_usd) ?? asNumber(attrs.liquidity_usd) ?? asNumber(attrs.reserve_in_usd) ?? null,
      priceUsd: asNumber(attrs.price_usd) ?? null,
      priceChange24hPct:
        asNumber(attrs.h24_price_change_percentage) ?? asNumber(attrs.price_change_percentage_24h) ?? null,
    })
  }
  return holdings
}

/** Parse a CoinGecko onchain transfers response into inbound/outbound moves. */
export function parseTransfersResponse(body: unknown): Transfer[] {
  if (!body || typeof body !== 'object') return []
  const data = (body as Record<string, unknown>).data
  if (!Array.isArray(data)) return []
  const transfers: Transfer[] = []
  for (const item of data) {
    const attrs = attributes(item)
    const mint = tokenId(item) ?? asString(attrs.token_address)
    if (!mint) continue
    const directionRaw = asString(attrs.direction) ?? asString(attrs.type) ?? ''
    transfers.push({
      mint,
      direction: directionRaw.toLowerCase().includes('out') ? 'out' : 'in',
      amount: asString(attrs.amount) ?? '0',
      txHash: asString(attrs.tx_hash) ?? asString(attrs.transaction_hash),
      timestamp: asString(attrs.block_timestamp) ?? asString(attrs.timestamp),
    })
  }
  return transfers
}

/** Parse a CoinGecko onchain trades response into swap history rows. */
export function parseTradesResponse(body: unknown): Trade[] {
  if (!body || typeof body !== 'object') return []
  const data = (body as Record<string, unknown>).data
  if (!Array.isArray(data)) return []
  const trades: Trade[] = []
  for (const item of data) {
    const attrs = attributes(item)
    const id =
      asString((item as Record<string, unknown>)?.id) ??
      asString(attrs.tx_hash) ??
      asString(attrs.transaction_hash)
    if (!id) continue
    const kindRaw = (asString(attrs.kind) ?? asString(attrs.side) ?? asString(attrs.type) ?? '').toLowerCase()
    const side: 'buy' | 'sell' = kindRaw.includes('sell') ? 'sell' : 'buy'
    const tokenSymbol =
      asString(attrs.to_token_symbol) ??
      asString(attrs.token_symbol) ??
      asString(attrs.symbol) ??
      asString(attrs.from_token_symbol) ??
      'TOKEN'
    trades.push({
      id,
      side,
      tokenSymbol,
      volumeUsd: asNumber(attrs.volume_in_usd) ?? asNumber(attrs.volume_usd) ?? asNumber(attrs.value_usd),
      txHash: asString(attrs.tx_hash) ?? asString(attrs.transaction_hash),
      timestamp: asString(attrs.block_timestamp) ?? asString(attrs.timestamp),
    })
  }
  return trades
}

/** Parse a CoinGecko onchain PnL response. Returns nulls when the fields are absent. */
export function parsePnlResponse(body: unknown): PnlSummary {
  if (!body || typeof body !== 'object') return { realizedUsd: null, unrealizedUsd: null }
  const attrs = attributes((body as Record<string, unknown>).data ?? body)
  return {
    realizedUsd: asNumber(attrs.total_realized_pnl_usd) ?? asNumber(attrs.realized_pnl_usd),
    unrealizedUsd: asNumber(attrs.total_unrealized_pnl_usd) ?? asNumber(attrs.unrealized_pnl_usd),
  }
}
