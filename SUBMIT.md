# DropSieve submission checklist

Track: Long Tail, Seeker Mobile Apps. Submissions close Dec 15, 2026,
23:59 UTC (Dec 16, 00:59 WAT). Results Dec 22, 2026.

## Ready in this zip

- [x] Native Android app, Expo + React Native + TypeScript, from the
  official Solana Mobile template (`expo-kit-wallet`).
- [x] Mobile Wallet Adapter connect, sign, and sign-and-send flows.
- [x] CoinGecko API as the core: wallet balances, transfers, trades, PnL
  through the proxy. "Data by CoinGecko" shown where the data is shown.
- [x] API key only on the server. No key in the app, repo, or APK.
- [x] Sieve rule: real only above $5 value and $10,000 liquidity.
- [x] Background check + notification only for new real drops.
- [x] Sweep into SOL/USDC/SKR via Jupiter, signed in the wallet.
- [x] Close dead token accounts via SPL Token close-account, signed in
  the wallet. Rent stated as about 0.002 SOL per account.
- [x] Demo Wallet mode with seeded data, labelled as demo, for judges
  using the Fake Wallet.
- [x] README, DEMO.md, this checklist, `.env.example` files.
- [x] Tests: 32 app tests, 5 server tests, all passing. Typecheck clean.
  Lint clean. `expo prebuild` verified.

## Not done — Nonso has to do these

- [ ] Claim the CoinGecko Analyst key by Dec 12, 2026, 23:59 UTC. The
  claim form is on the Superteam track page. The wallet endpoints need
  Analyst plan or above.
- [ ] Deploy the proxy in `server/` with the key in its `.env`. Set
  `EXPO_PUBLIC_DROPSIEVE_PROXY_URL` in `dropsieve-app/.env` to the
  deployed URL.
- [ ] Build the APK. From `dropsieve-app/`, on a machine with EAS set up:

```bash
npm install -g eas-cli
eas login
eas build --platform android --profile preview
```

  Or a local build, if Android Studio and Java are installed:

```bash
npx expo prebuild -p android
cd android && ./gradlew assembleDebug
```

  No APK was built in this environment. There was no Java or Android SDK
  there, so `assembleDebug` fails with "JAVA_HOME is not set". EAS cloud
  build is the path that does not need a local SDK.
- [ ] Install the APK on an Android phone or emulator. Run the full flow
  in `DEMO.md` once, live and demo, before recording. Fix anything that
  fails there first.
- [ ] Record the demo video, max 3 minutes, following `DEMO.md`. Upload
  it to YouTube, Loom, or X, viewable by anyone with the link.
- [ ] Take 2-4 screenshots or GIFs of the app running on the phone.
  None are in this zip. The build environment had no phone to take them
  on.
- [ ] Push the repo to a public GitHub repo. Link the APK from the README
  (a GitHub release works). Do not commit `.env` or any API key.
- [ ] Submit on Superteam Earn, Seeker Mobile Apps track, before
  Dec 15, 23:59 UTC: public GitHub repo, APK link, demo video, project
  name, how CoinGecko API is used, how Solana Mobile is used, team X
  handles.

## Risks to check on the phone

- The swap path decodes a Jupiter transaction and asks the wallet to sign
  it. It was tested at unit level only. If it fails on the phone, the app
  shows the error and the guided fallback. Test it with a small real swap
  on mainnet, or record the demo flow and state the failure plainly.
- Jupiter quotes do not work well on devnet. Live mode is a mainnet flow.
  The Fake Wallet demo uses Demo Wallet mode instead.
- Background checks need notification permission and a development build.
  They do not run in Expo Go.
