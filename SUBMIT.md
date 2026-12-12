# DropSieve submission checklist

Track: Long Tail, Seeker Mobile Apps. Submissions close Dec 15, 2026,
23:59 UTC (Dec 16, 00:59 WAT). Results Dec 22, 2026.

## Done and verified

- [x] Native Android app, Expo SDK 58 + React Native + TypeScript, from the
  official Solana Mobile template (`expo-kit-wallet`).
- [x] Mobile Wallet Adapter connect, sign, and sign-and-send flows (verified
  live with Phantom on Solana Mainnet).
- [x] CoinGecko API as the core: wallet balances (with 24h % change and trend
  charts, `—` when absent), transfers, trades, and PnL through the proxy.
  "Data by CoinGecko" shown wherever data is shown.
- [x] API key only on the server (`server/.env` gitignored and Render env vars).
  Zero `.env` files or keys in the app, repo, or APK (`git ls-files` verified).
- [x] Sieve rule: Real (> $5 value and > $10,000 liquidity), Pending (no market
  yet / "Watch for launch", re-evaluated every 15 min), Spam, and Dead.
- [x] Background check registered synchronously at app startup (`register-task.ts`)
  + non-blocking top notification toast. Pending and spam never ping the user.
- [x] Single and Batch Sweep into SOL/USDC/SKR via Jupiter, signed in the wallet.
- [x] Single and Batch Close dead token accounts (chunked up to 10/tx, on-chain
  ATA lookup when `token_account` is absent), ~0.002 SOL rent per account.
- [x] Activity & PnL view wired to CoinGecko transfers, trades, and PnL.
- [x] Demo Wallet mode with seeded data, labelled as demo, for judges using
  Fake Wallet.
- [x] CoinGecko Analyst key claimed and verified live on Render proxy:
  `https://dropsieve-proxy.onrender.com` (`/api/health` -> `key-set`).
- [x] Standalone Android `preview` APK built on EAS (`20fd9a03-3692-4bfe-af61-12916cdacfa4`):
  `https://expo.dev/artifacts/eas/CWZio-IIDMDb4kkRWrPwHbnSV3Pghuw2Gd8qC2G_w2g.apk`
- [x] Public GitHub repo (`https://github.com/nze-21/DropSieve`) with steady
  commit history, `v1.0.0` release tag, and 3 live Android phone screenshots in
  `docs/screenshots/` linked from `README.md`.
- [x] Tests green: `dropsieve-app` 47/47 unit tests (8 files), `typecheck`
  clean, `lint` clean; `server` 5/5 unit tests, `typecheck` clean, `build` clean.

## Still open before clicking Submit

- [ ] Publish the `v1.0.0` GitHub Release UI entry at
  `https://github.com/nze-21/DropSieve/releases/new?tag=v1.0.0` and attach
  `DropSieve-v1.0.0.apk` (already downloaded locally).
- [ ] Install the final standalone `preview` APK (`CWZio-...apk`) on your
  Android phone and run one full pass of `DEMO.md` (Demo + Live, Batch
  Sweep/Close, Activity & PnL, Pending).
- [ ] Record the demo video, max 3 minutes, following `DEMO.md`. Upload to
  YouTube, Loom, or X (viewable by anyone with the link) once approved.
- [ ] Submit on Superteam Earn, Seeker Mobile Apps track, before
  Dec 15, 23:59 UTC (only when Nonso says go): public GitHub repo, APK link,
  demo video, project name, how CoinGecko API is used, how Solana Mobile is
  used, team X handles.

## Honest verification notes

- Live Phantom MWA connect, Mainnet CoinGecko scan, Pending/Spam filtering,
  24h % display, and alert toggles were verified on an Android phone.
- Live Mainnet Jupiter swap execution and live SPL Token close-account
  execution are unit-tested (`swap.test.ts`, `close-account.test.ts`) and
  demo-simulated, but have not been broadcast with real mainnet funds yet.
