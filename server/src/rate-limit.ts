// Per-IP rate limit for the proxy itself. This is not a substitute for the
// CoinGecko limit; it stops one client from burning the shared key.
export function createRateLimiter(args: { windowMs: number; max: number }) {
  const hits = new Map<string, number[]>()
  return (ip: string): boolean => {
    const now = Date.now()
    const list = (hits.get(ip) ?? []).filter((t) => now - t < args.windowMs)
    list.push(now)
    hits.set(ip, list)
    return list.length <= args.max
  }
}
