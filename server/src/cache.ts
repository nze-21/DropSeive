// Small in-memory cache. CoinGecko wallet data changes slowly enough that a
// 30 second cache per URL keeps the app under the Analyst rate limit without
// serving stale numbers for long.
export class TtlCache {
  private readonly store = new Map<string, { expiresAt: number; body: string; status: number }>()

  constructor(private readonly ttlMs: number = 30_000) {}

  get(key: string): { body: string; status: number } | null {
    const entry = this.store.get(key)
    if (!entry || Date.now() > entry.expiresAt) {
      this.store.delete(key)
      return null
    }
    return entry
  }

  set(key: string, body: string, status: number): void {
    this.store.set(key, { body, status, expiresAt: Date.now() + this.ttlMs })
  }
}
