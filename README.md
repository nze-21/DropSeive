# DropSieve

Seeker wallets collect random tokens. Most are spam. DropSieve watches the
wallet in the background and only notifies the user when a token that arrived
is liquid and worth something. The user can then sweep it into SOL, USDC, or
SKR, or close dead token accounts to reclaim rent.

Built for the Long Tail hackathon, Seeker Mobile Apps track (CoinGecko API x
Superteam Earn). Submissions close Dec 15, 2026, 23:59 UTC. Results Dec 22,
2026.

## Download APK

- **GitHub Release (`v1.0.0`)**: https://github.com/nze-21/DropSieve/releases/tag/v1.0.0
- **Direct Standalone Android APK (EAS `preview`)**: https://expo.dev/artifacts/eas/CWZio-IIDMDb4kkRWrPwHbnSV3Pghuw2Gd8qC2G_w2g.apk
- **Live Proxy**: https://dropsieve-proxy.onrender.com (`/api/health`)

## Screenshots (Android — Live Mainnet Wallet)

| Phantom MWA Connect | Live Mainnet Scan | Scrollable Spam Filter + 24h % |
| --- | --- | --- |
| ![MWA Connect](docs/screenshots/mwa-phantom-connect.jpg) | ![Live Scan](docs/screenshots/live-scan-home.jpg) | ![Spam Scroll](docs/screenshots/live-spam-scroll.jpg) |

## The rule

A holding is real only when both hold:

- USD value above $5
- Pool liquidity above $10,000

Holdings with no price and no liquidity in CoinGecko are placed in **Pending**
("No market yet — cannot verify value or liquidity"). Users can also tap
"Watch for launch" on a holding to move it into Pending. Pending holdings
never send a notification and cannot be swept or closed. The 15-minute
background check re-evaluates Pending holdings; if one later passes $5 value
and $10,000 liquidity, it flips to **Real** and notifies the user.

Everything else is spam and never sends a notification. An empty account is
dead and can be closed. Closing one empty token account returns about
0.002 SOL of rent.

The rule lives in `dropsieve-app/src/lib/sieve/sieve.ts` and is covered by
tests in `sieve.test.ts`. The thresholds are in `src/lib/config.ts`.

## What is in this zip

- `dropsieve-app/` — Expo app (SDK 58), React Native, TypeScript. Scaffolded
  from the official Solana Mobile template with
  `npx solana-mobile@latest create dropsieve-app -t expo-kit-wallet`.
- `server/` — Node proxy. Holds the CoinGecko API key server-side. The app
  never sees the key.
- `DEMO.md` — the exact demo flow for a judge.
- `SUBMIT.md` — what is ready and what Nonso still has to do.

## How it works

1. The app connects a wallet through Mobile Wallet Adapter (template flow,
   kept as-is).
2. The app asks the proxy for the wallet's balances, transfers, trades, and
   PnL. The proxy adds the CoinGecko key and forwards the call to
   CoinGecko. The app never calls CoinGecko directly and never holds a key.
3. The sieve classifies each holding as real, pending, spam, or dead.
4. A background check runs every 15 minutes. It re-evaluates Pending holdings
   and only notifies for a new real holding (including a Pending holding that
   flips to Real). Pending and spam never ping the user.
5. From a real holding, the user can get a Jupiter quote through the proxy
   and sign the swap in their wallet. From a dead holding, the user can sign
   a close-account transaction in their wallet. Both need the wallet to
   approve. Nothing is sent without that approval.

## CoinGecko API use

Data by CoinGecko. The proxy calls these endpoints, all on the Analyst plan
or above:

- `GET /onchain/wallets/{address}/balances` — holdings, USD value, and
  liquidity per holding
- `GET /onchain/networks/solana/wallets/{address}/transfers` — inbound and
  outbound token moves
- `GET /onchain/networks/solana/wallets/{address}/trades` — swap history
- `GET /onchain/wallets/{address}/pnl` — realized and unrealized PnL

"Data by CoinGecko" is shown on the home screen, on each holding card, and
in the detail view, wherever CoinGecko data is shown.

## Solana Mobile use

- Wallet connect, sign, and sign-and-send through Mobile Wallet Adapter,
  using the template's `@wallet-ui/react-native-kit` flow.
- Sweep: Jupiter quote and swap, built through the proxy, signed in the
  wallet, sent to the cluster RPC.
- Close account: SPL Token program close-account instruction, signed in the
  wallet, sent to the cluster RPC.
- No Seeker device is needed to build or demo. Any Android device or
  emulator with the Fake Wallet works. A Seeker Genesis Token is not
  required. SKR is offered as a sweep target.

## Run the app

```bash
cd dropsieve-app
npm install
npm run dev
```

This starts a development build. The app needs a development build, not
Expo Go, because it uses native modules. See `SUBMIT.md` for the APK build.

Demo mode works without a proxy or a wallet. Live mode needs
`EXPO_PUBLIC_DROPSIEVE_PROXY_URL` set to a deployed proxy. Copy
`dropsieve-app/.env.example` to `dropsieve-app/.env` and set it.

## Run the proxy

```bash
cd server
cp .env.example .env
# put the CoinGecko key in .env
npm install
npm run dev
```

The proxy listens on port 3001 by default. Deploy it anywhere Node runs,
then point the app at the deployed URL.

## Checks

From `dropsieve-app/`:

```bash
npm test        # unit tests
npm run typecheck
npm run lint
```

From `server/`:

```bash
npm test
npm run typecheck
npm run build
```

## Layout

```
dropsieve-app/src/
  app/            Expo Router screens (home is DropSieve)
  features/
    dropsieve/    DropSieve screen and holding card
    wallet/       template wallet flows, kept as-is
    cluster/      template cluster/RPC setup, kept as-is
    tools/        template wallet tools, kept as-is
  lib/
    config.ts     thresholds, mints, proxy URL
    sieve/        classification, parsing, notification drafts
    coingecko/    proxy client, no key in the app
    solana/       swap (Jupiter), close-account (SPL Token)
    demo/         seeded demo holdings, labelled as demo
    notifications/ background check and local notifications
server/src/
  index.ts        Express routes, rate limit, key handling
  cache.ts        30-second response cache
  coingecko.ts    URL building and address validation
  rate-limit.ts   per-IP limit for the proxy
```

## Verification Status

- **Verified**: `dropsieve-app` 47/47 unit tests (8 files), TypeScript clean,
  ESLint clean; `server` 5/5 unit tests, TypeScript clean, build clean; live
  Render proxy (`https://dropsieve-proxy.onrender.com`) verified against
  CoinGecko Pro API; Android standalone `preview` APK built on EAS (`20fd9a03`);
  live Phantom MWA connect, Mainnet scan, Pending/Spam classification, and
  alerts verified on an Android device (see screenshots above).
- **Not verified end-to-end on Mainnet**: Live Jupiter swap execution and live
  SPL Token close-account execution are unit-tested (decode round-trip,
  on-chain ATA lookup, and 10-account batch chunking) and demo-verified, but no
  live mainnet swap or close transaction was broadcast during testing.
