# DropSieve proxy

The CoinGecko API key lives here, on this server, and nowhere else. The app
calls this proxy. The proxy adds the key and forwards the call to CoinGecko
or Jupiter.

## Routes

- `GET /api/health` — `{ ok, coingecko: "key-set" | "key-missing" }`
- `GET /api/wallets/:address/balances`
- `GET /api/wallets/:address/transfers?network=solana`
- `GET /api/wallets/:address/trades?network=solana`
- `GET /api/wallets/:address/pnl`
- `GET /api/jupiter/quote?inputMint&outputMint&amount&slippageBps`
- `POST /api/jupiter/swap` — `{ quoteResponse, userPublicKey }`

Responses are cached for 30 seconds per URL. The proxy itself allows 60
requests per minute per IP.

## Run

```bash
cp .env.example .env
# put the CoinGecko key in .env
npm install
npm run dev
```

Deploy it anywhere Node runs, then set `EXPO_PUBLIC_DROPSIEVE_PROXY_URL` in
the app to the deployed URL. Without a deployed proxy the app runs in demo
mode only.
