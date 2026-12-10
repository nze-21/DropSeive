export const COINGECKO_BASE_URL = 'https://pro-api.coingecko.com/api/v3'

export function buildCoinGeckoUrl(path: string, query: URLSearchParams): string {
  const url = new URL(`${COINGECKO_BASE_URL}${path}`)
  for (const [key, value] of query) url.searchParams.set(key, value)
  return url.toString()
}

export function isValidSolanaAddress(address: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)
}
