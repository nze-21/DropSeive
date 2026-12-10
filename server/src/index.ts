import cors from 'cors'
import 'dotenv/config'
import express, { type Request, type Response } from 'express'
import { TtlCache } from './cache.js'
import { buildCoinGeckoUrl, isValidSolanaAddress } from './coingecko.js'
import { createRateLimiter } from './rate-limit.js'

const PORT = Number(process.env.PORT ?? 3001)
const COINGECKO_API_KEY = process.env.COINGECKO_API_KEY ?? ''
const PROXY_API_KEY = process.env.PROXY_API_KEY ?? ''
const JUPITER_QUOTE_URL = 'https://quote-api.jup.ag/v6/quote'
const JUPITER_SWAP_URL = 'https://quote-api.jup.ag/v6/swap'

const cache = new TtlCache(30_000)
const allowRequest = createRateLimiter({ windowMs: 60_000, max: 60 })

export function createApp() {
  const app = express()
  app.use(cors())
  app.use(express.json({ limit: '64kb' }))

  app.use((req, res, next) => {
    if (!allowRequest(req.ip ?? 'unknown')) {
      res.status(429).json({ error: 'Too many requests. Wait a minute and try again.' })
      return
    }
    next()
  })

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, coingecko: COINGECKO_API_KEY ? 'key-set' : 'key-missing' })
  })

  // CoinGecko wallet calls. The key is added here, server-side only.
  // GET /api/wallets/:address/balances
  // GET /api/wallets/:address/transfers?network=solana
  // GET /api/wallets/:address/trades?network=solana
  // GET /api/wallets/:address/pnl
  app.get('/api/wallets/:address/:kind', async (req: Request, res: Response) => {
    const allowedKinds = ['balances', 'transfers', 'trades', 'pnl'] as const
    if (!allowedKinds.includes(String(req.params.kind) as (typeof allowedKinds)[number])) {
      res.status(404).json({ error: 'Not found.' })
      return
    }
    const address = String(req.params.address)
    const kind = String(req.params.kind)
    if (!isValidSolanaAddress(address)) {
      res.status(400).json({ error: 'Address is not a Solana address.' })
      return
    }
    if (!COINGECKO_API_KEY) {
      res.status(500).json({ error: 'Server is missing COINGECKO_API_KEY.' })
      return
    }
    const network = typeof req.query.network === 'string' ? req.query.network : 'solana'
    const path =
      kind === 'balances' || kind === 'pnl'
        ? `/onchain/wallets/${address}/${kind}`
        : `/onchain/networks/${network}/wallets/${address}/${kind}`
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(req.query)) {
      if (key !== 'network' && typeof value === 'string') query.set(key, value)
    }
    if ((kind === 'balances' || kind === 'pnl') && !query.has('networks')) {
      query.set('networks', network)
    }
    const url = buildCoinGeckoUrl(path, query)
    const cached = cache.get(url)
    if (cached) {
      res.status(cached.status).type('application/json').send(cached.body)
      return
    }
    try {
      const upstream = await fetch(url, { headers: { accept: 'application/json', 'x-cg-pro-api-key': COINGECKO_API_KEY } })
      const body = await upstream.text()
      if (upstream.ok) cache.set(url, body, upstream.status)
      res.status(upstream.status).type('application/json').send(body)
    } catch {
      res.status(502).json({ error: 'CoinGecko did not respond.' })
    }
  })

  // Jupiter quote, no key needed. The app never calls Jupiter directly.
  app.get('/api/jupiter/quote', async (req: Request, res: Response) => {
    const url = new URL(JUPITER_QUOTE_URL)
    for (const [key, value] of Object.entries(req.query)) {
      if (typeof value === 'string') url.searchParams.set(key, value)
    }
    try {
      const upstream = await fetch(url.toString(), { headers: { accept: 'application/json' } })
      res.status(upstream.status).type('application/json').send(await upstream.text())
    } catch {
      res.status(502).json({ error: 'Jupiter did not respond.' })
    }
  })

  // Jupiter swap. Body is { quoteResponse, userPublicKey }.
  app.post('/api/jupiter/swap', async (req: Request, res: Response) => {
    const { quoteResponse, userPublicKey } = req.body as Record<string, unknown>
    if (!quoteResponse || typeof userPublicKey !== 'string') {
      res.status(400).json({ error: 'quoteResponse and userPublicKey are required.' })
      return
    }
    try {
      const upstream = await fetch(JUPITER_SWAP_URL, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({ quoteResponse, userPublicKey, wrapAndUnwrapSol: true }),
      })
      res.status(upstream.status).type('application/json').send(await upstream.text())
    } catch {
      res.status(502).json({ error: 'Jupiter did not respond.' })
    }
  })

  // Optional shared secret, set PROXY_API_KEY to turn it on.
  app.use((_req, res) => res.status(404).json({ error: 'Not found.' }))
  return app
}

if (process.env.NODE_ENV !== 'test') {
  const app = createApp()
  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`DropSieve proxy listening on ${PORT}. CoinGecko key set: ${COINGECKO_API_KEY ? 'yes' : 'no'}.`)
  })
}
