# DropSieve

Seeker wallets collect random tokens. Most are spam. DropSieve watches your
Solana wallet in the background and only notifies you when an incoming token is
liquid and worth something. From there you can sweep real drops into SOL, USDC,
or SKR, or close empty token accounts to reclaim about 0.002 SOL of rent each.

Built for the Long Tail hackathon, Seeker Mobile Apps track (CoinGecko API x
Superteam Earn).

## Download & Demo

- **GitHub Release (`v1.0.0` APK)**: https://github.com/nze-21/DropSieve/releases/tag/v1.0.0
- **Direct Standalone Android APK**: https://expo.dev/artifacts/eas/CWZio-IIDMDb4kkRWrPwHbnSV3Pghuw2Gd8qC2G_w2g.apk
- **Live Proxy**: https://dropsieve-proxy.onrender.com (`/api/health`)
- **Demo Video**: Link added upon upload (walkthrough script in [DEMO.md](DEMO.md))

## Screenshots (Android — Live Mainnet Wallet)

| Phantom MWA Connect | Live Mainnet Scan | Scrollable Spam Filter & 24h % |
| --- | --- | --- |
| ![MWA Connect](docs/screenshots/mwa-phantom-connect.jpg) | ![Live Scan](docs/screenshots/live-scan-home.jpg) | ![Spam Scroll](docs/screenshots/live-spam-scroll.jpg) |

## How the Sieve Works

Every holding is placed into one of four groups:

- **Real** — USD value above `$5` AND pool liquidity above `$10,000`. Shows unit
  price, CoinGecko 24h % change (`—` when absent), 24h trend chart, single
  **Sweep**, and batch **Sweep all real**.
- **Pending** — No price and no liquidity in CoinGecko yet (*"No market yet —
  cannot verify value or liquidity"*), or moved here via **Watch for launch**.
  Pending never sends a notification and cannot be swept or closed. The
  15-minute background check re-evaluates Pending holdings; if one later passes
  `$5` value and `$10,000` liquidity, it flips to **Real** and alerts you.
- **Spam** — Below `$5` value or `$10,000` liquidity. Stays muted and never
  sends a notification.
- **Dead** — Zero-balance SPL token account. Can be closed individually or via
  batch **Close all dead** (packed up to 10 close instructions per transaction)
  with total reclaimable rent shown (~0.002 SOL per account).

Switch to **Activity & PnL** for realized/unrealized PnL (`—` when absent),
recent transfers, and DEX trades. **Demo wallet** mode uses clearly labelled
seeded data so judges can test every screen, notification toast, and simulated
sweep/close without real funds.

## How CoinGecko API is Used

Data by CoinGecko. The Android app never calls CoinGecko directly and never
holds an API key. All requests go through the Node/Express proxy in `server/`
(deployed on Render at `https://dropsieve-proxy.onrender.com`), which injects
`x-cg-pro-api-key` server-side from `server/.env` (gitignored) or Render
environment variables. Zero keys exist in the app, repo, or APK.

The proxy calls four CoinGecko Onchain Wallet endpoints (Analyst plan or above),
cached for 30 seconds and rate-limited per IP:

- `GET /onchain/wallets/{address}/balances?networks=solana` — token balances,
  USD value, unit price, 24h % change, and pool liquidity
- `GET /onchain/networks/solana/wallets/{address}/transfers` — inbound and
  outbound token transfers for the Activity feed
- `GET /onchain/networks/solana/wallets/{address}/trades` — DEX swap history
- `GET /onchain/wallets/{address}/pnl?networks=solana` — realized and
  unrealized wallet PnL

"Data by CoinGecko" is displayed on the landing screen, portfolio footer, every
holding row, the detail sheet, and the Activity & PnL view.

## How Solana Mobile is Used

- **Native Android app**: Built with Expo SDK 58, React Native, and TypeScript
  from the official Solana Mobile `expo-kit-wallet` template — not a wrapped
  web app. Defaults to **Solana Mainnet**.
- **Mobile Wallet Adapter (MWA)**: Connects, signs, and sends transactions via
  `@wallet-ui/react-native-kit` (Phantom, Solflare, Seeker wallet, or Fake
  Wallet). Nothing is sent without explicit wallet approval.
- **Jupiter Sweep**: Fetches quotes and swap transactions through the proxy
  into SOL, USDC, or SKR, then signs in the connected wallet (single or batch;
  simulated in Demo mode).
- **SPL Token Close-Account**: Resolves empty token accounts on-chain when
  needed and builds single or batched (up to 10/tx) SPL Token close-account
  instructions to reclaim ~0.002 SOL rent per account (simulated in Demo mode).
- **15-Minute Background Check**: Registered synchronously at app startup
  (`src/lib/notifications/register-task.ts`) with `expo-task-manager`,
  `expo-background-fetch`, and `expo-notifications` so Android can run checks
  even when the app is closed.
- **No Seeker device required**: Works on any Android device or emulator.

## Run Locally (Judge Setup)

### 1. Start the proxy (`server/`)

```bash
cd server
cp .env.example .env
# Add your CoinGecko Analyst API key to COINGECKO_API_KEY in server/.env
npm install
npm run dev
```

Verify health on `http://localhost:3001/api/health` (`{"ok":true,"coingecko":"key-set"}`).
For cloud deployment, deploy `server/` using the included `render.yaml`
blueprint or `server/Dockerfile` and set `COINGECKO_API_KEY` in the host's
environment variables.

### 2. Run the Android app (`dropsieve-app/`)

```bash
cd dropsieve-app
cp .env.example .env
# Set EXPO_PUBLIC_DROPSIEVE_PROXY_URL=https://dropsieve-proxy.onrender.com (or your proxy URL)
npm install
npm run dev
```

Demo mode works out of the box without a proxy or wallet. Because DropSieve
uses native modules (MWA, MMKV, background fetch), run it on the standalone
Android APK above or a development build rather than Expo Go.

## Automated Checks

```bash
# App (47/47 unit tests, typecheck, lint)
cd dropsieve-app && npm test && npm run typecheck && npm run lint

# Proxy server (5/5 unit tests, typecheck, build)
cd server && npm test && npm run typecheck && npm run build
```

## Repo Layout

```text
dropsieve-app/src/
  app/                 Expo Router stack (DropSieve header + Mainnet pill)
  features/dropsieve/  Landing, Portfolio hero, bounded category panels, Activity & PnL
  lib/coingecko/       Proxy-only client (no API key in app)
  lib/sieve/           Real / Pending / Spam / Dead rules, CoinGecko parser, formatter
  lib/solana/          Jupiter sweep + single/batched SPL close-account
  lib/notifications/   Top-level 15-min background fetch + MMKV storage
server/src/            Express proxy for CoinGecko + Jupiter, 30s cache, rate limit
```
