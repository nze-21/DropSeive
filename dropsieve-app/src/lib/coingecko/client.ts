import { getProxyBaseUrl } from '@/lib/config'
import { parseBalancesResponse, parsePnlResponse, parseTradesResponse, parseTransfersResponse } from '@/lib/sieve/parse'
import type { Holding, PnlSummary, Trade, Transfer } from '@/lib/sieve/types'

export class CoinGeckoProxyError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'CoinGeckoProxyError'
    this.status = status
  }
}

/**
 * Client for the DropSieve proxy only. The CoinGecko API key lives on the
 * server, never in this app, so there is no key here to leak. All calls go
 * through the proxy, which adds the key server-side.
 */
export class CoinGeckoClient {
  constructor(private readonly baseUrl: string) {}

  static fromEnv(): CoinGeckoClient | null {
    const baseUrl = getProxyBaseUrl()
    return baseUrl ? new CoinGeckoClient(baseUrl) : null
  }

  private async getJson(path: string): Promise<unknown> {
    const response = await fetch(`${this.baseUrl}${path}`, { headers: { accept: 'application/json' } })
    if (!response.ok) {
      throw new CoinGeckoProxyError(`Proxy returned ${response.status} for ${path}`, response.status)
    }
    return (await response.json()) as unknown
  }

  async getBalances(address: string): Promise<Holding[]> {
    return parseBalancesResponse(await this.getJson(`/api/wallets/${encodeURIComponent(address)}/balances`))
  }

  async getTransfers(address: string): Promise<Transfer[]> {
    return parseTransfersResponse(
      await this.getJson(`/api/wallets/${encodeURIComponent(address)}/transfers?network=solana`),
    )
  }

  async getTrades(address: string): Promise<Trade[]> {
    return parseTradesResponse(
      await this.getJson(`/api/wallets/${encodeURIComponent(address)}/trades?network=solana`),
    )
  }

  async getPnl(address: string): Promise<PnlSummary> {
    return parsePnlResponse(await this.getJson(`/api/wallets/${encodeURIComponent(address)}/pnl`))
  }

  async getHealth(): Promise<{ ok: boolean; coingecko: string }> {
    const body = (await this.getJson('/api/health')) as { ok?: boolean; coingecko?: string }
    return { ok: body.ok === true, coingecko: body.coingecko ?? 'unknown' }
  }
}
